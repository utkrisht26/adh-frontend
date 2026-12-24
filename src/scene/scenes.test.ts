import { describe, expect, it } from 'vitest';
import { arrived, blockedLine, building, depot, emptyPlatform, emptyWagons, endOfLine, goodsStation, laneArt, night, parked, points, quietLine, ready, report, searching, snowedIn, trolleyOut, trolleyStuck, wires } from './scenes';

const SCENES = [arrived(81), blockedLine, building, depot('text'), depot('brand_new'), emptyPlatform, emptyWagons, endOfLine, goodsStation(81, true), night, parked, points(true), quietLine, ready, report(81, [16, 10, 8, 8, 1]), searching, snowedIn, trolleyOut, trolleyStuck, wires('cut')];
/** Numbers a drawing can't have: they come from a size that was missing or too small. */
const BROKEN = /NaN|Infinity|undefined|(width|height|r)="-/;

describe('scenes', () => {
  it.each([320, 390, 599, 700, 820, 1024, 1199])('fit under the words in a window %i px wide', W => {
    for (const s of SCENES) {
      const room = s.room[W < 700 ? 0 : W < 900 ? 1 : 2];
      expect(s.draw(W, 200 + room, 200), s.key).not.toMatch(BROKEN);
    }
  });
  it.each([1200, 1440, 1920, 2560])('stand beside the words in a window %i px wide', W => {
    for (const s of SCENES) expect(s.draw(W, 420, 0), s.key).not.toMatch(BROKEN);
  });
  it('draws only the wagons that fit behind the engine', () => {
    const wagons = (W: number, x0: number, x1: number) => (laneArt(W, 96, x0, x1, 1, { held: true, loads: Array(12).fill(3) }).match(/#2B4C8C/g) ?? []).length;
    expect(wagons(1360, 270, 1190)).toBeLessThan(12);
    expect(wagons(358, 0, 358)).toBeGreaterThan(0);
    expect(wagons(358, 0, 358)).toBeLessThan(wagons(1360, 270, 1190));
  });
});
