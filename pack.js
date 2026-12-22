// Packs the published museum into one zip: this site's own files, the owner's uploads, and published.json.
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n; });
const crc = a => { let c = -1; for (let i = 0; i < a.length; i++) c = T[(c ^ a[i]) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; };
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'application/pdf': 'pdf' };
export function zip(files) {
  const enc = new TextEncoder(), out = [], dir = []; let at = 0, dl = 0;
  for (const [name, a] of files) {
    const n = enc.encode(name), c = crc(a), h = new DataView(new ArrayBuffer(30)); [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x800, 2], [8, 0, 2], [10, 0, 2], [12, 0x5a21, 2], [14, c, 4], [18, a.length, 4], [22, a.length, 4], [26, n.length, 2], [28, 0, 2]].forEach(([o, v, s]) => s === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
    const d = new DataView(new ArrayBuffer(46)); [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x800, 2], [14, 0x5a21, 2], [16, c, 4], [20, a.length, 4], [24, a.length, 4], [28, n.length, 2], [42, at, 4]].forEach(([o, v, s]) => s === 4 ? d.setUint32(o, v, true) : d.setUint16(o, v, true));
    out.push(h, n, a); dir.push(d, n); at += 30 + n.length + a.length; dl += 46 + n.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dl, true); e.setUint32(16, at, true);
  return new Blob([...out, ...dir, e], { type: 'application/zip' });
}
export async function packSite(v, style, onProgress, src = u => u) {
  const { all } = await fetch('a/files.json').then(r => r.json()), { mats } = await fetch(`a/${style}/scene.json`).then(r => r.json()), used = new Set(Object.values(mats).flatMap(m => [m.t, m.rt, m.nt])), wood = /^a\/(oak|stone|ven|herr|check|brickw?|conc|terr|carp|wal|lime)(_[nr])?\.jpg$/;
  const list = all.filter(f => { if (wood.test(f)) return used.has(f.slice(2)) || /brickw?\.jpg/.test(f) && style === 'foundry'; const m = /^a\/(modern|grand|foundry|retro)\//.exec(f); return !m || m[1] === style; });
  const data = JSON.parse(JSON.stringify(v)), up = new Set(JSON.stringify(v).match(/\/_blob\/[\w-]+|local:[\w-]+/g) || []), files = [], total = list.length + up.size; let done = 0;
  const grab = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`Could not read ${u}`); return r; };
  const each = async (l, f) => { const q = [...l]; await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) { await f(q.shift()); onProgress(++done / total); } })); };
  list.splice(0, list.length, ...list.filter(f => f !== 'site.json'));
  await each(list, async f => { files.push([f, new Uint8Array(await (await grab(f)).arrayBuffer())]); });
  const moved = {}; await each(up, async u => { const b = await (await grab(src(u))).blob(), n = `media/${u.replace(/^(\/_blob\/|local:)/, '')}.${EXT[b.type.split(';')[0]] || 'bin'}`; moved[u] = n; files.push([n, new Uint8Array(await b.arrayBuffer())]); });
  let j = JSON.stringify(data); for (const u in moved) j = j.split(`"${u}"`).join(`"${moved[u]}"`);
  files.push(['published.json', new TextEncoder().encode(j)], ['site.json', new TextEncoder().encode('{"published":true}')]); files.sort((a, b) => a[0] < b[0] ? -1 : 1); return zip(files);
}
