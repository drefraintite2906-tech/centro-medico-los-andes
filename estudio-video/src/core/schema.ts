import { z } from 'zod';
import { FORMATS } from '../config/render';

const approval = z.object({
  approved: z.boolean(),
  by: z.string().optional(),
  date: z.string().optional(),
  notes: z.string().optional(),
});

/** Un dato verificable (teléfono, horario, dirección...): debe decir de dónde sale y si está aprobado. */
const approvedValue = z.object({
  value: z.string().min(1),
  source: z.string().min(1),
  approved: z.boolean(),
});

/**
 * Asset de una escena.
 * - existing: el archivo existe y tiene licencia/consentimiento registrado en asset-manifest.json.
 * - placeholder: aún no existe; se dibuja un marcador visible.
 * - prompt: debe generarse con un proveedor de IA; hasta entonces se dibuja como marcador.
 */
export const assetSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['image', 'video', 'audio']),
  status: z.enum(['existing', 'placeholder', 'prompt']),
  path: z.string().optional(),
  description: z.string().min(1),
  prompt: z.string().optional(),
});

export const sceneSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['logo', 'title', 'bullets', 'media', 'cta']),
  durationSec: z.number().positive().max(60),
  heading: z.string().optional(),
  body: z.string().optional(),
  bullets: z.array(z.string().min(1)).max(6).optional(),
  asset: z.string().optional(), // id de asset del asset-manifest
  caption: z.string().optional(), // subtítulo en pantalla
  voiceover: z.string().optional(), // texto de locución (guion)
  medicalContent: z.boolean().default(false),
});

export const projectSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, 'solo minúsculas, números y guiones'),
  title: z.string().min(1),
  objective: z.string().min(1),
  audience: z.string().min(1),
  platform: z.string().min(1),
  aspectRatio: z.enum(Object.keys(FORMATS) as [keyof typeof FORMATS, ...(keyof typeof FORMATS)[]]),
  fps: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(60)]),
  targetDurationSec: z.number().positive(),
  language: z.string().min(2),
  cta: z.string().min(1),
  contact: z.object({
    whatsapp: approvedValue.optional(),
    phones: approvedValue.optional(),
    address: approvedValue.optional(),
    hours: approvedValue.optional(),
    website: approvedValue.optional(),
    instagram: approvedValue.optional(),
  }),
  approvals: z.object({
    script: approval,
    storyboard: approval,
    medicalReview: approval,
    consent: approval,
    finalCut: approval,
  }),
  scenes: z.array(sceneSchema).min(1),
});

export const assetManifestSchema = z.object({
  assets: z.array(
    assetSchema.extend({
      source: z.string().optional(),
      license: z.string().optional(),
      consent: z.string().optional(),
      generation: z.record(z.unknown()).optional(),
    }),
  ),
});

export type Project = z.infer<typeof projectSchema>;
export type Scene = z.infer<typeof sceneSchema>;
export type AssetManifest = z.infer<typeof assetManifestSchema>;
export type AssetEntry = AssetManifest['assets'][number];
