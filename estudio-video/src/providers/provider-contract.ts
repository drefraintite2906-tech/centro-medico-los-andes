/**
 * Contratos de proveedores de IA (video, voz, avatar).
 * No hay ningún proveedor conectado. Para conectar uno:
 * 1. Revise documentación, precios, consentimiento y términos de uso comercial.
 * 2. Ponga las credenciales en .env (nunca en el repositorio).
 * 3. Implemente un adaptador que cumpla estas interfaces y pruébelo con respuestas HTTP simuladas.
 * 4. Guarde lo generado en projects/<id>/assets/ y registre origen, licencia y metadatos en asset-manifest.json.
 */

export interface GenerationRequest {
  projectId: string;
  assetId: string;
  prompt: string;
  outputPath: string;
}

export interface GenerationResult {
  assetId: string;
  path: string;
  provider: string;
  model?: string;
  createdAt: string;
  license?: string;
  raw?: Record<string, unknown>;
}

export interface VideoProvider {
  readonly name: string;
  generateClip(req: GenerationRequest & { durationSec: number; aspectRatio: string }): Promise<GenerationResult>;
}

export interface VoiceProvider {
  readonly name: string;
  /** Solo voces sintéticas con licencia o voces reales con consentimiento escrito documentado. */
  synthesize(req: GenerationRequest & { text: string; voiceId: string; consentRef: string }): Promise<GenerationResult>;
}

export interface AvatarProvider {
  readonly name: string;
  /** Nunca crear un médico o paciente sintético que pueda confundirse con una persona real. */
  renderAvatar(req: GenerationRequest & { script: string; avatarId: string; consentRef: string }): Promise<GenerationResult>;
}

export class ProviderNotConfiguredError extends Error {
  constructor(kind: string) {
    super(
      `No hay proveedor de ${kind} configurado. No se generó ningún archivo. ` +
        'Elija un proveedor, agregue credenciales en .env e implemente su adaptador en src/providers/.',
    );
    this.name = 'ProviderNotConfiguredError';
  }
}
