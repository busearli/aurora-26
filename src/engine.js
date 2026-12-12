// Aurora-26 simülasyon motoru — VERI_SETI.md kurallarına birebir uyar.
// Saf fonksiyonlar: başlangıç verisi asla değiştirilmez, her komut yeni bir durum üretir.

export const STATUS_TR = {
  critical: 'KRİTİK',
  degraded: 'ZAYIF',
  blocked: 'KİLİTLİ',
  nominal: 'NORMAL',
};

export const SKILL_TR = {
  electrical: 'elektrik',
  mechanical: 'mekanik',
  diagnostic: 'teşhis',
  calibration: 'kalibrasyon',
};

export function createInitialState(data) {
  const modules = {};
  for (const m of data.modules) {
    modules[m.id] = { status: m.status, health: m.health_percent, reading: m.reading };
  }
  const bots = {};
  for (const b of data.bots) bots[b.id] = { battery: b.battery_units, status: b.status };
  const inventory = {};
  for (const p of data.inventory) inventory[p.id] = p.quantity;
  return {
    elapsed: data.mission.elapsed_min,
    energy: data.resources.energy_units,
    oxygen: data.resources.oxygen_units,
    modules,
    bots,
    inventory,
    completed: [...data.initial_state.completed_action_ids],
    crewStatus: data.initial_state.crew_status,
    departed: false,
    arrivalMin: null,
    history: [], // {bot_id, action_id, start, end, energy, oxygen}
  };
}

export const getAction = (data, id) => data.repair_actions.find((a) => a.id === id);
export const getBot = (data, id) => data.bots.find((b) => b.id === id);
export const getModule = (data, id) => data.modules.find((m) => m.id === id);
export const partName = (data, id) => data.inventory.find((p) => p.id === id)?.name ?? id;

export function oxygenRate(data, state) {
  return state.modules.life.status === 'nominal'
    ? data.resources.oxygen_rate_restored_per_min
    : data.resources.oxygen_rate_faulted_per_min;
}

/** Komutun maliyetini hesaplar (geçerli olup olmadığına bakmaz). */
export function costOf(data, state, action) {
  const rate = oxygenRate(data, state); // onarımın kendi süresinde eski hız geçerli
  return {
    duration: action.duration_min,
    energy: action.energy_cost,
    battery: action.battery_cost,
    oxygen: action.duration_min * rate,
    rate,
  };
}

/** Bir komutu doğrular. Tüm ihlal nedenlerini Türkçe döndürür. */
export function validate(data, state, cmd) {
  const reasons = [];
  const action = getAction(data, cmd.action_id);
  const bot = getBot(data, cmd.bot_id);
  if (!action) return { ok: false, reasons: [`Bilinmeyen görev: "${cmd.action_id}".`] };
  if (!bot) return { ok: false, reasons: [`Bilinmeyen robot: "${cmd.bot_id}".`] };
  if (state.departed) return { ok: false, reasons: ['Kapsül zaten ayrıldı, görev sona erdi.'] };

  if (state.completed.includes(action.id)) {
    reasons.push(`"${action.name}" zaten tamamlandı; aynı görev ikinci kez uygulanamaz.`);
  }
  for (const ex of action.exclusive_with ?? []) {
    if (state.completed.includes(ex)) {
      reasons.push(`Alternatif görev "${getAction(data, ex)?.name}" zaten uygulandı; ikisi aynı planda olamaz.`);
    }
  }
  if (!bot.skills.includes(action.required_skill)) {
    reasons.push(
      `${bot.name} bu işi yapamaz: "${SKILL_TR[action.required_skill]}" yeteneği gerekir (${bot.name}: ${bot.skills
        .map((s) => SKILL_TR[s])
        .join(', ')}).`
    );
  }
  const missingDeps = action.depends_on.filter((d) => !state.completed.includes(d));
  if (missingDeps.length) {
    reasons.push(`Önce şu görev(ler) bitmeli: ${missingDeps.map((d) => `"${getAction(data, d)?.name}"`).join(', ')}.`);
  }
  const notNominal = (action.required_nominal_modules ?? []).filter((m) => state.modules[m].status !== 'nominal');
  if (notNominal.length) {
    reasons.push(`Şu modüller NORMAL olmalı: ${notNominal.map((m) => getModule(data, m)?.name).join(', ')}.`);
  }
  for (const [pid, qty] of Object.entries(action.parts_required)) {
    if ((state.inventory[pid] ?? 0) < qty) {
      reasons.push(`Yedek parça yetersiz: ${partName(data, pid)} (gereken ${qty}, stok ${state.inventory[pid] ?? 0}).`);
    }
  }
  const c = costOf(data, state, action);
  if (state.bots[bot.id].battery < c.battery) {
    reasons.push(`${bot.name} bataryası yetersiz (gereken ${c.battery}, kalan ${state.bots[bot.id].battery}). Şarj mümkün değil.`);
  }
  if (state.energy < c.energy) {
    reasons.push(`İstasyon enerjisi yetersiz (gereken ${c.energy}, kalan ${state.energy}).`);
  }
  if (state.oxygen - c.oxygen < 0) {
    reasons.push(`Oksijen yetmez: bu görev ${c.oxygen} birim tüketir, kalan ${state.oxygen}.`);
  }
  if (state.elapsed + c.duration > data.mission.departure_deadline_min) {
    reasons.push(
      `Süre sınırı aşılır: ${state.elapsed} + ${c.duration} = ${state.elapsed + c.duration} dk > ${data.mission.departure_deadline_min} dk.`
    );
  }
  return { ok: reasons.length === 0, reasons, cost: c };
}

/** Geçerli komutu uygular; geçersizse durumu hiç değiştirmeden döndürür. */
export function apply(data, state, cmd) {
  const v = validate(data, state, cmd);
  if (!v.ok) return { state, ok: false, reasons: v.reasons };
  const action = getAction(data, cmd.action_id);
  const c = v.cost;
  const s = structuredClone(state);
  s.elapsed += c.duration;
  s.energy -= c.energy;
  s.oxygen -= c.oxygen;
  s.bots[cmd.bot_id].battery -= c.battery;
  for (const [pid, qty] of Object.entries(action.parts_required)) s.inventory[pid] -= qty;
  for (const [mid, status] of Object.entries(action.module_updates)) {
    s.modules[mid].status = status;
    if (status === 'nominal') {
      s.modules[mid].health = 100;
      s.modules[mid].reading = getModule(data, mid).nominal_reading;
    }
  }
  s.completed.push(action.id);
  s.history.push({
    bot_id: cmd.bot_id,
    action_id: action.id,
    start: state.elapsed,
    end: s.elapsed,
    energy: c.energy,
    oxygen: c.oxygen,
    battery: c.battery,
    rate: c.rate,
  });
  return { state: s, ok: true, reasons: [] };
}

/** Bir komut dizisini sırayla önceden hesaplar (plan önizleme). */
export function simulatePlan(data, state, plan) {
  let s = state;
  const steps = [];
  for (const cmd of plan) {
    const r = apply(data, s, cmd);
    steps.push({ cmd, ok: r.ok, reasons: r.reasons, before: s, after: r.state });
    if (!r.ok) break;
    s = r.state;
  }
  return { final: s, steps, ok: steps.every((x) => x.ok) };
}

/** Ayrılış ön koşulları — her biri ayrı satır olarak. */
export function launchChecks(data, state) {
  const req = data.launch_requirements;
  const r = data.resources;
  const checks = [];
  checks.push({ id: 'capsule', label: 'Kapsül hazır', ok: data.mission.capsule_status === 'ready' && !state.departed });
  for (const mid of req.required_module_ids) {
    const m = getModule(data, mid);
    checks.push({ id: 'mod_' + mid, label: `${m.name} NORMAL`, ok: state.modules[mid].status === 'nominal' });
  }
  for (const aid of req.required_completed_action_ids) {
    checks.push({ id: 'act_' + aid, label: `"${getAction(data, aid).name}" tamamlandı`, ok: state.completed.includes(aid) });
  }
  checks.push({ id: 'crew', label: 'Tüm mürettebat güvende', ok: state.crewStatus === req.crew_status && data.crew.every((c) => c.status === 'safe') });
  checks.push({
    id: 'energy',
    label: `Enerji ≥ ${r.minimum_energy_at_departure} (şu an ${state.energy})`,
    ok: state.energy >= r.minimum_energy_at_departure,
  });
  checks.push({
    id: 'oxygen',
    label: `Oksijen ≥ ${r.minimum_oxygen_at_departure} (şu an ${state.oxygen})`,
    ok: state.oxygen >= r.minimum_oxygen_at_departure,
  });
  const total = state.elapsed + data.mission.return_duration_min;
  checks.push({ id: 'time', label: `Varış zamanında (${state.elapsed} + 120 = ${total} ≤ 480 dk)`, ok: total <= 480 });
  return { ok: checks.every((c) => c.ok), checks };
}

export function launch(data, state) {
  const lc = launchChecks(data, state);
  if (!lc.ok) return { state, ok: false, checks: lc.checks };
  const s = structuredClone(state);
  s.departed = true;
  s.arrivalMin = s.elapsed + data.mission.return_duration_min;
  return { state: s, ok: true, checks: lc.checks };
}

export function simClock(data, minutes) {
  const d = new Date(Date.parse(data.meta.as_of) + minutes * 60000);
  const day = d.getUTCDate();
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return { text: `${day} Aralık ${hh}:${mm} UTC`, time: `${hh}:${mm}` };
}
