// The building plan. Five rooms are always there; every room added in the dashboard is a copy of one
// extra gallery, placed behind the store (odd ones) or behind the film room (even ones).
export const STYLES = {
  modern: { name: 'White gallery', note: 'White walls, oak floors, deep skylights' },
  grand: { name: 'Grand palace', note: 'Marble, herringbone parquet, gilt frames' },
  foundry: { name: 'Brick foundry', note: 'Red brick, black steel, polished concrete' },
  retro: { name: 'Sixties modern', note: 'Terrazzo, walnut, carpet in warm colors' },
};
export const SPOTS = 8;                                // hanging places in an added room
const shift = (p, x, y) => [p[0] + x, p[1] + y, p[2]];
// A member's own museum: the entrance hall, with their rooms opening off the back wall in two wings,
// first left, then right, then deeper. The left wing is the same gallery, mirrored.
function ownPlan(S, added) {
  const E = S.rooms.ex, D = S.xdoors[0], deepStep = S.xdoors[2].at - D.at, dy = 18.2 - D.at;
  const out = { ...S, rooms: { at: { ...S.rooms.at, base: 'at', x: 0, y: 0 } }, doors: [], obst: S.obst.filter(o => o[0] > -8 && o[2] < 8 && o[3] < 18), sculpt: [], slots: S.slots.filter(s => s.room === 'at'), signs: [], closed: [], copies: [], shut: [] };
  const wings = [{ m: -1, c: -5.2, to: 'ag' }, { m: 1, c: 5.2, to: 'bh' }], end = [null, null];
  added.forEach((a, i) => {
    const w = wings[i % 2], deep = i >> 1, m = w.m, x = w.c - m * D.c, y = dy + deep * deepStep, id = a.id, from = end[i % 2]?.id || 'at';
    const pt = p => [m * p[0] + x, p[1] + y, p[2]], dir = v => [m * v[0], v[1], v[2]], tan = v => m < 0 ? [v[0], -v[1], -v[2]] : v, lm = M => M && (m < 0 ? M.map(k => [-k[0], k[1], k[2]]) : M);
    const xs = [m * E.x0 + x, m * E.x1 + x].sort((p, q) => p - q);
    out.rooms[id] = { x0: xs[0], x1: xs[1], y0: E.y0 + y, y1: E.y1 + y, h: E.h, base: 'ex', x, y, m };
    out.doors.push({ ...D, a: id, b: from, at: D.at + y, c: w.c });
    S.slots.filter(s => s.room === 'ex').forEach((s, n) => out.slots.push({ ...s, id: `${id}-${n + 1}`, room: id, pos: pt(s.pos), n: dir(s.n), t: tan(s.t), lm: lm(s.lm) }));
    const back = S.signs.find(s => s.room === 'ex' && s.to === 'ag'); out.signs.push({ ...back, room: id, to: from, pos: pt(back.pos) });
    if (!deep) out.signs.push({ ...S.signs.find(s => s.room === 'at' && s.to === w.to), to: id });
    else { const o = S.signs.find(s => s.room === 'ag' && s.to === 'ex'); out.signs.push({ ...o, room: from, to: id, pos: [w.c, D.at + y - (D.at - o.pos[1]), back.pos[2]] }); }
    end[i % 2] = { id, x, y }; out.copies.push({ id, x, y, m });
  });
  out.closed = end.filter(Boolean).map(e => ({ room: e.id, x: e.x, y: e.y }));
  out.shut = [{ pos: [-8.1, 11], turn: Math.PI / 2, w: 4, h: 3.6 }, { pos: [8.1, 11], turn: -Math.PI / 2, w: 4, h: 3.6 }, ...wings.filter((_, i) => !end[i]).map(w => ({ pos: [w.c, 18.1], turn: 0, w: 2.8, h: 3.4 }))];
  return out;
}
export function expand(S, added, own) {
  if (own) return ownPlan(S, added);
  const E = S.rooms.ex, xd = S.xdoors, out = { ...S, rooms: {}, doors: [...S.doors], obst: [...S.obst], slots: [], signs: [], closed: [], copies: [], shut: [] };
  for (const r in S.rooms) if (r !== 'ex') out.rooms[r] = { ...S.rooms[r], base: r, x: 0, y: 0 };
  out.slots = S.slots.filter(s => s.room !== 'ex'); out.signs = S.signs.filter(s => s.room !== 'ex' && s.to !== 'ex');
  const end = [{ room: 'ag', d: xd[0] }, { room: 'bh', d: xd[1] }];
  added.forEach((a, i) => {
    const wing = i % 2, deep = i >> 1, x = wing ? xd[1].c - xd[0].c : 0, y = deep * (xd[2].at - xd[0].at), id = a.id, from = end[wing].room;
    out.rooms[id] = { x0: E.x0 + x, x1: E.x1 + x, y0: E.y0 + y, y1: E.y1 + y, h: E.h, base: 'ex', x, y };
    const door = { ...xd[0], a: id, b: from, at: xd[0].at + y, c: xd[0].c + x }; out.doors.push(door);
    S.slots.filter(s => s.room === 'ex').forEach((s, n) => out.slots.push({ ...s, id: `${id}-${n + 1}`, room: id, pos: shift(s.pos, x, y) }));
    const back = S.signs.find(s => s.room === 'ex' && s.to === 'ag'); out.signs.push({ ...back, room: id, to: from, pos: shift(back.pos, x, y) });
    const out1 = S.signs.find(s => s.room === (wing ? 'bh' : 'ag') && s.to === 'ex');
    if (!deep) out.signs.push({ ...out1, to: id });
    else out.signs.push({ ...out1, room: from, to: id, pos: [door.c, door.at - (xd[0].at - out1.pos[1]), back.pos[2]] });
    end[wing] = { room: id, d: xd[2], x, y }; out.copies.push({ id, x, y });
  });
  out.closed = end.map(e => ({ room: e.room, x: e.x || 0, y: e.y || 0 }));
  return out;
}
