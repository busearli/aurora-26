import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  createInitialState, apply, validate, launchChecks, launch, simClock, simulatePlan,
  getAction, getBot, getModule, oxygenRate, costOf, STATUS_TR,
} from './engine.js';
import { World } from './world3d.js';
import Home, { scoreStars } from './Home.jsx';
import { BotFace } from './Art.jsx';
import { startMusic, stopMusic, startHalay, bonk, hoho, setMuted } from './audio.js';
import ResourceChart, { pointsFromHistory } from './ResourceChart.jsx';

// Güç arızasının olası nedenleri. Standart görev veri setindeki kaydı (sigorta) kullanır,
// rastgele görevde neden değişir ve teşhis sorusunun doğru cevabı da onunla değişir.
const CAUSES = {
  fuse: { label: '🔌 Sigorta bölmesi', log: 'Güç hattı voltajı düşüyor; sigorta bölmesi taranmalı.', found: 'Tarama sonucu: güç sigortası yanmış.', fix: 'Sigortayı değiştir', done: 'Arıza bulundu: sigorta yanmış!' },
  solar: { label: '☀️ Güneş paneli', log: 'Güç hattı voltajı düşüyor; güneş paneli akımı sıfıra indi, panel bağlantısı taranmalı.', found: 'Tarama sonucu: güneş paneli konnektörü kopmuş.', fix: 'Panel konnektörünü değiştir', done: 'Arıza bulundu: panel konnektörü kopmuş!' },
  battery: { label: '🔋 Batarya', log: 'Güç hattı voltajı düşüyor; batarya hücre sıcaklığı yükseliyor, batarya taranmalı.', found: 'Tarama sonucu: bir batarya hücresi bozulmuş.', fix: 'Batarya hücresini değiştir', done: 'Arıza bulundu: batarya hücresi bozuk!' },
};
let CAUSE = CAUSES.fuse;

// Rastgele görev: arıza nedeni, başlangıç oksijeni ve enerjisi değişir; kurallar ve motor aynı kalır
function makeScenario() {
  const keys = Object.keys(CAUSES);
  return {
    id: 1000 + Math.floor(Math.random() * 9000),
    cause: keys[Math.floor(Math.random() * keys.length)],
    dO: [0, 40, 70, 100, 120][Math.floor(Math.random() * 5)],
    dE: [0, 10, 20, 30, 40][Math.floor(Math.random() * 5)],
  };
}
function scenarioData(base, scn) {
  if (!scn) return { ...base, scenario: { cause: 'fuse' } };
  const d = structuredClone(base);
  d.scenario = scn;
  d.resources.oxygen_units -= scn.dO;
  d.resources.energy_units -= scn.dE;
  d.event_logs.find((e) => e.module_id === 'power').message = CAUSES[scn.cause].log;
  d.repair_actions.find((a) => a.id === 'power_fix').name = CAUSES[scn.cause].fix;
  return d;
}

// Her arızanın ilk adımından önce oyuncu kayda bakarak teşhis koyar.
// Doğru cevap veri setindeki olay kaydında yazar; yanlış cevap kaynak harcamaz, hata sayılır.
const logOf = (d, mod) => d.event_logs.find((e) => e.module_id === mod);
const DIAGS = {
  triage: {
    q: '🚨 Önceliklendirme: Hangi arızayla başlamalıyız?',
    log: () => null,
    nova: (d) => d.nova_messages[0].message + ' Hangi tamirin hangisini beklediğine bak.',
    opts: [['power', '⚡ Güç'], ['life', '💨 Hava'], ['attitude', '🧭 Yön'], ['dock', '🔒 Kilit']],
    ok: () => 'power',
    why: { life: 'Hava filtresi güç olmadan çalışmaz (önce sigorta değişmeli).', attitude: 'Yön kartı da güç bekliyor.', dock: 'Kilit, yön ayarını bekliyor; zincirin en sonunda.' },
    good: 'Doğru: hava, yön ve telsiz tamirlerinin hepsi gücü bekliyor. Önce güç!',
  },
  scan: {
    q: '🔍 Teşhis: SCOUT nereyi taramalı?',
    log: (d) => logOf(d, 'power'),
    nova: (d) => d.nova_messages[0].message,
    opts: Object.entries(CAUSES).map(([id, c]) => [id, c.label]),
    ok: (d) => d.scenario.cause,
    good: () => `Doğru teşhis: ${CAUSE.label.slice(CAUSE.label.indexOf(' ') + 1).toLocaleLowerCase('tr')} taranacak.`,
  },
  life: {
    q: '🔍 Teşhis: Havadaki sorunun kaynağı ne?',
    log: (d) => logOf(d, 'life'),
    nova: (d) => d.nova_messages[1].message + ' Kayıtta hangi göstergenin yükseldiğine bak.',
    opts: [['tank', '🧯 Oksijen tankı sızdırıyor'], ['filter', '🌀 CO₂ filtresi tıkandı'], ['heater', '🌡️ Isıtıcı bozuldu']],
    ok: () => 'filter',
    good: 'Doğru: CO₂ yükseliyor ve filtre verimi düşmüş. Filtre değişecek.',
  },
  attitude_fix: {
    q: '🔍 Teşhis: Roket neden yana kaydı?',
    log: (d) => logOf(d, 'attitude'),
    nova: () => 'Kayıtlarda yakıt ya da sensörle ilgili bir uyarı yok. Yanıt vermeyen parçayı ara.',
    opts: [['fuel', '🚀 İtici yakıtı bitti'], ['compass', '🧭 Yön sensörü kirlendi'], ['card', '💾 Kontrol kartı cevap vermiyor']],
    ok: () => 'card',
    good: 'Doğru: kontrol kartı yanıt vermiyor. Kart değişecek, sonra ayar yapılacak.',
  },
  dock_fix: {
    q: '🔍 Teşhis: Kilit neden açılmıyordu?',
    log: (d) => logOf(d, 'dock'),
    nova: () => 'Kilit kaydı bir ön koşuldan söz ediyor. Hangi sistemi beklediğine bak.',
    opts: [['rust', '🔩 Kilit mekanizması sıkıştı'], ['wait', '⏳ Yön doğrulamasını bekliyordu'], ['code', '🔐 Kilit şifresi hatalı']],
    ok: () => 'wait',
    good: 'Doğru: kilit yön doğrulamasını bekliyordu. Yön tamam, şimdi açılabilir.',
  },
  comms_fix: {
    q: '🔍 Teşhis: Telsizde sorun nerede?',
    log: (d) => logOf(d, 'comms'),
    opts: [['antenna', '📡 Anten kırılmış'], ['cable', '🔌 İletişim kablosu hasarlı'], ['speaker', '🔊 Hoparlör bozuk']],
    ok: () => 'cable',
    nova: (d) => d.nova_messages[2].message + ' Paket kaybı, verinin yolda kaybolduğunu gösterir.',
    good: 'Doğru: paket kaybı hattın, yani kablonun hasarlı olduğunu gösteriyor.',
  },
};

// Easter egg: panelin köşesine saklanmış hediye. Her açılışta bir astronotun çocukluk Noel anısı.
// Oyuna hiçbir avantaj sağlamaz, sadece hikâyeye katkı.
const MEMORIES = [
  { who: "Deniz Ayaz'ın", role: 'Komutan', icon: '🔭', text: "Yedi yaşımdaydım. Noel gecesi babamla balkonda battaniyeye sarılıp gökyüzüne baktık. Bir yıldız kaydı, ben de 'Bir gün oraya gideceğim' diye dilek tuttum. Babam gülüp 'Noel'e eve dönmeyi unutma' dedi." },
  { who: "Ece Yıldız'ın", role: 'Sistem Mühendisi', icon: '💡', text: "Ağacın ışıkları hep bozulurdu. Dokuz yaşımda kabloları tek tek söküp yanmayan ampulü buldum. Işıklar yandığında annem beni 'evin mühendisi' ilan etti. O gün bu işi yapacağımı anlamıştım." },
  { who: "Mert Kaya'nın", role: 'Uçuş Mühendisi', icon: '☕', text: "Kar yağdığında dedem ocakta sıcak çikolata yapardı. Bir keresinde kardan bir roket yaptık, dedem de kepçeyle 'yakıt' koydu. Roket uçmadı ama ben o kış astronot olmaya karar verdim." },
  { who: "Selin Aras'ın", role: 'Araştırma Uzmanı', icon: '📓', text: "Her Noel kardeşimle bir 'keşif defteri' tutardık. Pencereye düşen her kar tanesini çizip adını koyardık. Hâlâ o defter bende, bu görevde de yanımda." },
];

// Paneldeki parçalar = aşamalar
const STAGES = [
  { id: 'power', name: 'Güç', tasks: ['scan', 'power_fix'] },
  { id: 'life', name: 'Hava', tasks: ['life'] },
  { id: 'attitude', name: 'Yön', tasks: ['attitude_fix', 'calibrate'] },
  { id: 'dock', name: 'Kilit', tasks: ['dock_fix', 'verify'] },
  { id: 'comms', name: 'Telsiz', tasks: ['comms_fix'], optional: true },
];
const REF_BOT = { scan: 'scout', power_fix: 'spark', life_fast: 'patch', life_eco: 'patch', attitude_fix: 'spark', calibrate: 'scout', dock_fix: 'patch', verify: 'scout', comms_fix: 'spark' };

// Her adımın "sorun ne / neden önemli" açıklaması — veri setindeki sensör ve kayıtlara dayanır
const INFO = {
  scan: {
    problem: (d, s) => `Güç hattı voltajı ${s.modules.power.reading} V, olması gereken ${getModule(d, 'power').nominal_reading} V. Son 25 dakikada hep düştü. Önce arızanın yerini bulmalıyız.`,
    why: 'Arızanın yerini bulmadan tamir edemeyiz. Tarama, neyin değişmesi gerektiğini gösterecek.',
    title: 'Güç hattını tara',
  },
  power_fix: {
    problem: () => CAUSE.found,
    why: 'Güç gelmeden hava filtresi, yön kartı ve telsiz hiç çalışmaz. Diğer bütün tamirler bunu bekliyor.',
    get title() { return CAUSE.fix; },
  },
  life: {
    problem: (d, s) => `Karbondioksit seviyesi ${s.modules.life.reading}, olması gereken ${getModule(d, 'life').nominal_reading}. Filtre tıkalı, oksijen dakikada 2 birim azalıyor.`,
    why: 'Filtre düzelince oksijen tüketimi yarıya iner (dakikada 1). Burada vereceğin karar görevin sonunu etkiler.',
    title: 'Hava filtresini değiştir',
  },
  attitude_fix: {
    problem: (d, s) => `Roket ${s.modules.attitude.reading}° yana kaymış. Yön kontrol kartı cevap vermiyor.`,
    why: 'Roket düz durmazsa istasyondan güvenle ayrılamaz. Önce kart değişecek, sonra ayar yapılacak.',
    title: 'Yön kartını değiştir',
  },
  calibrate: {
    problem: () => 'Yeni kart takıldı ama roket hâlâ kayık duruyor.',
    why: 'Ayar yapılınca yön sistemi NORMAL olur. Kilit de bu ayarı bekliyor.',
    title: 'Yönü ayarla',
  },
  dock_fix: {
    problem: () => 'Roket istasyona kilitli. Kilit, yön ayarı bitene kadar açılamıyordu.',
    why: 'Kilit açılmazsa roket istasyondan ayrılamaz.',
    title: 'Kilidi aç',
  },
  verify: {
    problem: () => 'Bütün parçalar tamir edildi ama otomatik kalkış izni hâlâ kapalı.',
    why: 'Son kontrol listesi doğrulanmadan kalkış izni açılmaz. Bu son adım!',
    title: 'Son kontrolü yap',
  },
  comms_fix: {
    problem: (d, s) => `Telsiz sinyali %${s.modules.comms.reading}, olması gereken %${getModule(d, 'comms').nominal_reading}.`,
    why: 'Kalkış için şart değil. Ama tamir edersen mürettebat inişte aileleriyle canlı görüntülü konuşabilir.',
    title: 'Telsizi tamir et',
  },
};

const DONE_TEXT = {
  scan: 'Arıza bulundu: sigorta yanmış!', power_fix: 'Güç geri geldi!',
  life_fast: 'Hava temizlendi! Oksijen artık yarı hızda azalıyor.', life_eco: 'Hava temizlendi! Oksijen artık yarı hızda azalıyor.',
  attitude_fix: 'Yeni kart takıldı!', calibrate: 'Roket dümdüz oldu!', dock_fix: 'Kilit açıldı!',
  verify: 'Tüm kontroller tamam!', comms_fix: 'Telsiz pırıl pırıl! Aileler canlı yayında bekliyor.',
};
const SKILL = { electrical: 'Elektrik', mechanical: 'Mekanik', diagnostic: 'Tarama', calibration: 'Ayar' };

const isDone = (s, t) => (t === 'life' ? s.completed.includes('life_fast') || s.completed.includes('life_eco') : s.completed.includes(t));
const stageDone = (s, st) => st.tasks.every((t) => isDone(s, t));
const stageProgress = (s, st) => st.tasks.filter((t) => isDone(s, t)).length;

function lockReason(data, state, st) {
  const first = st.tasks.find((t) => !isDone(state, t));
  if (!first) return null;
  const a = getAction(data, first === 'life' ? 'life_fast' : first);
  const missing = a.depends_on.filter((d) => !state.completed.includes(d));
  return missing.length ? `Önce "${INFO[missing[0]]?.title || getAction(data, missing[0]).name}" bitmeli.` : null;
}

function deadEnd(data, state) {
  const remaining = STAGES.filter((s) => !s.optional).flatMap((s) => s.tasks).filter((t) => !isDone(state, t));
  if (!remaining.length) return null;
  const minDur = remaining.reduce((s, t) => s + getAction(data, t === 'life' ? 'life_fast' : t).duration_min, 0);
  if (state.elapsed + minDur > data.mission.departure_deadline_min) return `Kalan işler en az ${minDur} dakika sürer, 360 dakikaya sığmıyor.`;
  const minEnergy = remaining.reduce((s, t) => s + getAction(data, t === 'life' ? 'life_eco' : t).energy_cost, 0);
  if (state.energy - minEnergy < data.resources.minimum_energy_at_departure) return `Kalan işler için enerji yetmiyor. Kalkışta en az ${data.resources.minimum_energy_at_departure} enerji kalmalı.`;
  for (const t of remaining) {
    const opts = t === 'life' ? ['life_fast', 'life_eco'] : [t];
    const ok = opts.some((id) => {
      const a = getAction(data, id);
      return data.bots.some((b) => b.skills.includes(a.required_skill) && state.bots[b.id].battery >= a.battery_cost);
    });
    if (!ok) return `"${getAction(data, opts[0]).name}" için pili yeten robot kalmadı. Robotlar şarj edilemiyor.`;
  }
  // en iyi ihtimalle (filtre hemen hızlı onarılırsa) kalkışta ne kadar oksijen kalır?
  const lifeLeft = remaining.includes('life');
  const restDur = remaining.filter((t) => t !== 'life').reduce((s, t) => s + getAction(data, t).duration_min, 0);
  const bestO2 = state.oxygen - (lifeLeft ? getAction(data, 'life_fast').duration_min * data.resources.oxygen_rate_faulted_per_min : 0) - restDur * data.resources.oxygen_rate_restored_per_min;
  if (bestO2 < data.resources.minimum_oxygen_at_departure) {
    return `Oksijen yetmeyecek: en iyi ihtimalle kalkışta ${Math.max(0, bestO2)} oksijen kalır, en az ${data.resources.minimum_oxygen_at_departure} gerekiyor.`;
  }
  return null;
}

// "Önce bu parçayı yaparsam" kalkışta ne kalır? (Hava hızlı onarımla varsayılır)
function projectStage(data, state, stageId) {
  const order = ['life', 'attitude_fix', 'calibrate', 'dock_fix', 'verify'];
  const chosen = STAGES.find((s) => s.id === stageId).tasks.filter((t) => !isDone(state, t));
  const rest = order.filter((t) => !isDone(state, t) && !chosen.includes(t));
  const seq = [...chosen, ...rest].filter((t) => t !== 'verify');
  if (!isDone(state, 'verify')) seq.push('verify');
  const ids = seq.map((t) => (t === 'life' ? 'life_fast' : t));
  const sim = simulatePlan(data, state, ids.map((id) => ({ bot_id: REF_BOT[id], action_id: id })));
  return sim.ok ? sim.final : null;
}

function availableStages(data, state) {
  return STAGES.filter((st) => !stageDone(state, st) && !lockReason(data, state, st));
}

const FAIL_TIPS = [
  'Hava filtresi bozukken oksijen dakikada 2 azalıyor. Filtreyi ne kadar erken tamir edersen o kadar çok oksijen kalır.',
  'Eko onarım enerji kazandırır ama 25 dakika daha uzun sürer. Bu süre filtre bozukken geçerse pahalıya patlar.',
  'Telsiz isteğe bağlı. Kaynaklar azken onu en sona bırakmak ya da hiç yapmamak daha güvenli.',
];

function Spark({ data, state, moduleId }) {
  const mod = getModule(data, moduleId);
  const vals = [...data.telemetry.filter((t) => t.module_id === moduleId).map((t) => t.value), state.modules[moduleId].reading];
  const w = 260, h = 54;
  const all = [...vals, mod.nominal_reading];
  const min = Math.min(...all), max = Math.max(...all), span = max - min || 1;
  const y = (v) => h - 6 - ((v - min) / span) * (h - 14);
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * (w - 10) + 5},${y(v)}`).join(' ');
  const ok = state.modules[moduleId].status === 'nominal';
  return (
    <div className="spark">
      <span>Sensör geçmişi (21:35 → şimdi)</span>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label={`${mod.metric} değerleri: ${vals.join(', ')}`}>
        <line x1="0" x2={w} y1={y(mod.nominal_reading)} y2={y(mod.nominal_reading)} stroke="#2f9e44" strokeDasharray="4 4" />
        <text x={w - 4} y={y(mod.nominal_reading) < 16 ? y(mod.nominal_reading) + 12 : y(mod.nominal_reading) - 4} textAnchor="end" fontSize="10" fill="#2f9e44">olması gereken</text>
        <polyline points={pts} fill="none" stroke={ok ? '#2f9e44' : '#e2312b'} strokeWidth="3" strokeLinejoin="round" />
        {vals.map((v, i) => <circle key={i} cx={(i / (vals.length - 1)) * (w - 10) + 5} cy={y(v)} r={i === vals.length - 1 ? 5 : 3} fill={ok ? '#2f9e44' : '#e2312b'} />)}
      </svg>
    </div>
  );
}

// Bir seçimden sonra kalan zorunlu işleri doğru robotlarla yaparsak görev nasıl biter?
function projectEnd(data, state, firstId) {
  const rest = ['attitude_fix', 'calibrate', 'dock_fix', 'verify'].filter((t) => !state.completed.includes(t));
  const plan = [firstId, ...rest].map((id) => ({ bot_id: REF_BOT[id], action_id: id }));
  const sim = simulatePlan(data, state, plan);
  return sim.ok ? sim.final : null;
}

function Meter({ icon, label, value, max, min, note, tone }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className={`meter ${tone || ''}`}>
      <div className="meter-top"><span>{icon} {label}</span><b>{value}</b></div>
      <div className="meter-bar" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
        <div className="meter-fill" style={{ width: `${pct}%` }} />
        {min != null && <div className="meter-min" style={{ left: `${(min / max) * 100}%` }} />}
      </div>
      {note && <small>{note}</small>}
    </div>
  );
}

function Delta({ state, cost }) {
  return (
    <div className="delta">
      <div><span>⏱ Zaman</span><b>+{cost.duration} dk</b><small>{state.elapsed} → {state.elapsed + cost.duration} / 360</small></div>
      <div><span>⚡ Enerji</span><b>−{cost.energy}</b><small>{state.energy} → {state.energy - cost.energy}</small></div>
      <div><span>💨 Oksijen</span><b>−{cost.oxygen}</b><small>{state.oxygen} → {state.oxygen - cost.oxygen}</small></div>
    </div>
  );
}

const THINK = 25; // sn: her karar için gerçek zaman
const PEN = 5; // dk: hata / gecikme cezası

// Tamir mini oyunu: imleç gidip gelir, yeşil bölgede basınca robot kusursuz çalışır.
function Qte({ bot, job, hard, onDone }) {
  const [pos, setPos] = useState(0);
  const [res, setRes] = useState(null);
  const posRef = useRef(0);
  const doneRef = useRef(false);
  const slow = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const press = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    const hit = posRef.current >= 0.36 && posRef.current <= 0.64;
    setRes(hit ? 'hit' : 'miss');
    setTimeout(() => onDone(hit), 750);
  };
  useEffect(() => {
    let raf; const t0 = performance.now(); const per = slow ? 2200 : 1200;
    const tick = (t) => {
      if (doneRef.current) return;
      const ph = ((t - t0) / per) % 2;
      posRef.current = ph < 1 ? ph : 2 - ph;
      setPos(posRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const to = setTimeout(press, 8000);
    return () => { cancelAnimationFrame(raf); clearTimeout(to); };
  }, []);
  return (
    <div className="intro qte" role="dialog" aria-modal="true" aria-labelledby="qte-t">
      <div className="intro-card qte-card">
        <small>🤖 {bot.name} · {job}</small>
        <h2 id="qte-t">{res === 'hit' ? '🎯 Tam isabet!' : res === 'miss' ? '💥 Kaçtı!' : 'Robotu yönlendir!'}</h2>
        <p>İmleç <b>yeşil bölgedeyken</b> bas. <b>Kaçırırsan roket düşer, oyun baştan başlar!</b></p>
        <div className={`qte-track ${res || ''}`} aria-hidden="true">
          <span className="qte-zone" />
          <span className="qte-mark" style={{ left: `${pos * 100}%` }} />
        </div>
        <button className="btn qte-btn" onClick={press} autoFocus disabled={!!res}>🔧 ŞİMDİ! <small>(Boşluk)</small></button>
      </div>
    </div>
  );
}

export default function App({ data: baseData }) {
  const [scn, setScn] = useState(null); // null = veri setindeki standart görev
  const data = useMemo(() => scenarioData(baseData, scn), [baseData, scn]);
  CAUSE = CAUSES[data.scenario.cause];
  const initial = useMemo(() => createInitialState(data), [data]);
  const [state, setState] = useState(initial);
  const [past, setPast] = useState([]);
  const [stageSel, setStageSel] = useState(null);
  const [lifeChoice, setLifeChoice] = useState(null);
  const [commsAnswer, setCommsAnswer] = useState(null); // null | 'yes' | 'no'
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const [intro, setIntro] = useState(true);
  const [muted, setMutedState] = useState(false);
  const [phase, setPhase] = useState('play');
  const [log, setLog] = useState([]);
  const [showLog, setShowLog] = useState(false);
  const [diag, setDiag] = useState({}); // teşhis cevapları: { [soru]: 'ok' | yanlış seçim }
  const [mistakes, setMistakes] = useState(0);
  const [lastDiag, setLastDiag] = useState(null);
  const [busyBot, setBusyBot] = useState(null);
  const [memory, setMemory] = useState(null); // easter egg: açık anı
  const [howto, setHowto] = useState(true); // ilk açılışta 10 saniyelik "amacın ne" kartı
  const [qte, setQte] = useState(null); // tamir mini oyunu: { botId }
  const [left, setLeft] = useState(THINK); // gerçek zamanlı karar süresi (sn)
  const [toast, setToast] = useState(null);
  const [fail, setFail] = useState(null); // { kind: 'dead' | 'qte', reason }
  const [falling, setFalling] = useState(false);
  const memIdx = useRef(0);
  const worldBox = useRef(null);
  const world = useRef(null);

  useEffect(() => {
    try {
      world.current = new World(worldBox.current);
      world.current.onBonk = bonk;
      world.current.onLaugh = hoho;
      world.current.onHalay = startHalay;
      world.current.crewMsgs = data.crew.map((c) => ({ name: c.name.split(' ')[0], msg: c.family_message }));
      world.current.setModules(initial.modules, { power: 'broken', life: 'broken', attitude: 'broken', dock: 'broken', comms: 'broken' });
    } catch (e) {
      console.warn('3D başlatılamadı', e);
    }
    return () => world.current?.dispose();
  }, []);

  useEffect(() => {
    if (!busy) world.current?.setModules(state.modules, stageMap);
  }, [state, busy]);

  // 3D başlangıç filmi
  useEffect(() => {
    if (!intro) return;
    startMusic(); // açılış filmi müzikli
    if (!world.current) { setIntro(false); return; }
    let alive = true;
    world.current.playIntro().then(() => alive && setIntro(false));
    return () => { alive = false; };
  }, [intro]);

  const required = STAGES.filter((s) => !s.optional);
  const autoStage = required.find((s) => !stageDone(state, s));
  const requiredDone = !autoStage;
  const commsStage = STAGES[4];
  const commsDone = stageDone(state, commsStage);
  const avail = availableStages(data, state);
  const availReq = avail.filter((s) => !s.optional);
  // birden fazla hedef açıksa sırayı oyuncu seçer
  const mustChoose = !stageSel && availReq.length > 1;
  let stage = stageSel ? STAGES.find((s) => s.id === stageSel) : mustChoose ? null : availReq[0] || null;
  if (!stage && requiredDone && commsAnswer === 'yes' && !commsDone) stage = commsStage;
  const askComms = requiredDone && !commsDone && commsAnswer === null && !stageSel;
  const stageMap = Object.fromEntries(STAGES.map((st) => [st.id, stageDone(state, st) ? 'done' : stageProgress(state, st) > 0 ? 'half' : 'broken']));

  const lc = launchChecks(data, state);
  const dead = !lc.ok && !state.departed ? deadEnd(data, state) : null;
  const rate = oxygenRate(data, state);
  const clock = simClock(data, state.elapsed);
  const task = stage && !stageDone(state, stage) ? stage.tasks.find((t) => !isDone(state, t)) : null;
  const actionId = task === 'life' ? lifeChoice : task;
  const action = actionId ? getAction(data, actionId) : null;
  const locked = stage ? lockReason(data, state, stage) : null;
  const diagKey = !task || locked ? null
    : task === 'scan' && diag.triage !== 'ok' ? 'triage'
    : DIAGS[task] && diag[task] !== 'ok' ? task : null;
  const penalize = (s, min) => ({ ...s, elapsed: s.elapsed + min, oxygen: s.oxygen - min * oxygenRate(data, s) });
  // Standart görev veri setine birebir uyar (VERI_SETI kural 5-6: bekleme ve geçersiz komut kaynak tüketmez).
  // Ceza yalnızca 🎲 ileri seviye görevde gerçek kaynak yer.
  const hard = !!scn;
  const say = (min, why, r) => {
    setToast(hard ? { text: `−${min} dk · −${min * r} oksijen`, why, k: Date.now() } : { text: why, why: 'Hata sayıldı, puanını etkiler', k: Date.now() });
    setLog((l) => [{ time: clock.time, ok: false, text: hard ? `${why}: ${min} dk kaybedildi` : `${why} (hata sayıldı)` }, ...l]);
  };
  function waste(min, why) {
    say(min, why, rate);
    if (!hard) { if (why === 'Karar gecikti') setMistakes((m) => m + 1); return; }
    setState((s) => penalize(s, min));
    setPast([]);
  }
  const answer = (key, id) => {
    const ok = id === DIAGS[key].ok(data);
    setDiag((d) => ({ ...d, [key]: ok ? 'ok' : id }));
    if (ok) setLastDiag(key); else { setMistakes((m) => m + 1); waste(PEN, 'Yanlış teşhis'); }
  };

  // ---- gerçek zamanlı baskı: her karar için THINK saniye ----
  const thinking = phase === 'play' && !intro && !howto && !busy && !memory && !showLog && !dead && !qte && !fail && !falling;
  // kaynaklar yetmiyorsa roket ve Noel Baba düşer, görev biter
  useEffect(() => {
    if (!dead || busy || phase !== 'play' || fail || falling || intro) return;
    setFalling(true);
    setQte(null);
    (world.current ? world.current.crash('Ho ho... olamaz! Kaynaklar yetmedi, tutunun!') : Promise.resolve())
      .then(() => { setFalling(false); setFail({ kind: 'dead', reason: dead }); });
  }, [dead, busy, phase, fail, falling, intro]);
  const closeFail = () => { world.current?.recover(); setFail(null); };
  // yeşil kaçırılınca düşen roketten sonra oyun kendiliğinden baştan başlar
  useEffect(() => {
    if (fail?.kind !== 'qte') return;
    const t = setTimeout(() => { world.current?.recover(); reset(); }, 4500);
    return () => clearTimeout(t);
  }, [fail]);
  const decisionKey = `${stage?.id}|${task}|${diagKey}|${mustChoose}|${askComms}|${state.history.length}|${lifeChoice}`;
  useEffect(() => { setLeft(THINK); }, [decisionKey]);
  useEffect(() => {
    if (!thinking) return;
    const t = setInterval(() => setLeft((l) => l - 1), 1000);
    return () => clearInterval(t);
  }, [thinking]);
  useEffect(() => {
    if (left > 0 || !thinking) return;
    waste(PEN, 'Karar gecikti');
    setLeft(THINK);
  }, [left, thinking]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  const stepNo = required.reduce((n, s) => n + stageProgress(state, s), 0) + 1;
  const totalSteps = required.reduce((n, s) => n + s.tasks.length, 0);

  function run(botId) {
    if (!action || busy || qte) return;
    const bot = getBot(data, botId);
    const r = apply(data, state, { bot_id: botId, action_id: action.id });
    if (!r.ok) {
      setFeedback({ type: 'err', title: 'Bu robot bu işi yapamaz', lines: r.reasons });
      setMistakes((m) => m + 1);
      setLog((l) => [{ time: clock.time, ok: false, text: `${bot.name} → ${action.name}: ${r.reasons[0]}` }, ...l]);
      waste(PEN, 'Yanlış robot');
      return;
    }
    setFeedback(null);
    setQte({ botId });
  }

  async function finishRun(botId, hit) {
    setQte(null);
    const bot = getBot(data, botId);
    const r = apply(data, state, { bot_id: botId, action_id: action.id });
    if (!r.ok) return;
    if (!hit) {
      setMistakes((m) => m + 1);
      setFalling(true);
      if (world.current) await world.current.crash(`Ho ho... ${bot.name} ayarı kaçırdı! Düşüyoruz!`);
      setFalling(false);
      setFail({ kind: 'qte', reason: `${bot.name} yeşil bölgeyi tutturamadı, roket dengesini kaybetti ve düştü.` });
      return;
    }
    const c = costOf(data, state, action);
    const fixed = Object.entries(action.module_updates).filter(([, s]) => s === 'nominal').map(([k]) => getModule(data, k).name);
    setPast((p) => [...p, { state, lifeChoice, commsAnswer }]);
    setFeedback(null);
    setBusy(true);
    setBusyBot(bot.name);
    setState(r.state);
    setLog((l) => [{ time: simClock(data, r.state.elapsed).time, ok: true, text: `${bot.name} → ${action.name} (${c.duration} dk, −${c.energy} enerji, −${c.oxygen} O₂)${fixed.length ? ' · ' + fixed.join(', ') + ' NORMAL' : ''}` }, ...l]);
    if (world.current) {
      world.current.timeScale = 1;
      const ns = Object.fromEntries(STAGES.map((st) => [st.id, stageDone(r.state, st) ? 'done' : stageProgress(r.state, st) > 0 ? 'half' : 'broken']));
      startMusic();
      await world.current.playRepair({ moduleId: action.module_id, botId, newModules: r.state.modules, newStages: ns, big: fixed.length > 0, botName: bot.name, job: `${action.name}!`, finale: STAGES.filter((st) => !st.optional).every((st) => stageDone(r.state, st)) && !STAGES.filter((st) => !st.optional).every((st) => stageDone(state, st)) });
      stopMusic();
    }
    setBusy(false);
    setStageSel(stage && !stageDone(r.state, stage) ? stage.id : null);
    setFeedback({ type: 'ok', title: action.id === 'scan' ? CAUSE.done : DONE_TEXT[action.id], lines: [`🎯 Tam isabet! ${bot.name} işi ${c.duration} dakikada bitirdi.`] });
  }

  function undo() {
    if (!past.length || busy) return;
    const prev = past[past.length - 1];
    setPast(past.slice(0, -1));
    setState(prev.state);
    setLifeChoice(prev.lifeChoice);
    setCommsAnswer(prev.commsAnswer);
    setFeedback(null);
    setLog((l) => [{ time: simClock(data, prev.state.elapsed).time, ok: true, text: 'Son adım geri alındı.' }, ...l]);
  }

  function reset(fresh = initial) {
    stopMusic();
    world.current?.reset();
    setState(fresh); setPast([]); setStageSel(null); setLifeChoice(null); setCommsAnswer(null);
    setFeedback(null); setBusy(false); setPhase('play'); setLog([]); setMistakes(0); setDiag({}); setQte(null); setLeft(THINK); setToast(null); setFail(null); setFalling(false); setLastDiag(null);
  }

  function newMission() {
    if (busy) return;
    const next = makeScenario();
    setScn(next);
    reset(createInitialState(scenarioData(baseData, next)));
  }

  function easyMission() {
    if (busy) return;
    setScn(null);
    reset(createInitialState(scenarioData(baseData, null)));
  }

  async function doLaunch() {
    const r = launch(data, state);
    if (!r.ok) { setFeedback({ type: 'err', title: 'Kalkış izni yok', lines: r.checks.filter((c) => !c.ok).map((c) => c.label) }); return; }
    setState(r.state);
    setBusy(true);
    setPhase('flight');
    startMusic();
    const stars = scoreStars(data, initial, r.state).filter((x) => x.ok).length;
    const comment = stars === 3 ? 'Ho ho ho! 🎁 Bu yıl en güzel hediyeyi siz hak ettiniz! Sıkı tutunun, Noel\'e eve gidiyoruz!'
      : stars === 2 ? 'Ho ho ho! 🦌 Geyiklerim hazır, kızağım sizi eve çekiyor. Mutlu Noeller!'
      : 'Ho ho! 🎄 Kıl payı yetiştik ama Noel mucizesi bu! Hadi eve!';
    if (world.current) await world.current.launch(comment);
    setBusy(false);
    setPhase('home');
    stopMusic(); // rapor açılınca halay biter
  }

  function pickStage(id) {
    if (busy) return;
    setStageSel(id);
    if (id === 'comms') setCommsAnswer('yes');
    setFeedback(null);
  }

  // ---------- karar kartı ----------
  let card;
  if (busy) {
    card = (
      <div className="card busy-card" aria-live="polite">
        <b>{phase === 'flight' ? 'Kalkış! 🚀' : `${busyBot || 'Robot'} tamir ediyor, Noel Baba yardım ediyor…`}</b>
        {phase !== 'flight' && (
          <div className="row busy-actions">
            <button className="btn ghost dark" onClick={() => world.current && (world.current.timeScale = 5)}>Hızlandır ⏩</button>
            <button className="btn ghost dark" onClick={() => world.current?.skipRepair()}>Atla ⏭</button>
          </div>
        )}
      </div>
    );
  } else if (askComms) {
    const c = costOf(data, state, getAction(data, 'comms_fix'));
    card = (
      <div className="card task">
        {feedback?.type === 'ok' && <div className="feedback ok"><b>{feedback.title}</b></div>}
        <span className="chip">Son karar</span>
        <h2>Telsizi de tamir edelim mi?</h2>
        <p className="lead">Roket kalkışa hazır. Telsiz kalkış için şart değil, ama sonucu değiştirir.</p>
        <div className="choices">
          <button className="choice" onClick={() => setCommsAnswer('yes')}>
            <b>📡 Evet, tamir et</b>
            <span>+{c.duration} dk · −{c.energy} enerji · −{c.oxygen} oksijen</span>
            {(() => {
              const e = state.energy - c.energy, o = state.oxygen - c.oxygen;
              const r = data.resources;
              const ok = e >= r.minimum_energy_at_departure && o >= r.minimum_oxygen_at_departure;
              return <span className={`end ${ok ? 'good' : 'bad'}`}>Kalkışta kalır: <b>{e}</b> enerji · <b>{o}</b> oksijen{ok ? '' : ` ⚠ en az ${r.minimum_energy_at_departure} enerji / ${r.minimum_oxygen_at_departure} oksijen gerekir, kalkamazsın!`}</span>;
            })()}
            <small>Mürettebat inişte aileleriyle <b>canlı görüntülü</b> konuşur.</small>
          </button>
          <button className="choice" onClick={() => setCommsAnswer('no')}>
            <b>🚀 Hayır, hemen kalk</b>
            <span>Kaynaklar korunur, {c.duration} dk erken varış</span>
            <small>Aile mesajları parazitli gelir, inişten sonra okunur.</small>
          </button>
        </div>
      </div>
    );
  } else if (mustChoose) {
    const faulty = state.modules.life.status !== 'nominal';
    card = (
      <div className="card task">
        {feedback?.type === 'ok' && <div className="feedback ok"><b>{feedback.title}</b>{feedback.lines.map((l, i) => <div key={i}>{l}</div>)}</div>}
        <span className="chip">Senin kararın</span>
        <h2>Şimdi neyi tamir edelim?</h2>
        <p className="lead">Birden fazla parça tamire hazır. <b>Hangisini önce yapacağını sen seç</b>, sıra sonucu değiştirir: {faulty ? 'filtre bozukken her dakika 2 oksijen gidiyor.' : 'oksijen artık dakikada 1 azalıyor.'}</p>
        <div className="goal-list">
          {avail.map((st) => {
            const t = st.tasks.find((x) => !isDone(state, x));
            const durs = st.tasks.filter((x) => !isDone(state, x)).map((x) => getAction(data, x === 'life' ? 'life_fast' : x).duration_min);
            const dur = durs.reduce((a, b) => a + b, 0);
            const o2 = dur * oxygenRate(data, state);
            const end = projectStage(data, state, st.id);
            return (
              <button key={st.id} className={`goal ${st.optional ? 'opt' : ''}`} onClick={() => pickStage(st.id)}>
                <b>{st.name}{st.optional ? ' (isteğe bağlı)' : ''}</b>
                <span>{INFO[t].title} · {st.tasks.filter((x) => !isDone(state, x)).length} adım</span>
                <small>{dur} dk · bu sürede {o2} oksijen gider{st.id === 'life' ? ' · bitince tüketim yarıya iner' : ''}</small>
                {end && <span className={`end ${end.oxygen < 60 ? 'bad' : end.oxygen >= 150 ? 'good' : ''}`}>Önce bunu yaparsan kalkışta ≈ <b>{end.oxygen}</b> oksijen kalır{st.optional ? ' (telsiz dahil)' : ''}</span>}
              </button>
            );
          })}
        </div>
        <details className="nova"><summary>💡 NOVA'ya sor</summary><p>{faulty ? data.nova_messages[1].message + ' Oksijeni korumak istiyorsan önce Hava parçasını düşün.' : data.nova_messages[2].message}</p></details>
      </div>
    );
  } else if (task) {
    const info = INFO[task];
    card = (
      <div className="card task">
        <div className="task-head">
          <span className="chip">{stage.optional ? 'Ek görev' : `Adım ${Math.min(stepNo, totalSteps)} / ${totalSteps}`}</span>
          <span className="chip soft">{getModule(data, stage.id).name}</span>
        </div>
        <h2>{info.title}</h2>
        <p className="problem-line"><span className="tag red">Sorun</span>{info.problem(data, state)}</p>
        <Spark data={data} state={state} moduleId={stage.id} />
        {avail.length > 1 && !stage.optional && <button className="link" onClick={() => { setStageSel(null); setFeedback(null); }}>← Başka bir parça seç</button>}
        {stage.optional && !requiredDone && <button className="link" onClick={() => { setStageSel(null); setFeedback(null); }}>← Vazgeç, başka parça seç</button>}

        {locked ? (
          <div className="feedback err"><b>Bu parça şimdilik kilitli</b><div>{locked}</div></div>
        ) : (
          <>
            {task === 'life' && !diagKey && (
              <>
                <h3>Nasıl tamir edelim? <small>(senin kararın)</small></h3>
                <div className="choices">
                  {['life_fast', 'life_eco'].map((id) => {
                    const c = costOf(data, state, getAction(data, id));
                    const end = projectEnd(data, state, id);
                    return (
                      <button key={id} className={`choice ${lifeChoice === id ? 'on' : ''}`} onClick={() => { setLifeChoice(id); setFeedback(null); }} aria-pressed={lifeChoice === id}>
                        <b>{id === 'life_fast' ? '⚡ Hızlı onarım' : '🌿 Eko onarım'}</b>
                        <span>Şimdi: {c.duration} dk · −{c.energy} enerji · −{c.oxygen} oksijen</span>
                        {end && <span className="end">Görev sonunda kalır: <b>{end.energy}</b> enerji · <b>{end.oxygen}</b> oksijen · kalkış {simClock(data, end.elapsed).time}</span>}
                        <small>{id === 'life_fast' ? 'Filtre çabuk düzelir, daha çok oksijen kalır.' : 'Düşük güçte test: enerji tasarrufu, ama 25 dk daha uzun.'}</small>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {lastDiag && lastDiag !== diagKey && (lastDiag === task || (lastDiag === 'triage' && task === 'scan')) && (
              <p className="diag-ok">✓ {typeof DIAGS[lastDiag].good === 'function' ? DIAGS[lastDiag].good() : DIAGS[lastDiag].good}</p>
            )}
            {diagKey ? (() => {
              const D = DIAGS[diagKey];
              const lg = D.log(data);
              const wrong = diag[diagKey] && diag[diagKey] !== 'ok' ? diag[diagKey] : null;
              return (
                <div className="diag">
                  <h3>{D.q}</h3>
                  {lg && <p className="log-line"><time>{lg.timestamp.slice(11, 16)}</time> {lg.message}</p>}
                  {D.nova && <details className="nova" key={diagKey}><summary>💡 NOVA'ya sor</summary><p>🤖 NOVA: {D.nova(data)}</p></details>}
                  <div className="diag-opts">
                    {D.opts.map(([id, label]) => (
                      <button key={id} className={`btn ghost dark ${wrong === id ? 'wrong' : ''}`} onClick={() => answer(diagKey, id)}>{label}</button>
                    ))}
                  </div>
                  {wrong && <p className="diag-no" role="alert">{D.why?.[wrong] || 'Kayıt bunu söylemiyor, bir daha oku.'} <b>{hard ? `${PEN} dk kaybettin.` : 'Hata sayıldı.'}</b></p>}
                </div>
              );
            })() : action && (
              <>
                {(() => {
                  const c = costOf(data, state, action);
                  const bot = data.bots.find((x) => x.skills.includes(action.required_skill));
                  const suffix = { spark: "'a", scout: "'a", patch: "'e" }[bot.id];
                  return (
                    <div className="assign">
                      <p className="cost-line">⏱ +{c.duration} dk · ⚡ −{c.energy} enerji · 💨 −{c.oxygen} oksijen</p>
                      <h3 className="bot-q">Hangi robot gitsin? <small>(gereken yetenek: <b>{SKILL[action.required_skill]}</b>)</small></h3>
                      <div className="bot-pick">
                        {data.bots.map((b) => (
                          <button key={b.id} className="bot-btn" data-bot={b.id} onClick={() => run(b.id)}>
                            <BotFace id={b.id} size={34} />
                            <b>{b.name}</b>
                            <small>{b.skills.map((k) => SKILL[k]).join(', ')}</small>
                            <small>🔋 {state.bots[b.id].battery}</small>
                          </button>
                        ))}
                      </div>
                      <details className="more">
                        <summary>Detay</summary>
                        <p><span className="tag blue">Neden önemli?</span>{info.why}</p>
                        <Delta state={state} cost={c} />
                        <div className="assign-bot">
                          <BotFace id={bot.id} size={48} />
                          <div>
                            <b>Görevli robot: {bot.name}</b>
                            <small>Bu işte <b>{SKILL[action.required_skill]}</b> yeteneği gerekiyor, bu yetenek sadece {bot.name}{suffix === "'e" ? "'te" : "'ta"} var.</small>
                            <small>🔋 Pil {state.bots[bot.id].battery} → {state.bots[bot.id].battery - action.battery_cost} (şarj edilemez)</small>
                          </div>
                        </div>
                      </details>
                    </div>
                  );
                })()}
              </>
            )}
            {task === 'life' && !diagKey && !lifeChoice && <p className="pick">👆 Önce yukarıdan bir onarım yolu seç.</p>}
          </>
        )}

        {feedback && (
          <div className={`feedback ${feedback.type}`} role={feedback.type === 'err' ? 'alert' : 'status'}>
            <b>{feedback.title}</b>
            {feedback.lines.map((l, i) => <div key={i}>{l}</div>)}
            {feedback.type === 'err' && <div className="calm">{hard ? `Yanlış seçim ${PEN} dk yedi, tekrar dene.` : 'Kaynak harcanmadı, hata sayıldı. Tekrar dene.'}</div>}
          </div>
        )}
      </div>
    );
  } else {
    card = (
      <div className={`card task ${lc.ok ? 'go' : ''}`}>
        {feedback?.type === 'ok' && <div className="feedback ok"><b>{feedback.title}</b></div>}
        <h2>{lc.ok ? 'Kalkışa hazırız! 🎄' : 'Kalkış kontrolü'}</h2>
        <ul className="checks">
          {lc.checks.map((c) => <li key={c.id} className={c.ok ? 'ok' : 'no'}>{c.ok ? '✓' : '✗'} {c.label}</li>)}
        </ul>
        <button className="btn launch" onClick={doLaunch} disabled={!lc.ok}>🚀 KALKIŞ! Eve dönüyoruz</button>
      </div>
    );
  }

  return (
    <div className={`app ${busy ? 'is-busy' : ''} ${intro || phase === 'flight' || falling ? 'in-intro' : ''}`}>
      <div className="world" ref={worldBox} aria-label="3D sahne: mahsur kalan kapsül ve Noel Baba'nın kızağı" role="img" />

      <header className="hud">
        <div className="brand">
          <h1>Mürettebatı eve getir!</h1>
          <small>Aurora-26 · {clock.text} · {scn ? `🎲 Görev #${scn.id}` : 'Görev: veri seti'}</small>
        </div>
        <div className="alerts" role="status" aria-live="polite">
          {(() => {
            const bad = data.modules.filter((m) => ['critical', 'blocked'].includes(state.modules[m.id].status)).length;
            return bad > 0 ? <span className="alert-pill critical">⚠ {bad} kritik arıza</span> : null;
          })()}
          {phase === 'play' && (() => {
            const left = Math.floor(state.oxygen / rate);
            return <span className={`alert-pill ${rate === 2 ? 'critical' : 'calm'}`}>💨 Bu hızla oksijen {simClock(data, state.elapsed + left).time}'da biter ({left} dk)</span>;
          })()}
        </div>
        <div className="meters">
          <Meter icon="⏱" label="Zaman" value={state.elapsed} max={360} note="360 dk içinde kalkmalı" tone={state.elapsed > 300 ? 'warn' : ''} />
          <Meter icon="⚡" label="Enerji" value={state.energy} max={220} min={30} note="Kalkışta en az 30" tone={state.energy < 30 ? 'bad' : ''} />
          <Meter icon="💨" label="Oksijen" value={state.oxygen} max={460} min={60} note={rate === 2 ? 'Filtre bozuk: 2/dk azalıyor' : '1/dk azalıyor'} tone={rate === 2 ? 'warn' : ''} />
        </div>
      </header>

      <aside className="side">
        {phase === 'play' && !busy && (
          <div className={`goal-strip ${left <= 8 && thinking ? 'hurry' : ''}`} role="timer" aria-live="off">
            <span>🎯 Oksijen bitmeden onar ve kalk</span>
            <span className="think"><span className="think-bar"><span style={{ width: `${(Math.max(left, 0) / THINK) * 100}%` }} /></span>⏳ {Math.max(left, 0)} sn</span>
          </div>
        )}
        {card}
        {!busy && (
          <div className="row small-actions icons">
            {[
              ['↶', 'Geri al', undo, !past.length],
              ['⟲', 'Baştan', () => reset(), false],
              ['🎲', scn ? 'Yeni zor görev' : 'Zor moda geç', newMission, false],
              ...(scn ? [['🏠', 'Kolay moda dön', easyMission, false]] : []),
              ['📋', 'Sensörler', () => setShowLog(true), false],
              ['🎬', 'Film', () => setIntro(true), false],
            ].map(([ic, label, fn, dis]) => (
              <div className="icon-wrap" key={label}>
                <button className="btn ghost" onClick={fn} disabled={dis} aria-label={label} title={label}>{ic}</button>
                <span>{label}</span>
              </div>
            ))}
          </div>
        )}
      </aside>

      <nav className="panel" aria-label="Arızalı kontrol paneli">
        {STAGES.map((st, i) => {
          const done = stageDone(state, st);
          const prog = stageProgress(state, st);
          const active = stage?.id === st.id && !done && !askComms;
          const cls = done ? 'done' : prog > 0 ? 'half' : st.optional ? 'optional' : 'broken';
          return (
            <button key={st.id} className={`part ${cls} ${active ? 'active' : ''}`} onClick={() => pickStage(st.id)} aria-current={active ? 'step' : undefined} disabled={busy}>
              <span className="part-no">{i + 1}</span>
              <span className="part-name">{st.name}</span>
              <span className="part-state">{done ? 'TAMAM' : prog > 0 ? `${prog}/${st.tasks.length}` : st.optional ? 'İsteğe bağlı' : STATUS_TR[state.modules[st.id].status]}</span>
            </button>
          );
        })}
        <button className="secret-gift" onClick={() => { setMemory(MEMORIES[memIdx.current % MEMORIES.length]); memIdx.current += 1; }} aria-label="Gizli hediye kutusu" title="?">🎁</button>
        <div className={`part launch-part ${lc.ok ? 'ready' : ''}`}>
          <span className="part-no">★</span>
          <span className="part-name">Kalkış</span>
          <span className="part-state">{lc.ok ? 'HAZIR' : 'Bekliyor'}</span>
        </div>
      </nav>

      {memory && (
        <div className="intro" role="dialog" aria-modal="true" aria-labelledby="mem-t" onClick={(e) => e.target === e.currentTarget && setMemory(null)}>
          <div className="intro-card memory-card">
            <div className="memory-icon" aria-hidden="true">{memory.icon}</div>
            <small>🎁 Gizli hediyeyi buldun!</small>
            <h2 id="mem-t">{memory.who} çocukluk Noel'i</h2>
            <p className="memory-role">{memory.role}</p>
            <p className="memory-text">"{memory.text}"</p>
            <button className="btn" onClick={() => setMemory(null)} autoFocus>Kapat</button>
          </div>
        </div>
      )}

      {showLog && (
        <div className="intro" role="dialog" aria-modal="true" aria-labelledby="log-t" onClick={(e) => e.target === e.currentTarget && setShowLog(false)}>
          <div className="intro-card logbook">
            <div className="logbook-head">
              <h2 id="log-t">📋 Görev kaydı</h2>
              <button className="btn ghost dark" onClick={() => setShowLog(false)} aria-label="Kapat" autoFocus>✕</button>
            </div>
            <h3>Modüller ve sensörler</h3>
            <table className="lb-table"><tbody>
              {data.modules.map((m) => (
                <tr key={m.id}><td>{m.name}</td><td className={`st-${state.modules[m.id].status}`}>{STATUS_TR[state.modules[m.id].status]}</td><td>{state.modules[m.id].reading} / {m.nominal_reading} {m.unit === 'boolean_01' ? '' : m.unit}</td></tr>
              ))}
            </tbody></table>
            <div className="lb-row">
              <div>
                <h3>Robot pilleri</h3>
                {data.bots.map((b) => (
                  <div key={b.id} className="lb-bat"><span>{b.name}</span><span className="pil"><span style={{ width: `${(state.bots[b.id].battery / b.battery_units) * 100}%` }} /></span><b>{state.bots[b.id].battery}</b></div>
                ))}
              </div>
              <div>
                <h3>Yedek parçalar</h3>
                <ul className="lb-parts">
                  {data.inventory.map((it) => <li key={it.id}><span>{it.name}</span><b className={state.inventory[it.id] ? '' : 'zero'}>{state.inventory[it.id]}</b></li>)}
                </ul>
              </div>
            </div>
            <h3>Olay kayıtları</h3>
            <ul className="log">
              {log.map((e, i) => <li key={i} className={e.ok ? '' : 'bad'}><time>{e.time}</time> {e.text}</li>)}
              {[...data.event_logs].reverse().map((e) => <li key={e.id} className={`old sev-${e.severity}`}><time>{e.timestamp.slice(11, 16)}</time> {e.message}</li>)}
            </ul>
          </div>
        </div>
      )}
      <button className="mute-fab" onClick={() => { setMuted(!muted); setMutedState(!muted); }} aria-label={muted ? 'Sesi aç' : 'Sesi kapat'} aria-pressed={muted} title={muted ? 'Sesi aç' : 'Sesi kapat'}>{muted ? '🔇' : '🔊'}</button>
      {toast && <div className="toast" key={toast.k} role="alert"><b>{toast.text}</b><span>{toast.why}</span></div>}
      {qte && action && <Qte key={qte.n || 0} bot={getBot(data, qte.botId)} job={action.name} hard={hard} onDone={(hit) => finishRun(qte.botId, hit)} />}
      {howto && !intro && phase === 'play' && (
        <div className="intro" role="dialog" aria-modal="true" aria-labelledby="how-t">
          <div className="intro-card howto">
            <h2 id="how-t">🎯 Amacın: ekibi eve getir</h2>
            <p>Oksijen bitmeden <b>4 arızayı onar</b> ve roketi kaldır.</p>
            <ol>
              <li>🔍 Kaydı oku, <b>arızayı teşhis et</b></li>
              <li>🤖 Doğru robotu seç, <b>yeşil bölgede bas</b> (kaçırırsan roket düşer!)</li>
              <li>⏳ <b>Acele et:</b> her hata ve her {THINK} sn kararsızlık {hard ? `${PEN} dk oksijen yer` : 'puanını düşürür'}</li>
            </ol>
            <button className="btn" onClick={() => { setHowto(false); stopMusic(); }} autoFocus>Başla! 🚀</button>
          </div>
        </div>
      )}
      {intro && (
        <div className="intro-film">
          <div className="film-title">🎄 Mürettebatı eve getir!</div>
          <button className="btn skip" onClick={() => world.current?.skipIntro()} autoFocus>Atla ⏭</button>
        </div>
      )}
      {fail && !busy && phase === 'play' && (
        <div className="intro" role="alertdialog" aria-modal="true" aria-labelledby="fail-t">
          <div className="intro-card fail">
            <h2 id="fail-t">Görev başarısız 😢</h2>
            <p className="fail-reason">🚀💥 {fail.reason}</p>
            <div className="delta">
              <div><span>⏱ Zaman</span><b>{state.elapsed} dk</b></div>
              <div><span>⚡ Enerji</span><b>{state.energy}</b></div>
              <div><span>💨 Oksijen</span><b>{state.oxygen}</b></div>
            </div>
            {state.history.length > 0 && <h3>Görev raporu</h3>}
            <ol className="report">
              {state.history.map((h) => <li key={h.action_id}>{simClock(data, h.start).time} · {getBot(data, h.bot_id).name} → {getAction(data, h.action_id).name} <small>(−{h.oxygen} O₂)</small></li>)}
            </ol>
            <p className="tip">💡 {FAIL_TIPS[state.history.length % FAIL_TIPS.length]}</p>
            <div className="row">
              {fail.kind === 'qte'
                ? <p className="tip">⏳ Oyun birkaç saniye içinde baştan başlıyor…</p>
                : <button className="btn" onClick={() => { closeFail(); undo(); }} disabled={!past.length}>↶ Son adımı geri al</button>}
              <button className="btn ghost dark" onClick={() => reset()}>⟲ Baştan başla</button>
            </div>
          </div>
        </div>
      )}
      {phase === 'home' && <Home data={data} initial={initial} state={state} commsFixed={commsDone} mistakes={mistakes} onReset={() => reset()} chart={<ResourceChart data={data} points={pointsFromHistory(initial, state.history)} />} />}
    </div>
  );
}
