// Constantes seguras para el navegador (las usa la composición Remotion y la CLI).
export const COMPOSITION_ID = 'CmlaVideo';

export const FORMATS = {
  '16:9': { width: 1920, height: 1080 },
  '9:16': { width: 1080, height: 1920 },
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
} as const;

export type AspectRatio = keyof typeof FORMATS;
