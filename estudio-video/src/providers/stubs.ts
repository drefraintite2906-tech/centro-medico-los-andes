import {
  ProviderNotConfiguredError,
  type AvatarProvider,
  type VideoProvider,
  type VoiceProvider,
} from './provider-contract';

/** Adaptadores vacíos: fallan de forma explícita en lugar de fingir que generaron algo. */
export const unconfiguredVideo: VideoProvider = {
  name: 'sin-configurar',
  async generateClip() {
    throw new ProviderNotConfiguredError('video IA');
  },
};

export const unconfiguredVoice: VoiceProvider = {
  name: 'sin-configurar',
  async synthesize() {
    throw new ProviderNotConfiguredError('voz IA');
  },
};

export const unconfiguredAvatar: AvatarProvider = {
  name: 'sin-configurar',
  async renderAvatar() {
    throw new ProviderNotConfiguredError('avatar IA');
  },
};

export function getProviders(env = process.env) {
  // Cuando se implemente un adaptador real, seleccionarlo aquí según env.AI_*_PROVIDER.
  for (const k of ['AI_VIDEO_PROVIDER', 'AI_VOICE_PROVIDER', 'AI_AVATAR_PROVIDER']) {
    if (env[k]) throw new Error(`${k}=${env[k]} está definido pero no existe un adaptador implementado para él.`);
  }
  return { video: unconfiguredVideo, voice: unconfiguredVoice, avatar: unconfiguredAvatar };
}
