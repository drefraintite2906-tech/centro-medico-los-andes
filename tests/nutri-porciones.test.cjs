const test = require("node:test");
const assert = require("node:assert");
const N = require("../app-pacientes/assets/nutri.js");

test("porciones: tabla completa y coherente (4/4/9 ±15 %)", () => {
  assert.ok(N.PORCIONES.length >= 8);
  N.PORCIONES.forEach(g => {
    const atw = 4 * g.carb + 4 * g.prot + 9 * g.grasa;
    assert.ok(Math.abs(atw - g.kcal) <= 0.15 * g.kcal + 5, g.id + " " + atw + " vs " + g.kcal);
    assert.ok(g.grasaSat <= g.grasa, g.id);
  });
});

test("porPorciones: suma por medida de mano y redondea a ½", () => {
  const it = N.porPorciones({ almidon: 1.5, proteina: 1, vegetales: 0, grasa: 2, bebida: 1, nada: 3 });
  assert.equal(it.length, 4);
  const al = it.find(x => x.nombre.indexOf("Arroz") === 0);
  assert.equal(al.kcal, 300); assert.equal(al.carb, 57); assert.equal(al.porcion, "1 puño (1 taza cocida)"); assert.equal(al.mult, 1.5);
  const total = it.reduce((s, x) => s + x.kcal, 0);
  assert.equal(total, 300 + 225 + 90 + 110);
  assert.deepEqual(it.find(x => x.nombre.indexOf("Soda") === 0).etiquetas, ["bebida_azucarada"]);
  assert.equal(N.porPorciones({ almidon: 1.3 })[0].kcal, 300);
  assert.deepEqual(N.porPorciones({ almidon: -1, pan: "x" }), []);
  assert.deepEqual(N.porPorciones(null), []);
});
