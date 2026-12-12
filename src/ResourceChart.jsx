import React from 'react';

/** Zaman içinde oksijen ve enerji. points: [{t, energy, oxygen}] */
export function pointsFromHistory(initial, history) {
  const pts = [{ t: 0, energy: initial.energy, oxygen: initial.oxygen }];
  let e = initial.energy, o = initial.oxygen;
  for (const h of history) {
    e -= h.energy;
    o -= h.oxygen;
    pts.push({ t: h.end, energy: e, oxygen: o });
  }
  return pts;
}

export default function ResourceChart({ data, points, title = 'Kaynaklar zamanla nasıl azalıyor?', dashed = false }) {
  const W = 400, H = 150, L = 34, R = 10, T = 10, B = 22;
  const maxY = data.resources.oxygen_units;
  const maxT = data.mission.departure_deadline_min;
  const x = (t) => L + (t / maxT) * (W - L - R);
  const y = (v) => T + (1 - v / maxY) * (H - T - B);
  const line = (k) => points.map((p) => `${x(p.t).toFixed(1)},${y(p[k]).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  const minO = data.resources.minimum_oxygen_at_departure;
  const minE = data.resources.minimum_energy_at_departure;
  return (
    <figure className="rchart">
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Son durum: ${last.t}. dakika, oksijen ${last.oxygen}, enerji ${last.energy}`}>
        {[0, 120, 240, 360].map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={T} y2={H - B} stroke="#dfe6fb" />
            <text x={x(t)} y={H - 6} fontSize="10" textAnchor="middle" fill="#5a6497">{t} dk</text>
          </g>
        ))}
        {[0, 200, 400].map((v) => (
          <text key={v} x={L - 4} y={y(v) + 3} fontSize="10" textAnchor="end" fill="#5a6497">{v}</text>
        ))}
        <line x1={L} x2={W - R} y1={y(minO)} y2={y(minO)} stroke="#4cc9f0" strokeDasharray="4 3" />
        <line x1={L} x2={W - R} y1={y(minE)} y2={y(minE)} stroke="#e0a800" strokeDasharray="4 3" />
        <polyline points={line('oxygen')} fill="none" stroke="#1c8fd6" strokeWidth="3" strokeDasharray={dashed ? '6 4' : undefined} />
        <polyline points={line('energy')} fill="none" stroke="#e0a800" strokeWidth="3" strokeDasharray={dashed ? '6 4' : undefined} />
        <circle cx={x(last.t)} cy={y(last.oxygen)} r="4.5" fill="#1c8fd6" />
        <circle cx={x(last.t)} cy={y(last.energy)} r="4.5" fill="#e0a800" />
        <text x={Math.min(x(last.t) + 6, W - 60)} y={y(last.oxygen) - 6} fontSize="11" fontWeight="700" fill="#1c8fd6">O₂ {last.oxygen}</text>
        <text x={Math.min(x(last.t) + 6, W - 60)} y={y(last.energy) + 14} fontSize="11" fontWeight="700" fill="#b38600">⚡ {last.energy}</text>
      </svg>
      <div className="rlegend"><span className="o">— Oksijen (kesik çizgi: en az {minO})</span><span className="e">— Enerji (kesik çizgi: en az {minE})</span></div>
    </figure>
  );
}
