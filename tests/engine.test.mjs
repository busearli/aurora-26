import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createInitialState, apply, launch, launchChecks, validate, simulatePlan } from '../src/engine.js';

const data = JSON.parse(readFileSync(new URL('../public/space_station.json', import.meta.url)));
const s0 = createInitialState(data);

// Örnek: ilk scan
let r = apply(data, s0, { bot_id: 'scout', action_id: 'scan' });
assert.equal(r.state.energy, 212); assert.equal(r.state.oxygen, 430);
assert.equal(r.state.bots.scout.battery, 42); assert.equal(r.state.elapsed, 15);
assert.equal(s0.energy, 220, 'başlangıç durumu değişmemeli');

// Geçersiz komut hiçbir şey tüketmez
const bad = apply(data, s0, { bot_id: 'spark', action_id: 'power_fix' });
assert.equal(bad.ok, false); assert.equal(bad.state, s0);
assert.ok(validate(data, s0, { bot_id: 'patch', action_id: 'scan' }).reasons.some((x) => x.includes('yeteneği')));

// Referans çözüm
const plan = [
  ['scout', 'scan'], ['spark', 'power_fix'], ['patch', 'life_fast'], ['spark', 'attitude_fix'],
  ['scout', 'calibrate'], ['patch', 'dock_fix'], ['scout', 'verify'],
].map(([bot_id, action_id]) => ({ bot_id, action_id }));
const sim = simulatePlan(data, s0, plan);
assert.ok(sim.ok, JSON.stringify(sim.steps.at(-1).reasons));
assert.equal(sim.final.elapsed, 190); assert.equal(sim.final.energy, 70); assert.equal(sim.final.oxygen, 190);
assert.ok(launchChecks(data, sim.final).ok);
const L = launch(data, sim.final); assert.ok(L.ok); assert.equal(L.state.arrivalMin, 310);

// exclusive
const afterFast = simulatePlan(data, s0, plan.slice(0, 3)).final;
assert.ok(validate(data, afterFast, { bot_id: 'patch', action_id: 'life_eco' }).reasons.some((x) => x.includes('Alternatif')));
// tekrar
assert.ok(validate(data, afterFast, { bot_id: 'scout', action_id: 'scan' }).reasons.some((x) => x.includes('zaten')));

// eco yolu
const eco = simulatePlan(data, s0, plan.map((c) => (c.action_id === 'life_fast' ? { ...c, action_id: 'life_eco' } : c)));
assert.ok(eco.ok); console.log('eco:', eco.final.elapsed, 'dk', eco.final.energy, 'enerji', eco.final.oxygen, 'oksijen');
console.log('Tüm testler geçti ✔');
