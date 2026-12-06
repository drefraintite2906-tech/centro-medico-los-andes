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

async function still(id: string, inputProps: Record<string, unknown>, output: string) {
  const composition = await selectComposition({ serveUrl, id, inputProps, browserExecutable });
  await renderStill({ composition, serveUrl, output, inputProps, browserExecutable, imageFormat: 'png' });
  console.log(`  ✔ ${output}`);
}

if (spec.profilePhoto) await still('IgProfilePhoto', { logoSrc: 'brand/logo.jpg' }, join(outDir, 'foto-perfil.png'));
for (const h of spec.highlights) {
  await still('IgHighlightCover', { icon: h.icon }, join(outDir, `destacada-${h.file}.png`));
}
rmSync(publicDir, { recursive: true, force: true });
console.log(`Listo: ${outDir}`);
