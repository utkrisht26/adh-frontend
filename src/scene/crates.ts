const STEPS = [1, 2, 5];

/** How many records one crate stands for, so that `most` records need at most `cap` crates. Always said on the page. */
export function crateSize(most: number, cap = 100): number {
  for (let ten = 1; ; ten *= 10) for (const step of STEPS) if (most / (step * ten) <= cap) return step * ten;
}

/** Crates for `records`. Anything above zero gets at least one. */
export const cratesFor = (records: number, size: number) => Math.ceil(Math.max(0, records) / size);

export interface Wagon { id: string; name: string; records: number }
/** One scale for a whole train. */
export const wagonCrate = (wagons: Wagon[]) => crateSize(Math.max(0, ...wagons.map(w => w.records)), 20);
