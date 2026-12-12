import React from 'react';

// El çizimi masal kitabı tarzı küçük SVG parçaları (hediyeler, yıldızlar, UFO, ay...)

export const PALETTE = {
  navy: '#121f63',
  swirl: '#8fa7e8',
  swirlLight: '#b8c8f3',
  blue: '#2346c9',
  blueDark: '#17309a',
  red: '#e2312b',
  pink: '#f5a3bd',
  yellow: '#f6d83d',
  green: '#2f9e44',
  white: '#ffffff',
};

export function Star({ x, y, r = 14, color = PALETTE.yellow, outline = false, rot = 0, className }) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    return `${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`;
  }).join(' ');
  return (
    <polygon
      className={className}
      points={pts}
      transform={`translate(${x} ${y}) rotate(${rot})`}
      fill={outline ? 'none' : color}
      stroke={color}
      strokeWidth={outline ? 3.5 : 1.5}
      strokeLinejoin="round"
    />
  );
}

export function Gift({ x, y, s = 30, box = PALETTE.red, ribbon = PALETTE.green, rot = 0 }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s / 30})`}>
      <rect x="-14" y="-8" width="28" height="22" rx="2" fill={box} />
      <rect x="-16" y="-14" width="32" height="8" rx="2" fill={box} stroke="#0002" />
      <rect x="-3" y="-14" width="6" height="28" fill={ribbon} />
      <path d="M0 -14 C-10 -26 -16 -14 0 -14 C16 -14 10 -26 0 -14" fill="none" stroke={ribbon} strokeWidth="3.5" />
    </g>
  );
}

export function Ball({ x, y, r = 12, a = PALETTE.red, b = PALETTE.green }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={a} />
      <path d={`M${-r} 0 A${r} ${r} 0 0 0 ${r} 0 Z`} fill={b} />
      <path d={`M${-r * 0.3} ${-r} A${r} ${r} 0 0 0 ${-r * 0.3} ${r}`} fill={PALETTE.yellow} opacity=".9" />
    </g>
  );
}

export function Cane({ x, y, s = 1, rot = 0 }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <path d="M0 26 L0 -6 A8 8 0 0 1 16 -6" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <path d="M0 26 L0 -6 A8 8 0 0 1 16 -6" fill="none" stroke={PALETTE.red} strokeWidth="6" strokeDasharray="5 5" strokeLinecap="round" />
    </g>
  );
}

export function Ufo({ x, y, s = 1, className }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} className={className}>
      <ellipse cx="0" cy="-6" rx="16" ry="13" fill="#d9e4ff" />
      <ellipse cx="0" cy="4" rx="46" ry="13" fill={PALETTE.red} />
      <ellipse cx="0" cy="0" rx="34" ry="5" fill={PALETTE.blue} />
      {[-24, -8, 8, 24].map((dx) => <circle key={dx} cx={dx} cy="5" r="3.5" fill="#fff" />)}
    </g>
  );
}

export function Moon({ x, y, r = 70 }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M${r * 0.2} ${-r} A${r} ${r} 0 1 0 ${r * 0.9} ${r * 0.55} A${r * 0.78} ${r * 0.78} 0 1 1 ${r * 0.2} ${-r} Z`} fill={PALETTE.yellow} stroke="#e6b800" strokeWidth="3" />
    </g>
  );
}

export function Planet({ x, y, r = 26 }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(-15)`}>
      <circle r={r} fill={PALETTE.pink} />
      <ellipse rx={r * 1.8} ry={r * 0.35} fill="none" stroke={PALETTE.blue} strokeWidth="4" />
      <path d={`M${-r} 0 A${r} ${r} 0 0 0 ${r} 0`} fill={PALETTE.pink} />
    </g>
  );
}

const BOT_COLORS = { spark: '#f6d83d', patch: '#e2312b', scout: '#2f9e44' };

export function BotFace({ id, size = 56 }) {
  const c = BOT_COLORS[id];
  return (
    <svg width={size} height={size} viewBox="0 0 60 60" aria-hidden="true">
      <line x1="30" y1="10" x2="30" y2="2" stroke="#121f63" strokeWidth="3" />
      <circle cx="30" cy="3" r="3.5" fill={c} stroke="#121f63" strokeWidth="2" />
      <rect x="8" y="10" width="44" height="38" rx="12" fill={c} stroke="#121f63" strokeWidth="3" />
      <rect x="15" y="18" width="30" height="18" rx="8" fill="#fff" stroke="#121f63" strokeWidth="2" />
      <circle cx="24" cy="27" r="3.5" fill="#121f63" />
      <circle cx="36" cy="27" r="3.5" fill="#121f63" />
      {id === 'spark' && <path d="M31 39 l-5 7 h5 l-3 6 l8 -9 h-5 l3 -4 z" fill="#121f63" />}
      {id === 'patch' && <path d="M22 42 h16" stroke="#fff" strokeWidth="4" strokeLinecap="round" />}
      {id === 'scout' && <circle cx="30" cy="43" r="3" fill="#fff" />}
      <rect x="2" y="24" width="6" height="12" rx="3" fill={c} stroke="#121f63" strokeWidth="2" />
      <rect x="52" y="24" width="6" height="12" rx="3" fill={c} stroke="#121f63" strokeWidth="2" />
    </svg>
  );
}
