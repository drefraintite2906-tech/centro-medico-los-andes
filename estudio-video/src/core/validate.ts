import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { assetManifestSchema, projectSchema, type AssetManifest, type Project } from './schema';

export type Mode = 'draft' | 'final';

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  placeholders: string[];
  project?: Project;
  manifest?: AssetManifest;
}

/** Frases que no deben aparecer sin revisión: promesas de cura, garantías, testimonios. */
const RISKY_PHRASES = [
  /\bcura(r|mos|ción)?\b/i,
  /\bgarantiza(do|mos)?\b/i,
  /\b100\s?%/,
  /\btestimonio\b/i,
  /\bel mejor\b|\bla mejor\b|\bnúmero uno\b/i,
  /\bsin riesgo/i,
];

const PRICE = /(B\/\.|\$|USD|balboas?)\s?\d/i;

export function validateProjectData(
  rawProject: unknown,
  rawManifest: unknown,
  opts: { mode: Mode; baseDir: string; studioRoot: string },
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const placeholders: string[] = [];

  const p = projectSchema.safeParse(rawProject);
  if (!p.success) {
    for (const i of p.error.issues) errors.push(`project.json ${i.path.join('.')}: ${i.message}`);
    return { ok: false, errors, warnings, placeholders };
  }
  const m = assetManifestSchema.safeParse(rawManifest ?? { assets: [] });
  if (!m.success) {
    for (const i of m.error.issues) errors.push(`asset-manifest.json ${i.path.join('.')}: ${i.message}`);
    return { ok: false, errors, warnings, placeholders, project: p.data };
  }
  const project = p.data;
  const manifest = m.data;
  const strict = opts.mode === 'final';
  const gate = (msg: string) => (strict ? errors : warnings).push(msg);

  // Aprobaciones humanas (quality gates)
  const a = project.approvals;
  if (!a.script.approved) gate('Guion sin aprobación humana (approvals.script).');
  if (!a.storyboard.approved) gate('Storyboard sin aprobación humana (approvals.storyboard).');
  if (!a.consent.approved) gate('Consentimiento/licencias sin documentar (approvals.consent).');
  if (project.scenes.some((s) => s.medicalContent) && !a.medicalReview.approved) {
    gate('Hay escenas con contenido médico y falta la revisión de un médico (approvals.medicalReview).');
  }
  if (strict && !a.finalCut.approved) {
    warnings.push('Corte final aún no aprobado: después del render, enviarlo para aprobación (approvals.finalCut).');
  }

  // Escenas y assets
  const ids = new Set<string>();
  const assets = new Map(manifest.assets.map((x) => [x.id, x]));
  for (const s of project.scenes) {
    if (ids.has(s.id)) errors.push(`Escena duplicada: ${s.id}`);
    ids.add(s.id);
    if (s.type === 'title' && !s.heading) errors.push(`Escena ${s.id}: tipo title requiere heading.`);
    if (s.type === 'bullets' && !s.bullets?.length) errors.push(`Escena ${s.id}: tipo bullets requiere bullets.`);
    if (s.type === 'media' && !s.asset) errors.push(`Escena ${s.id}: tipo media requiere asset.`);

    if (s.asset) {
      const asset = assets.get(s.asset);
      if (!asset) {
        errors.push(`Escena ${s.id}: el asset "${s.asset}" no está en asset-manifest.json.`);
      } else if (asset.status === 'existing') {
        const file = asset.path ? join(opts.baseDir, asset.path) : '';
        if (!asset.path || !existsSync(file) || statSync(file).size === 0) {
          errors.push(`Escena ${s.id}: asset "${asset.id}" marcado existing pero el archivo no existe o está vacío (${asset.path ?? 'sin ruta'}).`);
        }
        if (!asset.license && !asset.consent) gate(`Asset "${asset.id}": falta registrar licencia o consentimiento.`);
      } else {
        placeholders.push(`${s.id}: ${asset.id} (${asset.status}) — ${asset.description}`);
        gate(`Escena ${s.id}: usa un marcador de posición (${asset.id}, ${asset.status}).`);
      }
    }

    const text = [s.heading, s.body, s.caption, s.voiceover, ...(s.bullets ?? [])].filter(Boolean).join(' ');
    for (const re of RISKY_PHRASES) {
      if (re.test(text)) warnings.push(`Escena ${s.id}: frase que requiere revisión (${re.source}).`);
    }
    if (PRICE.test(text)) gate(`Escena ${s.id}: contiene un precio; confirme que está en el brief aprobado y vigente.`);
  }

  // Datos de contacto: solo aprobados
  for (const [key, v] of Object.entries(project.contact)) {
    if (v && !v.approved) gate(`Dato de contacto "${key}" sin aprobar (fuente: ${v.source}).`);
  }

  // Logo oficial
  const logo = join(opts.studioRoot, 'assets/logos/logo-cmla.jpg');
  if (!existsSync(logo)) gate('No se encontró el logo oficial en assets/logos/: se usará un texto provisional.');

  // Duración
  const total = project.scenes.reduce((t, s) => t + s.durationSec, 0);
  if (Math.abs(total - project.targetDurationSec) > 1) {
    warnings.push(`Duración total ${total}s distinta de la duración objetivo ${project.targetDurationSec}s.`);
  }

  return { ok: errors.length === 0, errors, warnings, placeholders, project, manifest };
}

export function validateProjectFile(projectPath: string, opts: { mode: Mode; studioRoot: string }): ValidationResult {
  const baseDir = dirname(projectPath);
  let rawProject: unknown;
  try {
    rawProject = JSON.parse(readFileSync(projectPath, 'utf8'));
  } catch (e) {
    return { ok: false, errors: [`No se pudo leer ${projectPath}: ${(e as Error).message}`], warnings: [], placeholders: [] };
  }
  const manifestPath = join(baseDir, 'asset-manifest.json');
  const rawManifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : undefined;
  return validateProjectData(rawProject, rawManifest, { ...opts, baseDir });
}
