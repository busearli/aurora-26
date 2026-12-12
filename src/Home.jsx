import React from 'react';
import { simClock, getAction, getBot, simulatePlan } from './engine.js';

// Görevin en iyi çözümü: önce teşhis, sonra güç, hemen ardından hava filtresi (hızlı), en son doğrulama
const BEST = [
  ['scout', 'scan'], ['spark', 'power_fix'], ['patch', 'life_fast'], ['spark', 'attitude_fix'],
  ['scout', 'calibrate'], ['patch', 'dock_fix'], ['scout', 'verify'],
].map(([bot_id, action_id]) => ({ bot_id, action_id }));

const SHORT = {
  scan: 'Teşhis', power_fix: 'Güç', life_fast: 'Hava (hızlı)', life_eco: 'Hava (eko)', attitude_fix: 'Yön kartı',
  calibrate: 'Ayar', dock_fix: 'Kilit', verify: 'Son kontrol', comms_fix: 'Telsiz',
};

export const bestPlan = (data, initial) => simulatePlan(data, initial, BEST).final;

// Yıldızlar en iyi plana göre verilir (telsiz gibi isteğe bağlı bir ekstra için 20 birim pay bırakılır)
export function scoreStars(data, initial, state) {
  const best = bestPlan(data, initial);
  return [
    { ok: true, text: 'Mürettebat eve döndü' },
    { ok: state.oxygen >= best.oxygen - 20, text: `Akıllı sıra: oksijen en iyi plana yakın (${state.oxygen} / ${best.oxygen})` },
    { ok: state.elapsed <= best.elapsed + 20, text: `Hızlı ekip: kalkış süresi en iyi plana yakın (${state.elapsed} / ${best.elapsed} dk)` },
  ];
}

function decisionReport(data, initial, state, mistakes) {
  const best = bestPlan(data, initial);
  const mine = state.history.map((h) => h.action_id);
  const notes = [];
  const lifeIdx = mine.findIndex((id) => id.startsWith('life'));
  const lifeEnd = state.history[lifeIdx]?.end ?? 0;
  const bestLifeEnd = best.history.find((h) => h.action_id === 'life_fast').end;
  if (lifeEnd > bestLifeEnd) {
    const extra = lifeEnd - bestLifeEnd;
    notes.push({ ok: false, text: `Hava filtresi ${extra} dakika geç bitti. Filtre bozukken oksijen 2 kat hızlı azalır, bu yüzden yaklaşık ${extra} oksijen fazladan gitti.` });
  } else {
    notes.push({ ok: true, text: 'Hava filtresini güç gelir gelmez tamir ettin. Oksijen kaybını en aza indiren karar bu.' });
  }
  if (mine.includes('life_eco')) notes.push({ ok: false, text: `Eko onarım ${getAction(data, 'life_fast').energy_cost - getAction(data, 'life_eco').energy_cost} enerji kazandırdı ama ${getAction(data, 'life_eco').duration_min - getAction(data, 'life_fast').duration_min} dakika uzun sürdü. Filtre bozukken geçen her dakika 2 oksijen götürdü.` });
  if (mine.includes('comms_fix')) {
    const c = getAction(data, 'comms_fix');
    notes.push({ ok: true, text: `Telsizi de tamir ettin (+${c.duration_min} dk, ${c.energy_cost} enerji). İsteğe bağlıydı, kaynaklar yettiği için güzel bir ekstra. En iyi planla aradaki farkın sebebi bu.` });
  }
  notes.push(mistakes === 0
    ? { ok: true, text: 'Teşhiste ve görevlerde hiç hata yapmadın.' }
    : { ok: false, text: `${mistakes} hatalı deneme oldu. Hiçbiri kaynak harcamadı ama süre kaybettirebilirdi.` });
  const same = mine.length === BEST.length && mine.every((id, i) => id === BEST[i].action_id);
  return { best, mine, notes, same };
}


export default function Home({ data, initial, state, commsFixed, mistakes = 0, onReset, chart }) {
  const rep = initial ? decisionReport(data, initial, state, mistakes) : null;
  const stars = scoreStars(data, initial, state);
  const arrival = simClock(data, state.arrivalMin);
  const deadlineMin = 480;
  const early = deadlineMin - state.arrivalMin;
  return (
    <div className="home" ref={(el) => el && !el.dataset.t && (el.dataset.t = 1, el.scrollTop = 0)} role="dialog" aria-modal="true" aria-labelledby="home-title">
      <div className="fireworks" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} style={{ left: `${8 + i * 9}%`, top: `${10 + ((i * 23) % 40)}%`, animationDelay: `${(i * 0.45).toFixed(2)}s`, '--c': ['#ffd60a', '#ff4d6d', '#06d6a0', '#4cc9f0', '#f72585'][i % 5] }} />
        ))}
      </div>
      <div className="home-inner">
        <div className="home-earth" aria-hidden="true">🌍</div>
        <h2 id="home-title">Mutlu Noeller, Aurora-26! 🎄</h2>
        <p className="home-lead">
          Noel Baba'nın kızağı eşliğinde kapsül <b>{arrival.text}</b>'de Dünya'ya ulaştı — son tarihten <b>{early} dakika önce</b>. Dört astronot Noel'i aileleriyle geçirecek! 🎅
        </p>
        <div className="stars" aria-label={`${stars.filter((x) => x.ok).length} / 3 yıldız`}>
          {stars.map((st, i) => (
            <div key={i} className={st.ok ? 'star-row on' : 'star-row'}><span className="big-star">★</span>{st.text}</div>
          ))}
        </div>
        <div className="home-stats">
          <div><b>{state.elapsed} dk</b><small>onarım süresi</small></div>
          <div><b>{state.energy}</b><small>kalan enerji</small></div>
          <div><b>{state.oxygen}</b><small>kalan oksijen</small></div>
          <div><b>{state.history.length}</b><small>komut</small></div>
        </div>
        {rep && (
          <section className="report" aria-labelledby="report-title">
            <h3 id="report-title">📊 Karar raporu {rep.same && <span className="report-badge">En iyi sırayı buldun!</span>}</h3>
            <table>
              <thead><tr><th></th><th>Senin planın</th><th>En iyi plan</th></tr></thead>
              <tbody>
                <tr><td>⏱ Süre</td><td className={state.elapsed > rep.best.elapsed ? 'worse' : 'good'}>{state.elapsed} dk</td><td>{rep.best.elapsed} dk</td></tr>
                <tr><td>🫧 Oksijen</td><td className={state.oxygen < rep.best.oxygen ? 'worse' : 'good'}>{state.oxygen}</td><td>{rep.best.oxygen}</td></tr>
                <tr><td>⚡ Enerji</td><td className={state.energy < rep.best.energy ? 'worse' : 'good'}>{state.energy}</td><td>{rep.best.energy}</td></tr>
                <tr><td>Sıra</td><td className="order">{rep.mine.map((id) => SHORT[id]).join(' → ')}</td><td className="order">{BEST.map((c) => SHORT[c.action_id]).join(' → ')}</td></tr>
              </tbody>
            </table>
            <ul className="report-notes">
              {rep.notes.map((n, i) => <li key={i} className={n.ok ? 'ok' : 'bad'}>{n.ok ? '✅' : '⚠️'} {n.text}</li>)}
            </ul>
          </section>
        )}
        {chart && <div className="home-chart">{chart}</div>}
        <details className="replay">
          <summary>Uygulanan plan</summary>
          <ol>
            {state.history.map((h) => (
              <li key={h.action_id}>{simClock(data, h.start).time}–{simClock(data, h.end).time} · {getBot(data, h.bot_id).name} → {getAction(data, h.action_id).name}</li>
            ))}
          </ol>
        </details>
        <button className="btn big" onClick={onReset} ref={(b) => b && !b.dataset.f && (b.dataset.f = 1, b.focus({ preventScroll: true }))}>⟲ Yeniden oyna</button>
      </div>
    </div>
  );
}
