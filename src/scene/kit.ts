/**
 * Night train's drawn parts, as SVG strings.
 *
 * Every function here takes numbers and fixed colours only. Names that come from the server or
 * the web (runs, sources) are never put into these strings: React draws them, so they stay escaped.
 * `u` is the size unit of a part, 1 being the size it was drawn at.
 */
export const YELLOW = '#FFC629';
const YELLOW_DARK = '#D99A00';
export const GRAY = '#8DA2C2';
export const GRAY_DARK = '#657BA0';
/** Below this width a scene switches to its small composition. */
export const NARROW = 900;

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const each = <T,>(items: readonly T[], draw: (item: T, i: number) => string) => items.map(draw).join('');

export const unit = (W: number) => (W > NARROW ? 1.5 : W > 560 ? 1.25 : 1);

const box = (x: number, y: number, s: number, c = YELLOW, d = YELLOW_DARK) =>
  `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${s}" height="${s}" rx="${s * 0.16}" fill="${c}"/><rect x="${x.toFixed(1)}" y="${(y + s * 0.62).toFixed(1)}" width="${s}" height="${s * 0.38}" rx="${s * 0.16}" fill="${d}"/>`;

/** `n` crates in rows of `cols`, stacked up from the bottom left corner. */
export const crates = (n: number, cols: number, s: number, x: number, y: number, c?: string, d?: string) =>
  each(range(n), i => box(x + (i % cols) * (s + 1.5), y - (Math.floor(i / cols) + 1) * (s + 1.5), s, c, d));

export const wheel = (x: number, y: number, r: number) =>
  `<g class="wh" style="transform-origin:${x}px ${y}px"><circle cx="${x}" cy="${y}" r="${r}" fill="#16233F"/><circle cx="${x}" cy="${y}" r="${r * 0.62}" fill="#8FA3C4"/><path d="M${x - r * 0.6},${y}h${r * 1.2}M${x},${y - r * 0.6}v${r * 1.2}" stroke="#16233F" stroke-width="${r * 0.22}"/></g>`;

export const wagon = (x: number, y: number, w: number, n: number, u: number, c?: string, d?: string) => {
  const s = Math.min(12 * u, (w - 4 * u) / 3 - 1.5);
  const pad = (w - 3 * (s + 1.5) + 1.5) / 2;
  return `${crates(n, 3, s, x + pad, y - 25 * u, c, d)}<rect x="${x}" y="${y - 26 * u}" width="${w}" height="${16 * u}" rx="${3 * u}" fill="#2B4C8C"/><rect x="${x}" y="${y - 26 * u}" width="${w}" height="${4 * u}" rx="${2 * u}" fill="#5E86CC"/><rect x="${x - 3 * u}" y="${y - 14 * u}" width="${w + 6 * u}" height="${4 * u}" fill="var(--iron)"/>${wheel(x + 9 * u, y - 5 * u, 5.5 * u)}${wheel(x + w - 9 * u, y - 5 * u, 5.5 * u)}`;
};

/** The engine. `lit` is whether anyone is aboard; `beam` 0 is dark, 1 a headlight, 2 a searchlight. */
export const loco = (x: number, y: number, u: number, lit = true, beam: 0 | 1 | 2 = lit ? 1 : 0) => {
  const w = 88 * u;
  const win = lit ? '#FFF1B8' : '#31415F';
  const body = lit ? YELLOW : '#C9B26A';
  return `${beam ? `<path class="beam" style="transform-origin:${x + w - 6 * u}px ${y - 25 * u}px" d="M${x + w - 6 * u},${y - 25 * u}l${(beam > 1 ? 150 : 74) * u},${(beam > 1 ? -34 : -9) * u}v${(beam > 1 ? 84 : 40) * u}Z" fill="#FFF6D0" opacity=".34"/>` : ''}
    <path d="M${x},${y - 12 * u}V${y - 56 * u}q0,${-6 * u} ${6 * u},${-6 * u}H${x + 60 * u}q${9 * u},0 ${14 * u},${8 * u}L${x + 86 * u},${y - 32 * u}q${3 * u},${5 * u} ${3 * u},${10 * u}V${y - 12 * u}Z" fill="${body}"/><path d="M${x},${y - 28 * u}H${x + 87.5 * u}q${1.5 * u},${3 * u} ${1.5 * u},${6 * u}V${y - 20 * u}H${x}Z" fill="#10203F"/><path d="M${x + 3 * u},${y - 62 * u}H${x + 60 * u}q${5 * u},0 ${9 * u},${3 * u}H${x + u}Z" fill="#fff" opacity=".75"/>
    ${each([8, 25], a => `<rect x="${x + a * u}" y="${y - 52 * u}" width="${13 * u}" height="${15 * u}" rx="${3 * u}" fill="${win}"/>`)}<path d="M${x + 46 * u},${y - 52 * u}H${x + 60 * u}q${5 * u},0 ${8 * u},${5 * u}L${x + 76 * u},${y - 37 * u}H${x + 46 * u}Z" fill="${win}"/><circle cx="${x + 82 * u}" cy="${y - 24 * u}" r="${3.4 * u}" fill="${lit ? '#fff' : '#56657F'}"/>
    <rect x="${x - 3 * u}" y="${y - 14 * u}" width="${w + 2 * u}" height="${5 * u}" rx="2" fill="var(--iron)"/>${each([13, 27, 58, 72], a => wheel(x + a * u, y - 5.5 * u, 6 * u))}`;
};

export type Light = 'red' | 'green' | 'dark';
export const signal = (x: number, y: number, u: number, light: Light = 'red') => {
  const lamps = [['#FF5247', light === 'red', 137], ['#27D98A', light === 'green', 113]] as const;
  return `<g><rect x="${x - 2.5 * u}" y="${y - 118 * u}" width="${5 * u}" height="${118 * u}" fill="var(--iron)"/><rect x="${x - 13 * u}" y="${y - 150 * u}" width="${26 * u}" height="${50 * u}" rx="${13 * u}" fill="#0C1730" stroke="#5E86CC" stroke-width="${1.5 * u}"/>${each(lamps, ([c, on, a]) => `${on ? `<circle cx="${x}" cy="${y - a * u}" r="${22 * u}" fill="${c}" opacity=".22" class="glow"/>` : ''}<circle cx="${x}" cy="${y - a * u}" r="${8.5 * u}" fill="${on ? c : '#263655'}"/>`)}</g>`;
};

export const track = (x: number, x2: number, y: number) => {
  let g = '';
  for (let a = x; a < x2 - 6; a += 17) g += `<rect x="${a}" y="${y + 3}" width="9" height="5" rx="1" fill="var(--sleeper)"/>`;
  return `${g}<rect x="${x}" y="${y}" width="${Math.max(0, x2 - x)}" height="3.5" fill="var(--rail)"/>`;
};

const pine = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0,-58L15,-30H8L20,-10H-20L-8,-30H-15Z" fill="#1D4680"/><path d="M0,-58L15,-30Q6,-36 0,-31Q-6,-36 -15,-30Z" fill="#F2F7FC"/><path d="M8,-30L20,-10Q10,-17 4,-11Q-4,-17 -20,-10L-8,-30Z" fill="#DCE9F6"/><rect x="-3" y="-11" width="6" height="12" fill="#16305C"/></g>`;

const hill = (W: number, base: number, a: number, l: number, f: number, c: string) => {
  let d = `M0,${base}`;
  for (let x = 0; x <= W; x += 16) d += `L${x},${(base - a * (0.5 + 0.5 * Math.sin((x / l) * 6.283 + f)) - a * 0.3 * Math.sin((x / l) * 12.566 + f)).toFixed(1)}`;
  return `<path d="${d}V${base + 200}H0Z" fill="${c}"/>`;
};

const moonAt = (x: number, y: number) => `<path transform="translate(${x} ${y})" d="M6,-23A24,24 0 1 0 23,8A20,20 0 0 1 6,-23Z" fill="#FFF6D8"/>`;

/** Night sky, hills and snow, with the ground at `gy`. `move` lets the hills pass by. */
export const backdrop = (W: number, H: number, gy: number, { move = false, moon = true, pines = [0.08, 0.2, 0.47, 0.58, 0.83, 0.95] }: { move?: boolean; moon?: boolean; pines?: number[] } = {}) =>
  `<defs><linearGradient id="night-sky" x1="0" x2="0" y1="0" y2="1"><stop style="stop-color:var(--sky-1)"/><stop offset=".62" style="stop-color:var(--sky-2)"/><stop offset="1" style="stop-color:var(--sky-3)"/></linearGradient></defs><rect width="${W}" height="${gy + 20}" fill="url(#night-sky)"/>${moon && W > NARROW ? moonAt(W * 0.7, 112) : ''}
    <g class="${move ? 'far' : ''}">${hill(W * 2, gy, 74, W > 750 ? W / 3 : W, 1, 'var(--hill-1)')}</g><g class="${move ? 'near' : ''}">${hill(W * 2, gy, 34, W > 700 ? W / 4 : W / 2, 3, 'var(--hill-2)')}${each([...pines, ...pines.map(f => f + 1)], (f, i) => pine(W * f, gy + 1, 0.62 + 0.2 * (i % 3)))}</g><rect y="${gy - 1}" width="${W}" height="${Math.max(0, H - gy + 1)}" fill="var(--snow)"/>`;

/** Falling snow. It keeps clear of the words, which sit top left, and below them on a small window. */
export const flakes = (W: number, y = 90) => {
  const small = W <= NARROW;
  const x0 = small ? 0 : Math.max(700, (W - 1360) / 2 + 700);
  const top = small ? 300 : y;
  return `<g fill="#fff">${each(range(18), i => `<circle class="fl" style="animation-delay:${-(i * 0.83) % 7}s;animation-duration:${6 + (i % 4)}s" cx="${small ? Math.round(((i * 0.618) % 1) * W) : x0 + ((i * 131 + 23) % Math.max(200, W - x0 - 20))}" cy="${top + ((i * 47) % 130)}" r="${2 + (i % 3) * 0.7}"/>`)}</g>`;
};

/** A long goods station with `n` crates on its platform. */
export const station = (x: number, y: number, w: number, h: number, n: number, s: number, lit = true) => {
  const k = Math.max(3, Math.round(w / 78));
  const cols = Math.max(4, Math.floor((w - 30) / (s + 1.5)));
  return `<rect x="${x + 14}" y="${y - h + 16}" width="${w - 28}" height="${h - 24}" fill="${lit ? '#3B4F78' : '#1A2A4C'}"/>${each(range(k), i => `<rect x="${x + 28 + (i * (w - 56)) / k}" y="${y - h + 28}" width="${(w - 56) / k - 12}" height="${h * 0.25}" rx="4" fill="${lit ? '#FFF1B8' : '#2B3C61'}"/>`)}
    <path d="M${x - 6},${y - h + 18}L${x + 14},${y - h - 6}H${x + w - 14}L${x + w + 6},${y - h + 18}Z" fill="#173163"/><path d="M${x + 8},${y - h + 1}L${x + 14},${y - h - 12}Q${x + w * 0.3},${y - h - 22} ${x + w * 0.5},${y - h - 13}T${x + w - 14},${y - h - 11}L${x + w - 8},${y - h + 1}Z" fill="#fff"/><rect x="${x - 6}" y="${y - h + 16}" width="${w + 12}" height="6" fill="#0C1730"/>${each([0.02, 0.98], f => `<rect x="${x + w * f - 3}" y="${y - h + 20}" width="6" height="${h - 20}" fill="#0C1730"/>`)}${crates(n, cols, s, x + (w - cols * (s + 1.5)) / 2, y - 14)}`;
};

export const platform = (x: number, W: number, y: number) => `<rect x="${x}" y="${y - 14}" width="${W}" height="14" fill="#C5D6E8"/><rect x="${x}" y="${y - 14}" width="${W}" height="3" fill="${YELLOW}"/>`;

/** The engine shed, where a dataset is built. The track runs through its doorway. */
export const shed = (x: number, y: number, w: number, h: number, { open = true, smoke = false } = {}) =>
  `${smoke ? each([0, 1, 2], i => `<circle class="puff" style="animation-delay:${-i * 1.1}s" cx="${x + w * 0.76}" cy="${y - h * 1.02}" r="${h * 0.09}" fill="#fff"/>`) : ''}<rect x="${x + w * 0.72}" y="${y - h}" width="${w * 0.09}" height="${h * 0.3}" fill="#122752"/><path d="M${x},${y}V${y - h * 0.62}L${x + w / 2},${y - h}L${x + w},${y - h * 0.62}V${y}Z" fill="#24437F"/><path d="M${x - 8},${y - h * 0.59}L${x + w / 2},${y - h - 8}L${x + w + 8},${y - h * 0.59}L${x + w + 2},${y - h * 0.54}L${x + w / 2},${y - h + 8}L${x - 2},${y - h * 0.54}Z" fill="#fff"/>
    <path d="M${x + w * 0.14},${y}V${y - h * 0.5}Q${x + w * 0.14},${y - h * 0.58} ${x + w * 0.22},${y - h * 0.58}H${x + w * 0.78}Q${x + w * 0.86},${y - h * 0.58} ${x + w * 0.86},${y - h * 0.5}V${y}Z" fill="${open ? '#FFDF8C' : '#122752'}"/>${open
      ? `<rect x="${x + w * 0.14}" y="${y - h * 0.1}" width="${w * 0.72}" height="${h * 0.1}" fill="#E0AE43"/>${each([0.3, 0.5, 0.7], f => `<path d="M${x + w * f},${y - h * 0.58}v${h * 0.09}" stroke="#24437F" stroke-width="3"/><circle cx="${x + w * f}" cy="${y - h * 0.47}" r="${h * 0.03}" fill="#fff"/>`)}`
      : each([0.32, 0.5, 0.68], f => `<rect x="${x + w * f - 1.5}" y="${y - h * 0.57}" width="3" height="${h * 0.57}" fill="#24437F"/>`)}<circle cx="${x + w / 2}" cy="${y - h * 0.75}" r="${h * 0.07}" fill="#FFF1B8"/>`;

/** A pine lying across the track. */
export const fallenTree = (x: number, y: number, u: number) =>
  `<rect x="${x + 96 * u}" y="${y - 19 * u}" width="${34 * u}" height="${13 * u}" fill="#7A5538"/><ellipse cx="${x + 130 * u}" cy="${y - 12.5 * u}" rx="${4 * u}" ry="${6.5 * u}" fill="#D9AE82"/>${each([[62, 44, 44], [32, 40, 34], [0, 40, 24]], ([a, w, h]) => `<path d="M${x + a * u},${y - 12 * u}L${x + (a + w) * u},${y - (12 + h) * u}Q${x + (a + w - 8) * u},${y - 10 * u} ${x + (a + w) * u},${y + (h * 0.42 - 6) * u}Z" fill="#1D4680"/><path d="M${x + a * u},${y - 12 * u}L${x + (a + w) * u},${y - (12 + h) * u}L${x + (a + w - 5) * u},${y - (h * 0.5 + 10) * u}Q${x + (a + w * 0.6) * u},${y - (h * 0.5 + 16) * u} ${x + a * u},${y - 12 * u}Z" fill="#fff"/>`)}`;

export const buffer = (x: number, y: number, u: number) =>
  `<rect x="${x}" y="${y - 40 * u}" width="${7 * u}" height="${42 * u}" fill="var(--iron)"/><rect x="${x - 8 * u}" y="${y - 40 * u}" width="${12 * u}" height="${15 * u}" rx="${3 * u}" fill="#FF5247"/><rect x="${x - 8 * u}" y="${y - 34 * u}" width="${12 * u}" height="${4 * u}" fill="#fff"/><path d="M${x + 5 * u},${y - 32 * u}L${x + 34 * u},${y}" stroke="var(--iron)" stroke-width="${6 * u}"/>`;

/** The crawler's inspection trolley. */
export const trolley = (x: number, y: number, u: number, on = true) =>
  `<rect x="${x}" y="${y - 17 * u}" width="${70 * u}" height="${8 * u}" rx="${3 * u}" fill="${on ? YELLOW : '#C9B26A'}"/><rect x="${x}" y="${y - 12 * u}" width="${70 * u}" height="${3.5 * u}" fill="#10203F"/><path d="M${x + 27 * u},${y - 16 * u}L${x + 35 * u},${y - 42 * u}L${x + 43 * u},${y - 16 * u}Z" fill="#2B4C8C"/><g class="pump" style="transform-origin:${x + 35 * u}px ${y - 42 * u}px"><rect x="${x + 6 * u}" y="${y - 45 * u}" width="${58 * u}" height="${5 * u}" rx="${2.5 * u}" fill="#8FA3C4"/><rect x="${x + 3 * u}" y="${y - 50 * u}" width="${5 * u}" height="${14 * u}" rx="${2.5 * u}" fill="#fff"/><rect x="${x + 62 * u}" y="${y - 50 * u}" width="${5 * u}" height="${14 * u}" rx="${2.5 * u}" fill="#fff"/></g>${on ? `<path d="M${x + 70 * u},${y - 23 * u}l${62 * u},${-9 * u}v${32 * u}Z" fill="#FFF6D0" opacity=".34"/>` : ''}<rect x="${x + 60 * u}" y="${y - 28 * u}" width="${10 * u}" height="${12 * u}" rx="${3 * u}" fill="${on ? '#FFF1B8' : '#56657F'}"/>${wheel(x + 14 * u, y - 6 * u, 7.5 * u)}${wheel(x + 56 * u, y - 6 * u, 7.5 * u)}`;

/** One crawled page. */
export const sheet = (x: number, y: number, s: number, c = '#fff') =>
  `<rect x="${x}" y="${y}" width="${s}" height="${s * 1.25}" rx="${s * 0.12}" fill="${c}"/>${each([0.28, 0.5, 0.72], (f, i) => `<rect x="${x + s * 0.18}" y="${y + s * 1.25 * f}" width="${s * (i === 2 ? 0.4 : 0.64)}" height="${s * 0.09}" rx="1" fill="#10203F" opacity=".45"/>`)}`;

export const pole = (x: number, y: number, h: number) =>
  `<rect x="${x - 3}" y="${y - h}" width="6" height="${h}" fill="var(--iron)"/><rect x="${x - 17}" y="${y - h + 9}" width="34" height="5" rx="2" fill="var(--iron)"/>${each([-14, 14], a => `<rect x="${x + a - 2.5}" y="${y - h + 2}" width="5" height="8" rx="2" fill="#9CC9EE"/>`)}`;

/** A signpost with three arms, each pointing right (true) or left. */
export const signpost = (x: number, y: number, u: number, arms: readonly boolean[]) =>
  `<rect x="${x - 2.5 * u}" y="${y - 78 * u}" width="${5 * u}" height="${78 * u}" fill="var(--iron)"/>${each(arms, (right, i) => {
    const yy = y - (76 - i * 21) * u;
    const w = 46 * u;
    return `<path d="${right ? `M${x - 6 * u},${yy}h${w}l${9 * u},${8 * u}l${-9 * u},${8 * u}h${-w}Z` : `M${x + 6 * u},${yy}h${-w}l${-9 * u},${8 * u}l${9 * u},${8 * u}h${w}Z`}" fill="#fff"/><path d="${right ? `M${x + 2 * u},${yy + 8 * u}h${28 * u}` : `M${x - 2 * u},${yy + 8 * u}h${-28 * u}`}" stroke="#2B4C8C" stroke-width="${3.4 * u}" stroke-linecap="round"/>`;
  })}`;

/** A long wagon with room for a name on its side. Drawn at x 0, so a transform can roll it along. */
export const longWagon = (y: number, w: number, n: number) => {
  const s = w < 90 ? 8 : 15;
  const cols = Math.max(1, Math.floor((w - (w < 90 ? 4 : 12)) / (s + 1.5)));
  const axles = w < 60 ? [9, w - 9] : [20, 36, w - 36, w - 20];
  return `${crates(n, cols, s, (w - cols * (s + 1.5) + 1.5) / 2, y - 45)}<rect x="0" y="${y - 46}" width="${w}" height="30" rx="4" fill="#2B4C8C"/><rect x="0" y="${y - 46}" width="${w}" height="5" rx="2.5" fill="#5E86CC"/><rect x="-4" y="${y - 18}" width="${w + 8}" height="5" fill="var(--iron)"/>${each(axles, a => wheel(a, y - 6.5, 7))}`;
};
