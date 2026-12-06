import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildRenderPlan } from '../src/core/plan';
import { projectSchema, assetManifestSchema } from '../src/core/schema';

const project = projectSchema.parse(JSON.parse(readFileSync('projects/demo/project.json', 'utf8')));
const manifest = assetManifestSchema.parse(JSON.parse(readFileSync('projects/demo/asset-manifest.json', 'utf8')));

test('calcula dimensiones, cuadros y posiciones de escena', () => {
  const plan = buildRenderPlan(project, manifest, { mode: 'draft', projectDir: 'projects/demo', hasLogo: true });
  assert.equal(plan.props.width, 1080);
  assert.equal(plan.props.height, 1920);
  assert.equal(plan.props.durationInFrames, 600);
  assert.deepEqual(
    plan.props.scenes.map((s) => [s.from, s.durationInFrames]),
    [[0, 90], [90, 105], [195, 135], [330, 105], [435, 165]],
  );
});

test('borrador lleva marca de agua y sufijo; final no', () => {
  const d = buildRenderPlan(project, manifest, { mode: 'draft', projectDir: 'projects/demo', hasLogo: true });
  const f = buildRenderPlan(project, manifest, { mode: 'final', projectDir: 'projects/demo', hasLogo: true });
  assert.equal(d.props.draft, true);
  assert.equal(d.outputPath, 'output/demo-borrador.mp4');
  assert.equal(f.props.draft, false);
  assert.equal(f.outputPath, 'output/demo.mp4');
});

test('los assets pendientes se dibujan como marcador, nunca como media', () => {
  const plan = buildRenderPlan(project, manifest, { mode: 'draft', projectDir: 'projects/demo', hasLogo: true });
  const s4 = plan.props.scenes[3];
  assert.equal(s4.mediaSrc, null);
  assert.equal(s4.placeholder?.id, 'video-recepcion');
});

test('sin logo usa texto provisional (logoSrc null) y no copia archivo', () => {
  const plan = buildRenderPlan(project, manifest, { mode: 'draft', projectDir: 'projects/demo', hasLogo: false });
  assert.equal(plan.props.logoSrc, null);
  assert.equal(plan.publicFiles.length, 0);
});

test('solo muestra los datos de contacto del brief', () => {
  const plan = buildRenderPlan(project, manifest, { mode: 'draft', projectDir: 'projects/demo', hasLogo: true });
  assert.deepEqual(plan.props.contactLines, [
    'WhatsApp +507 6056-8129',
    'Tel. 237-9094 / 237-6615',
    'Instagram @centromedico.losandes',
  ]);
});
