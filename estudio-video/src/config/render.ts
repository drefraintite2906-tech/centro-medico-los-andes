import { existsSync } from 'node:fs';

export { COMPOSITION_ID, FORMATS, type AspectRatio } from './composition';
export const ENTRY_POINT = 'src/remotion/index.ts';
export const OUTPUT_DIR = 'output';

const CANDIDATE_BROWSERS = [
  '/opt/pw-browsers/chromium_headless_shell',
];

/** Navegador para Remotion: variable de entorno, o uno preinstalado, o null (Remotion descarga el suyo). */
export function resolveBrowserExecutable(env = process.env): string | null {
  if (env.REMOTION_BROWSER_EXECUTABLE) return env.REMOTION_BROWSER_EXECUTABLE;
  return CANDIDATE_BROWSERS.find((p) => existsSync(p)) ?? null;
}
