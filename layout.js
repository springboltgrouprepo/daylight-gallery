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
export function expand(S, added) {
  const E = S.rooms.ex, xd = S.xdoors, out = { ...S, rooms: {}, doors: [...S.doors], obst: [...S.obst], slots: [], signs: [], closed: [], copies: [] };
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
