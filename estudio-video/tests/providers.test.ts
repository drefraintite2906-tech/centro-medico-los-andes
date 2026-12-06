import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ProviderNotConfiguredError } from '../src/providers/provider-contract';
import { getProviders } from '../src/providers/stubs';

test('los proveedores sin configurar fallan y no fingen generar', async () => {
  const p = getProviders({});
  const base = { projectId: 'x', assetId: 'a', prompt: 'p', outputPath: 'o' };
  await assert.rejects(p.video.generateClip({ ...base, durationSec: 3, aspectRatio: '9:16' }), ProviderNotConfiguredError);
  await assert.rejects(p.voice.synthesize({ ...base, text: 't', voiceId: 'v', consentRef: 'c' }), ProviderNotConfiguredError);
  await assert.rejects(p.avatar.renderAvatar({ ...base, script: 's', avatarId: 'a', consentRef: 'c' }), ProviderNotConfiguredError);
});

test('declarar un proveedor sin adaptador es un error explícito', () => {
  assert.throws(() => getProviders({ AI_VIDEO_PROVIDER: 'cualquiera' }), /no existe un adaptador/);
});
