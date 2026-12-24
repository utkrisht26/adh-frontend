import {
  GRAY, GRAY_DARK, backdrop, buffer, crates, fallenTree, flakes, loco, platform, pole, sheet, shed,
  signal, signpost, station, track, trolley, unit, wagon, wheel, type Light,
} from './kit';

/** The height a scene needs under the words: on a phone, from 700 px, and from 900 px. */
export type Room = readonly [phone: number, tablet: number, laptop: number];
/**
 * A picture for the top of a page. `key` names it, so an unchanged scene keeps its animations when the page re-renders.
 * On a wide window the words sit on the sky beside the drawing, and `top` is 0. On a smaller one the drawing gets its
 * `room` under them, and `top` is where the words end. The stylesheet decides which (see windows.css).
 */
export interface Scene { key: string; room: Room; draw: (W: number, H: number, top: number) => string }

const scene = (key: string, room: Room, draw: Scene['draw']): Scene => ({ key, room, draw });
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const wide = (W: number) => W > 700;
/** Rooms of the scenes that React draws itself. */
export const YARD_ROOM: Room = [268, 300, 322];
export const ROLLING_ROOM: Room = [118, 122, 142];

/** The plain night behind the map of runs. */
export const night = scene('night', [104, 118, 118], (W, H, top) => backdrop(W, H, H - 8, { pines: W < 900 ? [] : [0.04, 0.12, 0.5, 0.71, 0.96] }) + flakes(W, top, 60));

/** An engine with a searchlight, looking for sources. */
export const searching = scene('searching', [160, 178, 196], (W, H, top) => {
  const u = unit(W) * 1.15; const y = H - 26; const x = wide(W) ? W * 0.3 : 58;
  return backdrop(W, H, y - 6, { pines: [0.06, 0.5, 0.93] }) + flakes(W, top, 250) + track(0, W, y)
    + signpost(wide(W) ? W * 0.62 : W - 72, y, u * 1.15, [true, false, true])
    + `<g class="seek">${wagon(x - 66 * u, y, 58 * u, 0, u)}${loco(x, y, u, true, 2)}</g>`;
});

/** Rough pages go into the shed, checked records come out. */
export const building = scene('building', [216, 250, 292], (W, H, top) => {
  const u = unit(W); const y = H - 26; const sw = 190 * u; const x = wide(W) ? W * 0.56 - sw / 2 : W / 2 - sw / 2 - 14;
  const before = wide(W) ? (W > 1300 ? 3 : 2) : 1; const after = wide(W) ? 3 : 1;
  return backdrop(W, H, y - 6, { pines: [0.03, 0.97] }) + track(0, W, y)
    + range(before).map(i => `<g class="goes-in">${wagon(x - (i + 1) * 74 * u + 8 * u, y, 64 * u, 9, u, GRAY, GRAY_DARK)}</g>`).join('')
    + range(after).map(i => `<g class="comes-out">${wagon(x + sw + i * 74 * u + 2 * u, y, 64 * u, 6, u)}</g>`).join('')
    + shed(x, y + 2, sw, 168 * u, { smoke: true }) + flakes(W, top, 250);
});

/** Loaded and waiting outside the closed shed. */
export const ready = scene('ready', [200, 234, 272], (W, H, top) => {
  const u = unit(W); const y = H - 26; const sw = 178 * u; const x = wide(W) ? W * 0.66 : W - sw * 0.86;
  return backdrop(W, H, y - 6, { moon: false, pines: [0.05, 0.24, 0.93] }) + track(0, W, y)
    + (W > 1400 ? wagon(x - 330 * u, y, 58 * u, 9, u) : '') + wagon(x - 264 * u, y, 58 * u, 9, u) + wagon(x - 200 * u, y, 58 * u, 9, u)
    + loco(x - 134 * u, y, u) + shed(x, y + 2, sw, 158 * u, { open: false }) + signal(x - 20 * u, y, u * 0.85) + flakes(W, top, 250);
});

const ARRIVED: Room = [186, 190, 190];
/** `n` crates on the platform. */
export const arrived = (n: number) => scene(`arrived-${n}`, ARRIVED, (W, H, top) => {
  const y = H - 24;
  if (top) {
    const w = Math.min(W - 32, 480);
    return backdrop(W, H, y - 6, { moon: false, pines: wide(W) ? [0.62, 0.72, 0.95] : [] }) + platform(0, W, y) + station(16, y, w, 138, n, w > 400 ? 14 : 12.2)
      + (wide(W) ? loco(w + 60, y, 1.25) : '') + track(0, W, y) + flakes(W, top);
  }
  if (H < 340) return backdrop(W, H, y - 6, { pines: [0.42, 0.95] }) + platform(0, W, y) + loco(W * 0.5, y, 1.1) + crates(n, 24, 13, W * 0.62, y - 14) + track(0, W, y) + flakes(W, top);
  return backdrop(W, H, y - 6, { pines: [0.04, 0.12, 0.3, 0.96] }) + platform(0, W, y) + station(W * 0.55, y, W * 0.36, 170, n, 20) + loco(W * 0.38, y, 1.5) + track(0, W, y) + flakes(W, top);
});

/** Where each siding leaves the main line in the report, as a share of the page width. */
export const lossAt = (i: number, of: number) => 0.185 + i * Math.min(0.108, 0.54 / of);

/** The report: records leave the shed, each check takes some off to its own siding, the rest reach the platform. */
export const report = (kept: number, lost: readonly number[]) => scene(`report-${kept}-${lost.join('.')}`, ARRIVED, (W, H, top) => {
  if (top) return arrived(kept).draw(W, H, top);
  const y = H - 92; const sx = W * 0.74; const sw = Math.min(W - sx - 40, 420);
  const sidings = lost.map((n, i) => {
    const x = W * lossAt(i, lost.length); const sy = y + 62;
    return `<path d="M${x - 58},${y + 1.5}C${x - 14},${y + 2} ${x - 44},${sy} ${x},${sy + 1.5}" stroke="var(--rail)" stroke-width="3.5" fill="none"/>${track(x - 2, x + 62, sy)}${crates(n, 6, 8, x + 2, sy, GRAY, GRAY_DARK)}${buffer(x + 64, sy + 2, 0.55)}`;
  }).join('');
  return backdrop(W, H, y - 8, { pines: [0.04, 0.3, 0.52] }) + flakes(W, top) + platform(sx - 40, W, y) + station(sx, y, sw, 170, kept, 14)
    + track(0, W, y) + sidings + shed(-34, y + 2, W * 0.09 + 34, 118) + wagon(W * 0.102, y, 70, 9, 1.1);
});

/** Hit a limit: the train is stuck in a drift. */
export const snowedIn = scene('snowed-in', [210, 288, 288], (W, H, top) => {
  const u = wide(W) ? 1.8 : 1.3; const y = H - 44; const x = Math.max(W * 0.5 - 110 * u, top ? 0 : 420); const ww = 64 * u;
  const drift = `M0,${H}V${y + 4}Q${W * 0.12},${y - 14 * u} ${W * 0.26},${y - 6}T${W * 0.5},${y - 14}Q${x + 190 * u},${y - 74 * u} ${x + 226 * u},${y - 12 * u}T${W},${y}V${H}Z`;
  return backdrop(W, H, y - 6, { moon: false }) + track(0, W, y) + signal(Math.min(W - 26, x + 252 * u), y, u * 0.92)
    + wagon(x, y, ww, 0, u) + wagon(x - ww - 5 * u, y, ww, 0, u) + loco(x + ww + 5 * u, y, u, false)
    + `<path d="M${x + ww + 8 * u},${y - 61 * u}q${28 * u},${-12 * u} ${60 * u},${-u}l${6 * u},${4 * u}h${-66 * u}Z" fill="#fff"/><path d="${drift}" fill="var(--snow)"/><path d="${drift}" transform="translate(0 16)" fill="var(--snow-2)"/>`
    + flakes(W, top) + flakes(W * 0.9, top);
});

/** Something failed: a tree lies across the line. */
export const blockedLine = scene('blocked-line', [170, 172, 172], (W, H, top) => {
  const u = wide(W) ? 1.6 : 1.15; const y = H - 26; const x = top ? (wide(W) ? W * 0.3 : 38) : Math.max(W * 0.4, 480);
  return backdrop(W, H, y - 6, { pines: [0.05, 0.2, 0.9] }) + track(0, W, y) + wagon(x - 70 * u, y, 62 * u, 4, u) + loco(x, y, u)
    + fallenTree(x + 112 * u, y + 2, u * (wide(W) ? 1.35 : 1.2)) + flakes(W, top, 120);
});

/** Cancelled: parked at the end of a siding. */
export const parked = scene('parked', [130, 134, 148], (W, H, top) => {
  const u = unit(W) * 1.1; const y = H - 26; const x = wide(W) ? W * (top ? 0.5 : 0.56) : W - 200 * u;
  return backdrop(W, H, y - 6) + track(0, x + 128 * u, y) + buffer(x + 112 * u, y + 2, u)
    + wagon(x - 70 * u, y, 62 * u, 1, u) + wagon(x - 138 * u, y, 62 * u, 0, u) + loco(x, y, u, false) + flakes(W, top, 200);
});

/** Nothing to take: empty wagons at the signal. */
export const emptyWagons = scene('empty-wagons', [170, 230, 262], (W, H, top) => {
  const u = unit(W) * 1.1; const y = H - 26; const x = wide(W) ? W * (top ? 0.5 : 0.56) : W - 146 * u;
  return backdrop(W, H, y - 6) + track(0, W, y) + signal(x + 118 * u, y, u * 0.9) + loco(x, y, u)
    + wagon(x - 70 * u, y, 62 * u, 0, u) + wagon(x - 138 * u, y, 62 * u, 0, u) + flakes(W, top, 250);
});

/** Waiting for the server's word: an unlit signal on an empty line. */
export const quietLine = scene('quiet-line', [210, 270, 320], (W, H, top) => {
  const y = H - 24;
  return backdrop(W, H, y - 6, { pines: [0.1, 0.22, 0.36, 0.68, 0.8, 0.93] }) + track(0, W, y) + signal(W * 0.52, y, unit(W) * 1.25, 'dark') + flakes(W, top, 230);
});

/** An empty platform. */
export const emptyPlatform = scene('empty-platform', [190, 218, 218], (W, H, top) => {
  const y = H - 24; const w = wide(W);
  return backdrop(W, H, y - 6) + platform(0, W, y) + station(w ? W * (top ? 0.3 : 0.45) : 12, y, w ? W * (top ? 0.5 : 0.45) : W - 24, w ? 170 : 132, 0, 12) + track(0, W, y) + flakes(W, top, 270);
});

/** The server doesn't answer: the station is dark and its wire is down. */
export const darkStation = scene('dark-station', [216, 244, 244], (W, H, top) => {
  const w = wide(W); const y = H - 24; const a = w ? W * 0.72 : W - 74; const h = w ? 200 : 148;
  return backdrop(W, H, y - 6, { moon: false }) + platform(0, W, y) + station(w ? W * 0.24 : 12, y, w ? W * 0.38 : W * 0.62, w ? 160 : 122, 0, 12, false) + pole(a, y - 12, w ? 190 : 138)
    + `<path d="M${a - 14},${y - h}C${a - 60},${y - 90} ${a - 66},${y - 60} ${a - 58},${y - 18}" stroke="var(--iron)" stroke-width="2.5" fill="none"/><path d="M${a + 14},${y - h}Q${a + 50},${y - (w ? 170 : 120)} ${W + 10},${y - h}" stroke="var(--iron)" stroke-width="2.5" fill="none"/>`
    + track(0, W, y) + flakes(W, top, 210);
});

export const CARGO_GLYPH: Record<string, string> = { text: 'Aa', code: '{ }' };

/** The depot, with a wagon for what the new run will carry. */
export const depot = (modality: string) => scene(`depot-${['text', 'code', 'image', 'video'].includes(modality) ? modality : 'other'}`, [196, 200, 200], (W, H, top) => {
  const u = 1.08; const y = H - 24; const sw = 176 * u; const x = wide(W) ? W * 0.4 : -34;
  const wx = x + sw * 0.86 + 96 * u; const ww = wide(W) ? 150 : Math.min(118, W - wx - 14); const hh = 62 * u; const by = y - 16 * u - hh;
  const glyph = CARGO_GLYPH[modality];
  const cargo = glyph ? `<text x="${wx + ww / 2}" y="${by + hh * 0.5 + 13 * u}" text-anchor="middle" font-size="${30 * u}" font-weight="800" fill="#fff">${glyph}</text>`
    : modality === 'image' ? `<circle cx="${wx + ww * 0.32}" cy="${by + hh * 0.42}" r="${5 * u}" fill="#FFF1B8"/><path d="M${wx + 18},${by + hh - 14}l${ww * 0.26},${-hh * 0.36}l${ww * 0.16},${hh * 0.2}l${ww * 0.12},${-hh * 0.14}l${ww * 0.2},${hh * 0.3}Z" fill="#8DBFEA"/>`
    : modality === 'video' ? `<path d="M${wx + ww / 2 - 9 * u},${by + hh * 0.52 - 11 * u}l${20 * u},${12 * u}l${-20 * u},${12 * u}Z" fill="#FFF1B8"/>` : '';
  return backdrop(W, H, y - 6, { pines: [0.7, 0.95] }) + track(0, W, y)
    + `<rect x="${wx}" y="${by}" width="${ww}" height="${hh}" rx="7" fill="#2F67BC"/><rect x="${wx}" y="${by}" width="${ww}" height="6" rx="3" fill="#fff"/><rect x="${wx + 12}" y="${by + 14}" width="${ww - 24}" height="${hh - 24}" rx="6" fill="#173163"/>${cargo}<rect x="${wx - 4}" y="${y - 16 * u}" width="${ww + 8}" height="${4 * u}" fill="var(--iron)"/>${wheel(wx + 14 * u, y - 6 * u, 6.5 * u)}${wheel(wx + ww - 14 * u, y - 6 * u, 6.5 * u)}`
    + loco(x + sw * 0.86, y, u, true, 0) + shed(x, y + 2, sw, 156 * u) + flakes(W, top, 210);
});

/** Finished datasets on the platform, with gray crates beside it while more are on their way. */
export const goodsStation = (n: number, coming: boolean) => scene(`goods-${n}-${coming}`, [166, 170, 170], (W, H, top) => {
  const y = H - 24;
  if (top) {
    const k = wide(W); const w = Math.min(W * 0.6, 330);
    return backdrop(W, H, y - 6, { moon: false, pines: k ? [0.72, 0.95] : [] }) + platform(0, W, y) + station(k ? 24 : 12, y, w, 126, n, 11)
      + (coming ? crates(24, 6, 12, k ? w + 60 : W * 0.7, y - 14, GRAY, GRAY_DARK) : '') + (k ? loco(W * 0.74, y, 1.25) : '') + track(0, W, y) + flakes(W, top);
  }
  const x = W * 0.5;
  return backdrop(W, H, y - 6, { moon: false, pines: [0.04, 0.12, 0.4, 0.95] }) + platform(0, W, y) + station(x, y, W * 0.34, 176, n, 19)
    + (coming ? crates(24, 6, 19, W * 0.875, y - 14, GRAY, GRAY_DARK) : '') + loco(W * 0.34, y, 1.5) + track(0, W, y) + flakes(W, top);
});

/** The trolley on its way. */
export const trolleyOut = scene('trolley-out', [142, 166, 166], (W, H, top) => {
  const y = H - 24;
  return backdrop(W, H, y - 6, { move: true, moon: false }) + flakes(W, top, 250) + `<g class="sliding">${track(-34, W + 40, y)}</g><g class="rolling">${trolley(wide(W) ? W * 0.52 : W * 0.3, y, wide(W) ? 2.5 : 1.9)}</g>`;
});

/** Pages on topic take the upper track, the rest go down. `live` sends pages through. */
export const points = (live: boolean) => scene(`points-${live}`, [236, 262, 282], (W, H, top) => {
  const u = unit(W); const w = wide(W); const y = H - (w ? 120 : 96); const x0 = W * (w ? 0.52 : 0.37); const x1 = W * (w ? 0.7 : 0.66);
  const up = y - (w ? 74 : 62); const dn = y + (w ? 84 : 68); const c = 'stroke="var(--rail)" stroke-width="4" fill="none"';
  const page = (way: 'goes-up' | 'goes-down', i: number) => `<g class="${way}" style="animation-delay:${-i * 1.1}s"><g transform="translate(${x0 - 8 * u} ${y - 28 * u})">${sheet(0, 0, 17 * u)}</g></g>`;
  return backdrop(W, H, y - 6, { moon: false, pines: top ? (w ? [0.36, 0.47] : [0.05, 0.2]) : [0.3, 0.47] })
    + `<path d="M${x0},${y}C${x0 + 60 * u},${y} ${x1 - 60 * u},${up + 2} ${x1},${up + 2}V${y + 6}H${x0}Z" fill="var(--snow-2)"/><path d="M${x1},${up + 2}H${W}V${y + 8}H${x1 - 2}Z" fill="var(--snow-2)"/>`
    + track(0, x0, y) + track(x1, W, up) + track(x1, W, dn)
    + `<path d="M${x0 - 2},${y + 2}C${x0 + 60 * u},${y + 2} ${x1 - 60 * u},${up + 2} ${x1},${up + 2}M${x0 - 2},${y + 2}C${x0 + 60 * u},${y + 2} ${x1 - 60 * u},${dn + 2} ${x1},${dn + 2}" ${c}/>`
    + (live ? `<g style="--across:${x1 - x0 + 24 * u}px;--up:${up - y - 6 * u}px;--down:${dn - y - 6 * u}px;--from:${-x0 * 0.6}px">${page('goes-up', 0) + page('goes-down', 1.4) + page('goes-up', 2.8) + page('goes-down', 4)}</g>` : '')
    + wagon(x1 + 26 * u, up, 84 * u, 0, u) + range(5).map(i => sheet(x1 + (32 + i * 14) * u, up - 46 * u, 16 * u)).join('')
    + wagon(x1 + 26 * u, dn, 84 * u, 0, u) + range(3).map(i => sheet(x1 + (36 + i * 20) * u, dn - 44 * u, 16 * u, '#9FB2CB')).join('')
    + `<g class="${live ? 'pumping' : ''}">${trolley(w ? W * (top ? 0.14 : 0.37) : 10, y, u * 1.05, live)}</g>`;
});

/** The trolley stuck at a snowdrift. */
export const trolleyStuck = scene('trolley-stuck', [196, 226, 262], (W, H, top) => {
  const u = unit(W) * 1.2; const y = H - 26; const x = wide(W) ? W * (top ? 0.4 : 0.52) : W - 176 * u;
  return backdrop(W, H, y - 6, { moon: false }) + track(0, W, y) + trolley(x, y, u, false) + signal(x + 108 * u, y, u * 0.85)
    + `<path d="M${x + 118 * u},${y + 20}Q${x + 150 * u},${y - 50 * u} ${x + 210 * u},${y - 30 * u}T${x + 330 * u},${y + 20}Z" fill="var(--snow-2)"/>` + flakes(W, top, 200);
});

export type Wire = 'idle' | 'open' | 'cut';
/** Telegraph wires between this page and the server. */
export const wires = (state: Wire) => scene(`wires-${state}`, [168, 212, 212], (W, H, top) => {
  const w = wide(W); const y = H - 22; const h = w ? 176 : 120; const L = top ? (w ? 90 : 62) : W * 0.5; const R = top ? W - (w ? 90 : 66) : W * 0.88; const n = w ? 4 : 3;
  const at = range(n).map(i => L + 34 + ((R - L - 68) * i) / (n - 1)); const wire = y - h + 6;
  const spans = range(n - 1).map(i => {
    const a = at[i] + 14; const b = at[i + 1] - 14; const d = `M${a},${wire}Q${(a + b) / 2},${wire + 22} ${b},${wire}`;
    if (state === 'cut' && i === n - 2) return `<path d="M${a},${wire}C${a + 26},${wire + 30} ${a + 24},${y - 60} ${a + 30},${y - 34}M${b},${wire}C${b - 22},${wire + 26} ${b - 20},${y - 70} ${b - 26},${y - 40}" stroke="var(--iron)" stroke-width="3" fill="none"/>${[[a + 30, y - 34], [b - 26, y - 40]].map(([p, q]) => `<path d="M${p - 8},${q + 10}l5,-6M${p},${q + 13}v-7M${p + 9},${q + 9}l-6,-5" stroke="#FF5247" stroke-width="3" stroke-linecap="round" class="glow"/>`).join('')}`;
    const open = state === 'open';
    return `<path d="${d}" stroke="${open ? '#27D98A' : 'var(--iron)'}" stroke-width="${open ? 4 : 3}" fill="none"/>${open ? `<circle class="spark" r="6" fill="#fff"><animateMotion dur="1.4s" begin="${i * 0.5}s" repeatCount="indefinite" path="${d}"/></circle>` : ''}`;
  }).join('');
  const hut = (x: number, s: number, here: boolean) => {
    const lit = state === 'open' || (here && state !== 'cut');
    return `<rect x="${x - 30 * s}" y="${y - 58 * s}" width="${60 * s}" height="${58 * s}" fill="#24437F"/><rect x="${x - 21 * s}" y="${y - 46 * s}" width="${42 * s}" height="${20 * s}" rx="3" fill="${lit ? '#FFF1B8' : '#31415F'}"/><path d="M${x - 38 * s},${y - 56 * s}L${x},${y - 84 * s}L${x + 38 * s},${y - 56 * s}Z" fill="#fff"/>`;
  };
  return backdrop(W, H, y - 4, { moon: false, pines: [0.5] }) + at.map(x => pole(x, y, h)).join('') + spans + hut(L - (w ? 30 : 16), w ? 1.7 : 1.15, true) + hut(R + (w ? 30 : 16), w ? 1.7 : 1.15, false) + flakes(W, top, 200);
});

/** The track ends at a buffer: nothing at this address. */
export const endOfLine = scene('end-of-line', [128, 132, 150], (W, H, top) => {
  const u = unit(W) * 1.5; const y = H - 26; const x = W * 0.56;
  return backdrop(W, H, y - 6, { pines: [0.72, 0.82, 0.92, 1, 0.08] }) + track(0, x + 40 * u, y) + buffer(x, y + 2, u)
    + `<circle class="glow" cx="${x + 3 * u}" cy="${y - 50 * u}" r="${18 * u}" fill="#FF5247" opacity=".25"/><circle cx="${x + 3 * u}" cy="${y - 48 * u}" r="${6 * u}" fill="#FF5247"/>` + flakes(W, top, 200);
});

/** What a stage of a run looks like on the map: `x0` to `x1` holds five equal columns, one per stage. */
export function laneArt(W: number, H: number, x0: number, x1: number, stage: number, opts: { held?: boolean; loads?: readonly number[] } = {}): string {
  const y = H - 12; const cw = (x1 - x0) / 5; const small = cw < 130; const u = cw < 100 ? 0.52 : 0.66; const step = 65 * u;
  const line = track(0, W, y);
  if (stage < 0) return line;
  const end = x0 + cw * (stage + 1) - (opts.held && !small ? 22 : 12); const lx = end - 88 * u;
  if (stage === 0) return line + loco(small ? x0 + 4 : lx - 26, y, u);
  if (stage === 3) {
    const sw = Math.min(118, cw * 1.12); const x = x0 + cw * 3.5 - sw / 2; const w = step - 5;
    return line + wagon(x - step + 3, y, w, 9, u, GRAY, GRAY_DARK) + wagon(x - 2 * step + 3, y, w, 9, u, GRAY, GRAY_DARK) + wagon(x + sw - 6, y, w, 6, u) + shed(x, y + 2, sw, sw * 0.66, { smoke: true });
  }
  // As many wagons as fit behind the engine, clear of the name when that stands beside the track.
  const fit = Math.max(1, Math.floor((lx - (x0 ? x0 - 20 : 0)) / step));
  const cars = (opts.loads ?? [0, 0, 0, 0]).slice(0, fit).map((n, i) => wagon(lx - (i + 1) * step, y, step - 5, Math.min(9, n), u)).join('');
  return line + loco(lx, y, u) + cars + (opts.held ? signal(end + (small ? 10 : 14), y, small ? 0.42 : 0.56) : '');
}

/** The line in a dataset's own report, with a siding for each check. */
export function sidingsArt(W: number, lost: readonly number[]): string {
  return track(0, W, 14) + lost.map((n, i) => {
    const x = (W * i) / lost.length + 58; const y = 14; const sy = 78;
    return `<path d="M${x - 56},${y + 1.5}C${x - 14},${y + 2} ${x - 44},${sy} ${x},${sy + 1.5}" stroke="var(--rail)" stroke-width="3.5" fill="none"/>${track(x - 2, x + 62, sy)}${crates(n, 6, 8, x + 2, sy, GRAY, GRAY_DARK)}`;
  }).join('');
}

/** The night and the two tracks of the approval yard. The wagons themselves are drawn by React. */
export function yardArt(W: number, H: number, top: number, y: number, siding: number, joins: number, signalAt: number, light: Light, u: number): string {
  return backdrop(W, H, y - 8, top ? { pines: [0.03, 0.97] } : {}) + flakes(W, top) + track(0, W, y) + track(0, joins, siding)
    + `<path d="M${joins - 2},${siding + 1.5}C${joins + 60},${siding} ${joins + 40},${y + 1.5} ${joins + 110},${y + 1.5}" stroke="var(--rail)" stroke-width="3.5" fill="none"/>`
    + signal(signalAt, y, u, light);
}
export const rollingBackdrop = (W: number, H: number, top: number, y: number) => backdrop(W, H, y - 8, { move: true, ...(top ? { pines: [0.12, 0.95] } : {}) }) + flakes(W, top) + `<g class="sliding">${track(-34, W + 40, y)}</g>`;
