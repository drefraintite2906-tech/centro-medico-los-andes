import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validateProjectData, validateProjectFile } from '../src/core/validate';

const studioRoot = process.cwd();
const demo = () => JSON.parse(readFileSync('projects/demo/project.json', 'utf8'));
const demoManifest = () => JSON.parse(readFileSync('projects/demo/asset-manifest.json', 'utf8'));
const opts = (mode: 'draft' | 'final') => ({ mode, baseDir: 'projects/demo', studioRoot });

test('la demo es válida como borrador y lista sus marcadores', () => {
  const r = validateProjectFile('projects/demo/project.json', { mode: 'draft', studioRoot });
  assert.equal(r.ok, true, r.errors.join('\n'));
  assert.equal(r.placeholders.length, 1);
  assert.ok(r.warnings.some((w) => w.includes('Guion sin aprobación')));
});

test('la demo NO pasa en modo final sin aprobaciones', () => {
  const r = validateProjectFile('projects/demo/project.json', { mode: 'final', studioRoot });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('Guion')));
  assert.ok(r.errors.some((e) => e.includes('Storyboard')));
  assert.ok(r.errors.some((e) => e.includes('marcador')));
  assert.ok(r.errors.some((e) => e.includes('contacto')));
});

test('rechaza un brief con campos faltantes', () => {
  const p = demo();
  delete p.cta;
  const r = validateProjectData(p, demoManifest(), opts('draft'));
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('cta')));
});

test('un asset "existing" sin archivo es error incluso en borrador', () => {
  const m = demoManifest();
  m.assets[0].status = 'existing';
  m.assets[0].path = 'assets/no-existe.mp4';
  const r = validateProjectData(demo(), m, opts('draft'));
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('no existe')));
});

test('escena que referencia un asset desconocido es error', () => {
  const p = demo();
  p.scenes[3].asset = 'inventado';
  const r = validateProjectData(p, demoManifest(), opts('draft'));
  assert.ok(r.errors.some((e) => e.includes('inventado')));
});

test('contenido médico exige revisión médica en modo final', () => {
  const p = demo();
  for (const k of Object.keys(p.approvals)) p.approvals[k].approved = true;
  for (const v of Object.values(p.contact) as Array<{ approved: boolean }>) v.approved = true;
  p.scenes.splice(3, 1);
  p.targetDurationSec = 16.5;
  assert.equal(validateProjectData(p, demoManifest(), opts('final')).ok, true);
  p.approvals.medicalReview.approved = false;
  p.scenes[1].medicalContent = true;
  const r = validateProjectData(p, demoManifest(), opts('final'));
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('revisión de un médico')));
});

test('advierte frases de riesgo y precios', () => {
  const p = demo();
  p.scenes[1].body = 'Te garantizamos la cura por solo B/. 10';
  const r = validateProjectData(p, demoManifest(), opts('draft'));
  assert.ok(r.warnings.some((w) => w.includes('garantiza')));
  assert.ok(r.warnings.some((w) => w.includes('cura')));
  assert.ok(r.warnings.some((w) => w.includes('precio')));
});
