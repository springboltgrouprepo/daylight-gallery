// A member's account and museum, kept in this browser only. This stands in for a server while the
// sign-up is a demonstration: there is no password, and nothing here is sent anywhere.
const NAME = 'daylight-demo', mem = new Map(); let base = null, kept = true;
const open = () => new Promise((yes, no) => { const q = indexedDB.open(NAME, 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => yes(q.result); q.onerror = () => no(q.error); q.onblocked = () => no(new Error('blocked')); });
const run = (mode, f) => new Promise((yes, no) => { const t = base.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => yes(q?.result); t.onerror = t.onabort = () => no(t.error || new Error('This browser is out of space for this site.')); });
const get = k => base ? run('readonly', s => s.get(k)) : mem.get(k);
const put = (k, v) => base ? run('readwrite', s => s.put(v, k)) : void mem.set(k, v);
const del = k => base ? run('readwrite', s => s.delete(k)) : void mem.delete(k);
const keys = async () => base ? run('readonly', s => s.getAllKeys()) : [...mem.keys()];

const urls = {}, sizes = {};
export const src = r => typeof r === 'string' && r.startsWith('local:') ? urls[r] || '' : r;
export const isKept = () => kept;
export const used = () => Object.values(sizes).reduce((a, b) => a + b, 0);

export async function load() {
  try { base = await Promise.race([open(), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 3000))]); } catch { base = null; kept = false; }
  const account = await get('account'), museum = await get('museum'), live = await get('live');
  for (const k of await keys()) if (String(k).startsWith('local:')) { const b = await get(k); urls[k] = URL.createObjectURL(b); sizes[k] = b.size; }
  return { account: account || null, museum: museum || null, live: live || null };
}
export const saveAccount = a => put('account', a);
export const saveMuseum = m => put('museum', JSON.parse(JSON.stringify(m)));
export const saveLive = m => put('live', JSON.parse(JSON.stringify(m)));
export async function addFile(file) {
  const id = 'local:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), b = new Blob([await file.arrayBuffer()], { type: file.type });
  await put(id, b); urls[id] = URL.createObjectURL(b); sizes[id] = b.size; return id;
}
// Uploads nothing points to any more are cleared.
export async function tidy(...museums) {
  const t = JSON.stringify(museums); for (const k of Object.keys(urls)) if (!t.includes(`"${k}"`)) { await del(k); URL.revokeObjectURL(urls[k]); delete urls[k]; delete sizes[k]; }
}
export async function wipe() { for (const k of await keys()) await del(k); for (const k in urls) { URL.revokeObjectURL(urls[k]); delete urls[k]; delete sizes[k]; } }
