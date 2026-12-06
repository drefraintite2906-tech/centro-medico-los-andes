import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { brand } from '../config/brand';
import { ENTRY_POINT, OUTPUT_DIR, resolveBrowserExecutable } from '../config/render';
import { buildRenderPlan } from '../core/plan';
import { runQc } from '../core/qc';
import { validateProjectFile } from '../core/validate';
import { parseArgs, printResult } from './args';

const studioRoot = process.cwd();
const { projectPath, mode } = parseArgs(process.argv.slice(2));
const absProject = resolve(projectPath);

console.log(`1/4 Validación (${mode === 'draft' ? 'borrador' : 'final'})`);
const v = validateProjectFile(absProject, { mode, studioRoot });
printResult(v);
if (!v.ok || !v.project || !v.manifest) {
  console.error(`✖ Render detenido: corrija los errores.${mode === 'final' ? ' Para un borrador interno con marca de agua use --draft.' : ''}`);
  process.exit(1);
}

const plan = buildRenderPlan(v.project, v.manifest, {
  mode,
  projectDir: dirname(absProject),
  hasLogo: existsSync(join(studioRoot, brand.logo.path)),
});

console.log('2/4 Preparando archivos públicos y empaquetando la composición');
mkdirSync(OUTPUT_DIR, { recursive: true });
const publicDir = join(studioRoot, OUTPUT_DIR, `.public-${v.project.id}`);
rmSync(publicDir, { recursive: true, force: true });
for (const f of plan.publicFiles) {
  const dest = join(publicDir, f.to);
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(resolve(studioRoot, f.from), dest);
}
mkdirSync(publicDir, { recursive: true });

const serveUrl = await bundle({ entryPoint: join(studioRoot, ENTRY_POINT), publicDir });
const browserExecutable = resolveBrowserExecutable();

console.log('3/4 Renderizando con Remotion');
const composition = await selectComposition({ serveUrl, id: plan.compositionId, inputProps: plan.props, browserExecutable });
let lastPct = -1;
await renderMedia({
  composition,
  serveUrl,
  codec: 'h264',
  pixelFormat: 'yuv420p',
  imageFormat: 'png',
  colorSpace: 'bt709',
  crf: 18,
  outputLocation: plan.outputPath,
  inputProps: plan.props,
  browserExecutable,
  onProgress: ({ progress }) => {
    const pct = Math.floor(progress * 10) * 10;
    if (pct !== lastPct) {
      lastPct = pct;
      process.stdout.write(`   ${pct}%\n`);
    }
  },
});

console.log('4/4 Control de calidad técnico');
const qc = runQc(plan, plan.outputPath.replace(/\.mp4$/, '-qc'));
for (const c of qc.checks) console.log(`  ${c.passed ? '✔' : '✖'} ${c.name}: ${c.detail}`);

const report = {
  project: v.project.id,
  mode,
  createdAt: new Date().toISOString(),
  output: plan.outputPath,
  stages: {
    validation: { ok: v.ok, errors: v.errors, warnings: v.warnings },
    aiGeneration: { performed: false, note: 'Ningún proveedor de IA está conectado; no se generó contenido con IA.' },
    render: { ok: existsSync(plan.outputPath), engine: 'remotion', browserExecutable },
    qc: { passed: qc.passed, checks: qc.checks, frames: qc.frames },
  },
  unresolvedAssets: v.placeholders,
  pendingHumanApprovals: Object.entries(v.project.approvals)
    .filter(([, a]) => !a.approved)
    .map(([k]) => k),
};
writeFileSync(plan.reportPath, JSON.stringify(report, null, 2));
rmSync(publicDir, { recursive: true, force: true });

console.log(`\nVideo: ${plan.outputPath}\nReporte: ${plan.reportPath}`);
if (mode === 'draft') console.log('Es un BORRADOR con marca de agua: no publicar.');
process.exit(qc.passed ? 0 : 1);
