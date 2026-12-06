import { brand } from '../config/brand';
import { COMPOSITION_ID, FORMATS, OUTPUT_DIR } from '../config/render';
import type { AssetManifest, Project } from './schema';
import type { Mode } from './validate';

export interface PlannedScene {
  id: string;
  type: Project['scenes'][number]['type'];
  from: number;
  durationInFrames: number;
  heading?: string;
  body?: string;
  bullets?: string[];
  caption?: string;
  /** Ruta dentro del directorio público temporal del render, o null si es marcador. */
  mediaSrc: string | null;
  mediaKind?: 'image' | 'video' | 'audio';
  placeholder?: { id: string; status: string; description: string };
}

export interface VideoProps {
  [key: string]: unknown;
  title: string;
  draft: boolean;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  logoSrc: string | null;
  slogan: string;
  cta: string;
  contactLines: string[];
  scenes: PlannedScene[];
}

export interface RenderPlan {
  compositionId: string;
  outputPath: string;
  reportPath: string;
  /** Archivos a copiar al directorio público temporal: [origen absoluto o relativo al estudio, destino]. */
  publicFiles: Array<{ from: string; to: string }>;
  props: VideoProps;
}

export function buildRenderPlan(
  project: Project,
  manifest: AssetManifest,
  opts: { mode: Mode; projectDir: string; hasLogo: boolean },
): RenderPlan {
  const { width, height } = FORMATS[project.aspectRatio];
  const fps = project.fps;
  const assets = new Map(manifest.assets.map((a) => [a.id, a]));
  const publicFiles: RenderPlan['publicFiles'] = [];

  let cursor = 0;
  const scenes: PlannedScene[] = project.scenes.map((s) => {
    const durationInFrames = Math.round(s.durationSec * fps);
    const planned: PlannedScene = {
      id: s.id,
      type: s.type,
      from: cursor,
      durationInFrames,
      heading: s.heading,
      body: s.body,
      bullets: s.bullets,
      caption: s.caption,
      mediaSrc: null,
    };
    const asset = s.asset ? assets.get(s.asset) : undefined;
    if (asset) {
      planned.mediaKind = asset.kind;
      if (asset.status === 'existing' && asset.path) {
        const to = `project/${asset.path.replace(/^\.?\//, '')}`;
        publicFiles.push({ from: `${opts.projectDir}/${asset.path}`, to });
        planned.mediaSrc = to;
      } else {
        planned.placeholder = { id: asset.id, status: asset.status, description: asset.description };
      }
    }
    cursor += durationInFrames;
    return planned;
  });

  if (opts.hasLogo) publicFiles.push({ from: brand.logo.path, to: 'brand/logo.jpg' });

  const c = project.contact;
  const contactLines = [
    c.whatsapp && `WhatsApp ${c.whatsapp.value}`,
    c.phones && `Tel. ${c.phones.value}`,
    c.address?.value,
    c.hours?.value,
    c.website?.value,
    c.instagram && `Instagram @${c.instagram.value.replace(/^@/, '')}`,
  ].filter((x): x is string => Boolean(x));

  const suffix = opts.mode === 'draft' ? '-borrador' : '';
  return {
    compositionId: COMPOSITION_ID,
    outputPath: `${OUTPUT_DIR}/${project.id}${suffix}.mp4`,
    reportPath: `${OUTPUT_DIR}/${project.id}${suffix}.report.json`,
    publicFiles,
    props: {
      title: project.title,
      draft: opts.mode === 'draft',
      width,
      height,
      fps,
      durationInFrames: cursor,
      logoSrc: opts.hasLogo ? 'brand/logo.jpg' : null,
      slogan: brand.slogan,
      cta: project.cta,
      contactLines,
      scenes,
    },
  };
}
