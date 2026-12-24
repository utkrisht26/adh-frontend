import { memo, useMemo } from 'react';
import { cratesFor, wagonCrate, type Wagon } from './crates';
import { loco, longWagon, wagon as plainWagon, wheel, type Light } from './kit';
import { CARGO_GLYPH, laneArt, rollingBackdrop, sidingsArt, yardArt, type Scene } from './scenes';
import { useSize } from './useSize';

/** Drawn parts hold numbers and fixed colours only (see kit.ts), so they are safe to insert as markup. */
const Drawn = memo(function Drawn({ svg, className }: { svg: string; className?: string }) {
  return <g className={className} dangerouslySetInnerHTML={{ __html: svg }} />;
});

/** Where the words above a drawing end, or 0 when they stand beside it. The stylesheet leaves `--room` for the drawing. */
function wordsEnd(box: Element | null, H: number) {
  const room = box ? parseFloat(getComputedStyle(box).getPropertyValue('--room')) : 0;
  return room ? Math.round(H - room) : 0;
}

/** Fills its box with a scene, redrawn whenever the box changes size. */
export function Art({ scene }: { scene: Scene }) {
  const [box, { W, H }] = useSize<HTMLDivElement>();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the scene
  const svg = useMemo(() => (W && H ? scene.draw(W, H, wordsEnd(box.current, H)) : ''), [scene.key, W, H]);
  return <div className="hero__art" ref={box} aria-hidden="true">{svg && <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}><Drawn svg={svg} /></svg>}</div>;
}


/** Where the engine, the signal and each wagon stand, for `n` wagons in a window `W` wide. Wagons carry names only while there is room to read them. */
function layout(W: number, n: number) {
  const inner = Math.min(W - (W < 640 ? 32 : W < 900 ? 48 : W < 1200 ? 64 : 80), 1360);
  const left = (W - inner) / 2; const right = left + inner; const seats = Math.max(n, 6);
  const room = (inner - 54 - 92 * 1.4) / seats;
  const long = n < 5 ? Math.min(214, room + 30) : Math.min(172, room - 9);
  if (long >= 104) return { named: true, u: 1.4, width: long, step: long + 9, left, engineAt: right - 54 - 92 * 1.4, signalAt: right - 22, signalSize: 1.15, drop: 104 };
  const u = W < 640 ? 1 : 1.25; const gap = 30 * u; const engine = 90 * u;
  const width = Math.max(26, Math.min(74 * u, (inner - gap - engine) / seats - 5 * u));
  return { named: false, u, width, step: width + 5 * u, left, engineAt: right - gap - engine + 4, signalAt: right - 10 * u, signalSize: 0.92 * u, drop: 84 };
}

function Car({ wagon, x, y, dy = 0, q, size, off, lit, onHover }: { wagon: Wagon; x: number; y: number; dy?: number; q: ReturnType<typeof layout>; size: number; off?: boolean; lit?: boolean; onHover?: (id: string | null) => void }) {
  const max = Math.floor((q.width - 12) / 7);
  const name = wagon.name.length > max ? `${wagon.name.slice(0, max - 1).trim()}…` : wagon.name;
  const load = cratesFor(wagon.records, size);
  return <g className={`wagon${off ? ' wagon--off' : ''}${lit ? ' wagon--lit' : ''}`} style={{ transform: `translate(${x}px, ${dy}px)` }} onMouseEnter={onHover && (() => onHover(wagon.id))} onMouseLeave={onHover && (() => onHover(null))}>
    <Drawn svg={q.named ? longWagon(y, q.width, load) : plainWagon(0, y, q.width, load, q.u)} />
    {q.named && <text x={q.width / 2} y={y - 25} textAnchor="middle" className="wagon__name">{name}</text>}
  </g>;
}

/** The yard on the approval page. Wagons that are left out roll down to the siding; on approval the train drives off. */
export function Yard({ wagons, taken, hover, onHover, light, leaving }: { wagons: Wagon[]; taken: Set<string>; hover: string | null; onHover: (id: string | null) => void; light: Light; leaving: boolean }) {
  const [box, { W, H }] = useSize<HTMLDivElement>();
  const q = layout(W, wagons.length);
  const drop = q.drop; const y = H - drop - 34; const joins = q.engineAt - q.step * 0.45;
  const size = wagonCrate(wagons);
  const top = wordsEnd(box.current, H);
  let on = 0; let off = 0;
  const cars = [...wagons].reverse().map(wagon => {
    const stays = taken.has(wagon.id);
    const x = stays ? q.engineAt - ++on * q.step : q.engineAt - q.step * 0.62 - ++off * q.step;
    return <Car key={wagon.id} wagon={wagon} x={x} y={y} dy={stays ? 0 : drop} q={q} size={size} off={!stays} lit={hover === wagon.id} onHover={onHover} />;
  });
  const svg = useMemo(() => (W && H ? yardArt(W, H, top, y, y + drop, joins, q.signalAt, light, q.signalSize) : ''), [W, H, top, y, drop, joins, q.signalAt, light, q.signalSize]);
  return <div className="hero__art" ref={box} aria-hidden="true">{svg && <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className={leaving ? 'leaving' : undefined}>
    <Drawn svg={svg} />
    <text x={q.left} y={y + drop + 27} className="siding-note">Siding: the sources you leave out wait here</text>
    <g className="train"><Drawn svg={loco(q.engineAt, y, q.u)} />{cars}</g>
  </svg>}</div>;
}

/** A train under way with its sources on board. */
export function Rolling({ wagons }: { wagons: Wagon[] }) {
  const [box, { W, H }] = useSize<HTMLDivElement>();
  const y = H - 26; const q = layout(W, wagons.length);
  const size = wagonCrate(wagons);
  const back = useMemo(() => (W && H ? rollingBackdrop(W, H, wordsEnd(box.current, H), y) : ''), [W, H, y, box]);
  return <div className="hero__art" ref={box} aria-hidden="true">{back && <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <Drawn svg={back} />
    <g className="rolling"><Drawn svg={loco(q.engineAt, y, q.u)} />{[...wagons].reverse().map((wagon, i) => <Car key={wagon.id} wagon={wagon} x={q.engineAt - (i + 1) * q.step} y={y} q={q} size={size} />)}</g>
  </svg>}</div>;
}

/** One run's own track on the map, with its train at the stage it has reached. -1 draws the bare track. */
export function LaneTrack({ stage, held, loads }: { stage: number; held?: boolean; loads?: number[] }) {
  const [box, { W, H }] = useSize<HTMLDivElement>();
  const loadKey = loads?.join();
  const svg = useMemo(() => {
    if (!W || !H || !box.current) return '';
    const css = getComputedStyle(box.current);
    const x0 = parseFloat(css.getPropertyValue('--lane-from')) || 0;
    const x1 = W - (parseFloat(css.getPropertyValue('--lane-to')) || 0);
    return laneArt(W, H, x0, x1, stage, { held, loads: loadKey ? loadKey.split(',').map(Number) : undefined });
  }, [W, H, stage, held, loadKey, box]);
  return <div className="lane__track" ref={box} aria-hidden="true">{svg && <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}><Drawn svg={svg} /></svg>}</div>;
}

export function Sidings({ lost }: { lost: number[] }) {
  const [box, { W }] = useSize<HTMLDivElement>();
  const key = lost.join();
  const svg = useMemo(() => (W ? sidingsArt(W, key.split(',').map(Number)) : ''), [W, key]);
  return <div className="sidings__track" ref={box} aria-hidden="true">{svg && <svg width={W} height={96} viewBox={`0 0 ${W} 96`}><Drawn svg={svg} /></svg>}</div>;
}

/** A wagon carrying a sample of what a kind of dataset holds. An unknown kind shows its first letters. */
export function KindWagon({ kind, on }: { kind: string; on: boolean }) {
  const glyph = CARGO_GLYPH[kind];
  return <svg viewBox="0 0 200 84" aria-hidden="true">
    <rect x="6" y="6" width="188" height="60" rx="8" fill={on ? '#D99A00' : '#2B4C8C'} /><rect x="6" y="6" width="188" height="7" rx="3.5" fill="#fff" /><rect x="18" y="19" width="164" height="40" rx="6" fill="#173163" />
    {kind === 'image' ? <><circle cx="84" cy="32" r="5" fill="#FFF1B8" /><path d="M66,53l19,-16 11,9 10,-13 26,20Z" fill="#8DBFEA" /></>
      : kind === 'video' ? <path d="M91,24l24,15 -24,15Z" fill="#FFF1B8" />
      : <text x="100" y="48" textAnchor="middle" fontSize="26" fontWeight="800" fill="#fff">{glyph ?? kind.slice(0, 2)}</text>}
    <rect y="64" width="200" height="5" fill="#16233F" /><Drawn svg={[26, 48, 152, 174].map(x => wheel(x, 74, 8)).join('')} />
  </svg>;
}
