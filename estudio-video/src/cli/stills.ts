import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { brand } from '../config/brand';
import { ENTRY_POINT, OUTPUT_DIR, resolveBrowserExecutable } from '../config/render';

interface StillsSpec {
  id: string;
  profilePhoto?: boolean;
  highlights: Array<{ file: string; label: string; icon: string }>;
  stories?: Array<{ file: string; icon: string; heading: string; intro?: string; bullets?: string[]; note?: string; footer: string; headingSize?: number; sources: string[] }>;
}

const studioRoot = process.cwd();
const specPath = process.argv[2];
if (!specPath) {
  console.error('Uso: npm run stills -- projects/<id>/stills.json');
  process.exit(2);
}
const spec: StillsSpec = JSON.parse(readFileSync(resolve(specPath), 'utf8'));
const outDir = join(OUTPUT_DIR, spec.id);
mkdirSync(outDir, { recursive: true });

const publicDir = join(studioRoot, OUTPUT_DIR, `.public-${spec.id}`);
rmSync(publicDir, { recursive: true, force: true });
mkdirSync(join(publicDir, 'brand'), { recursive: true });
cpSync(join(studioRoot, brand.logo.path), join(publicDir, 'brand/logo.jpg'));

const serveUrl = await bundle({ entryPoint: join(studioRoot, ENTRY_POINT), publicDir });
const browserExecutable = resolveBrowserExecutable();

async function still(id: string, inputProps: Record<string, unknown>, output: string, imageFormat: 'png' | 'jpeg' = 'png') {
  const composition = await selectComposition({ serveUrl, id, inputProps, browserExecutable });
  await renderStill({ composition, serveUrl, output, inputProps, browserExecutable, imageFormat, ...(imageFormat === 'jpeg' ? { jpegQuality: 92 } : {}) });
  console.log(`  ✔ ${output}`);
}

if (spec.profilePhoto) await still('IgProfilePhoto', { logoSrc: 'brand/logo.jpg' }, join(outDir, 'foto-perfil.png'));
for (const h of spec.highlights) {
  await still('IgHighlightCover', { icon: h.icon }, join(outDir, `destacada-${h.file}.png`));
}
for (const st of spec.stories ?? []) {
  const { file, sources: _sources, ...props } = st;
  // Instagram exige JPEG para historias y publicaciones.
  await still('IgStory', { logoSrc: 'brand/logo.jpg', ...props }, join(outDir, `historia-${file}.jpg`), 'jpeg');
}
rmSync(publicDir, { recursive: true, force: true });
console.log(`Listo: ${outDir}`);
