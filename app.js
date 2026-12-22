// The website around the walkthrough: entry page, collection, bag, and the owner's editor.
import * as D from './content.js';
import { STYLES, SPOTS, expand } from './layout.js';

const $ = i => document.getElementById(i);
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k in e) e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter(x => x != null && x !== false)); return e;
}
function closeButton(fn) { const b = el('button', { className: 'x', type: 'button', ariaLabel: 'Close', onclick: fn }); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg>'; return b; }
const usd = n => '$' + Number(n).toLocaleString('en-US');
const link = u => /^https:\/\//.test(u || '') ? u : '';
const HLS = /\.m3u8(\?|$)/;

// ------------------------------------------------------------------ content = defaults + saved edits
// The owner sees the working draft. Everyone else sees the last published version.
let over = { pieces: {}, rooms: {}, site: {} }, live = null;
const getPiece = id => { if (!D.pieces[id] && !over.pieces[id]) return null; const p = { id, ...D.pieces[id], ...over.pieces[id] }; if (/^a\/p_/.test(p.image)) p.image = `a/${style()}/${p.image.slice(2)}`; return p; };
const added = () => Object.entries(over.rooms).filter(([, r]) => r.added).sort((a, b) => a[1].n - b[1].n).map(([id, r]) => ({ id, ...r }));
const roomIds = () => [...Object.keys(D.rooms), ...added().map(r => r.id)];
const getRoom = id => ({ id, name: 'New room', blurb: '', ...D.rooms[id], ...over.rooms[id] });
const getSite = () => ({ ...D.site, ...over.site });
const style = () => STYLES[getSite().style] ? getSite().style : 'modern';
const spotsOf = id => D.rooms[id] ? base.slots.filter(s => s.room === id).map(s => s.id) : Array.from({ length: SPOTS }, (_, i) => `${id}-${i + 1}`);
const order = () => [...D.order, ...added().flatMap(r => spotsOf(r.id))].filter(i => { const p = getPiece(i); return p && !p.hidden && (p.image || p.video); });
let W = null, db = null, assets = null, downloads = null, base = null, scene = null, view = 'home', sel = null, editing = false;

function media(p, play) {
  if (p.video && (play || !p.image)) {
    const hls = HLS.test(p.video), v = el('video', { muted: true, loop: true, playsInline: true, autoplay: !!play, controls: !!play, preload: play ? 'auto' : 'metadata' });
    if (p.image) v.poster = p.image;
    if (!hls) v.src = p.video; else if (play) stream(v, p.video);
    return v;
  }
  const i = el('img', { src: p.image || '', alt: p.title || '', loading: 'lazy', decoding: 'async' }); if (p.video) i.onerror = () => i.replaceWith(el('div', { className: 'noprev' }, 'Preview appears on your website')); return i;
}
async function stream(v, url) {
  const Hls = await import('hls.js').then(m => m.default, () => null);
  if (Hls?.isSupported()) { const h = new Hls(); h.loadSource(url); h.attachMedia(v); } else v.src = url;
}

// ------------------------------------------------------------------ floor plan
function plan(onPick, size = 1.6) {
  const mk = (t, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const s = mk('svg', { viewBox: `-22.8 ${(-Math.max(...Object.values(scene.rooms).map(R => R.y1)) - .4).toFixed(1)} 45.6 ${(Math.max(...Object.values(scene.rooms).map(R => R.y1)) + 3).toFixed(1)}`, class: 'plan', role: 'group', 'aria-label': 'Floor plan' });
  for (const [id, R] of Object.entries(scene.rooms)) {
    let d = `M${R.x0} ${-R.y1}H${R.x1}V${-R.y0}H${R.x0}Z`;
    for (const o of scene.doors) if (o.a === id) d += o.ax === 'x' ? `M${o.at - .3} ${-o.c - o.w / 2}h.6v${o.w}h-.6Z` : `M${o.c - o.w / 2} ${-o.at - .3}h${o.w}v.6h${-o.w}Z`;
    const g = mk('g', { class: 'r', 'data-r': id, tabindex: 0, role: 'button' });
    g.append(mk('path', { d }), mk('text', { x: (R.x0 + R.x1) / 2, y: -(R.y0 + R.y1) / 2 + .5 }));
    g.onclick = () => onPick(id);
    if (R.base === 'ex') g.classList.add('extra');
    g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(id); } };
    s.append(g);
  }
  s.names = () => s.querySelectorAll('.r').forEach(g => { const n = getRoom(g.dataset.r).name; g.setAttribute('aria-label', n); const t = g.querySelector('text'), R = scene.rooms[g.dataset.r]; t.textContent = n; t.style.fontSize = Math.min(size, (R.x1 - R.x0) * .92 / (n.length * .56)).toFixed(2) + 'px'; });
  s.mark = r => s.querySelectorAll('.r').forEach(g => g.classList.toggle('on', g.dataset.r === r));
  s.names(); return s;
}
let bigPlan, mini, me;

// ------------------------------------------------------------------ entry page and collection
let filter = 'All';
const KIND = { All: () => true, Paintings: p => p.type === 'Painting', Sculpture: p => p.type === 'Sculpture', Photographs: p => p.type === 'Photograph', Films: p => !!p.video, Store: p => p.price > 0 };
function drawText() {
  const s = getSite(); document.querySelectorAll('[data-t]').forEach(e => { e.textContent = s[e.dataset.t]; });
  $('roomlist').replaceChildren(...roomIds().map(id => {
    const r = getRoom(id);
    return el('li', {}, el('a', { href: '#walk', onclick: () => { startRoom = id; } }, el('div', { className: 'pic' }, el('img', { src: `a/${style()}/room_${D.rooms[id] ? id : 'ex'}.jpg`, alt: '', loading: 'lazy' })), el('div', { className: 'cap' }, el('h3', {}, r.name), el('p', {}, r.blurb))));
  }));
  document.querySelectorAll('img[data-hero]').forEach(i => { const u = `a/${style()}/hero.jpg`; if (i.getAttribute('src') !== u) i.src = u; });
  bigPlan?.names(); mini?.names(); if (W) $('where').textContent = getRoom(W.room).name;
}
function drawGrid() {
  $('filters').replaceChildren(...Object.keys(KIND).map(k => el('button', { type: 'button', ariaPressed: String(k === filter), onclick: () => { filter = k; drawGrid(); } }, k)));
  $('grid').replaceChildren(...order().map(getPiece).filter(KIND[filter]).map(p => el('li', {},
    el('a', { href: '#work-' + p.id }, el('div', { className: 'media' }, media(p), p.video && el('span', { className: 'film' }, 'Film')), el('h3', {}, p.title || 'Untitled', p.price > 0 && el('span', {}, usd(p.price))), el('p', {}, p.medium || '')),
    editing && el('button', { className: 'pen', type: 'button', onclick: () => editPiece(p.id) }, 'Edit'))));
}
function info(p, inWalk) {
  const buy = link(p.buy), acts = el('div', { className: 'acts' });
  if (p.price > 0) {
    if (buy) acts.append(el('a', { className: 'btn', href: buy, target: '_blank', rel: 'noopener' }, 'Buy now'));
    acts.append(el('button', { className: 'btn' + (buy ? ' lite' : ''), type: 'button', onclick: e => { add(p.id); e.currentTarget.textContent = 'Added to bag'; } }, 'Add to bag'));
  }
  if (!inWalk) acts.append(el('a', { className: 'btn lite', href: '#walk', onclick: () => { startPiece = p.id; } }, 'See it in the museum'));
  if (editing) acts.append(el('button', { className: 'btn lite', type: 'button', onclick: () => editPiece(p.id) }, 'Edit'));
  const story = String(p.text || '').split(/\n\s*\n/).filter(Boolean).map(t => el('p', { className: 't' }, t));
  return el('div', { className: 'info' }, el('h2', {}, p.title || 'Untitled'), el('p', { className: 'meta' }, [p.medium, p.size].filter(Boolean).join(', ')), p.price > 0 && el('p', { className: 'price' }, usd(p.price)), el('div', { className: 'story' }, story), acts);
}
// A work opened: straight on, hung on a stretch of the museum's own wall, with its story on the right.
let detailId = null;
const roomOf = id => (scene?.slots.find(s => s.id === id) || scene?.sculpt.find(s => s.id === id))?.room;
function stage(p) {
  const photo = !p.video && SOLID.includes(p.id), rb = scene?.rooms[roomOf(p.id)]?.base || 'at', st = el('div', { className: `stage ${photo ? 'shot' : p.video ? 'screen' : 'hung'} w-${style()} r-${rb}` });
  const m = media(p, true); st.append(photo ? m : el('div', { className: 'piece' }, m));
  if (p.video) { m.removeAttribute('loop'); m.loop = true; m.muted = false; m.play?.().catch(() => { m.muted = true; m.play().catch(() => {}); }); m.addEventListener('error', () => st.append(el('p', { className: 'oops' }, 'This video can’t play here. If it’s a Bunny Stream link, it will play once the museum is on its own web address.')), { once: true }); }
  else {
    const move = e => { const b = st.getBoundingClientRect(); m.style.transformOrigin = `${((e.clientX - b.left) / b.width * 100).toFixed(1)}% ${((e.clientY - b.top) / b.height * 100).toFixed(1)}%`; };
    st.onclick = e => { move(e); st.classList.toggle('near'); }; st.onpointermove = e => { if (st.classList.contains('near')) move(e); };
  }
  return st;
}
function openDetail(id, inWalk) {
  const d = $('detail'), p = getPiece(id); if (!p) return; detailId = id; const list = order(), i = list.indexOf(id);
  const turn = n => { const q = list[(i + n + list.length) % list.length]; stopTour(); if (inWalk) { last = list.indexOf(q); sel = q; W?.stand(q); openDetail(q, true); } else location.hash = 'work-' + q; };
  const arrow = (n, l, path) => { const b = el('button', { type: 'button', ariaLabel: l, onclick: () => turn(n) }); b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${path}"/></svg>`; return b; };
  const shut = el('button', { className: 'closeBtn', type: 'button', onclick: () => d.close() }, 'Close'); shut.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg>');
  d.querySelectorAll('video').forEach(v => v.pause());
  d.replaceChildren(stage(p), el('div', { className: 'side2' }, el('div', { className: 'bar' }, el('div', { className: 'turn' }, arrow(-1, 'Previous piece', 'M15 5l-7 7 7 7'), arrow(1, 'Next piece', 'M9 5l7 7-7 7')), shut), info(p, inWalk)));
  if (!d.open) { d.showModal(); shut.focus({ preventScroll: true }); }
}
$('detail').addEventListener('close', () => { const was = view === 'walk'; detailId = null; $('detail').querySelectorAll('video').forEach(v => v.pause()); $('detail').replaceChildren(); if (location.hash.startsWith('#work-')) history.replaceState(null, '', '#collection'); if (was) leave(); });
for (const d of ['detail', 'bag']) $(d).addEventListener('click', e => { if (e.target === $(d)) $(d).close(); });

// ------------------------------------------------------------------ bag
let bag = {}; try { bag = JSON.parse(localStorage.getItem('bag') || '{}') || {}; } catch { /* private window */ }
const inBag = () => Object.keys(bag).filter(i => getPiece(i)?.price > 0);
function saveBag() { try { localStorage.setItem('bag', JSON.stringify(bag)); } catch { /* private window */ } const n = inBag().reduce((s, i) => s + bag[i], 0); $('bagN').textContent = n; $('bagN').classList.toggle('on', n > 0); }
function add(id, n = 1) { bag[id] = (bag[id] || 0) + n; if (bag[id] < 1) delete bag[id]; saveBag(); if ($('bag').open) drawBag(); }
function drawBag() {
  const ids = inBag(); let sum = 0, live = false;
  const rows = ids.map(i => {
    const p = getPiece(i), b = link(p.buy); sum += p.price * bag[i]; if (b) live = true;
    return el('div', { className: 'line' }, el('img', { src: p.image, alt: '' }), el('div', {}, el('b', {}, p.title), el('div', { className: 'qty' }, el('button', { type: 'button', ariaLabel: 'One fewer', onclick: () => add(i, -1) }, '−'), el('span', {}, String(bag[i])), el('button', { type: 'button', ariaLabel: 'One more', onclick: () => add(i, 1) }, '+')), b && el('p', {}, el('a', { href: b, target: '_blank', rel: 'noopener' }, 'Pay with Stripe'))), el('span', {}, usd(p.price * bag[i])));
  });
  const some = ids.length > 0;
  $('bag').replaceChildren(el('div', { className: 'side' }, closeButton(() => $('bag').close()), el('h2', {}, 'Your bag'),
    some ? el('div', {}, rows) : el('p', { className: 'note' }, 'Nothing here yet. Everything in the store room can be added.'),
    some && el('div', { className: 'sum' }, el('span', {}, 'Total'), el('span', {}, usd(sum))),
    some && el('button', { className: 'btn', type: 'button', disabled: true }, 'Check out'),
    some && el('p', { className: 'note' }, live ? 'Pieces with a payment link can be paid for one at a time. Paying for the whole bag at once isn’t set up yet.' : 'Checkout isn’t connected yet, so nothing can be charged. This is a demonstration store.')));
}
$('bagBtn').onclick = () => { drawBag(); $('bag').showModal(); };

// ------------------------------------------------------------------ brochure
async function saveFile(name, blob) {
  if (downloads) return downloads.save({ filename: name, data: blob });
  const u = URL.createObjectURL(blob), a = el('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4);
}
const slug = t => t.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'museum';
let making = false;
async function getBrochure() {
  if (making) return; making = true; const n = $('note'); n.hidden = false; n.textContent = 'Preparing the brochure…';
  try {
    const s = getSite();
    const file = s.brochure ? await fetch(s.brochure).then(r => { if (!r.ok) throw 0; return r.blob(); }) : await (await import('./brochure.js')).makeBrochure({ site: s, hero: `a/${style()}/hero.jpg`, rooms: roomIds().map(id => ({ ...getRoom(id), img: `a/${style()}/room_${D.rooms[id] ? id : 'ex'}.jpg`, works: order().filter(i => roomOf(i) === id).map(getPiece) })) });
    await saveFile(slug(s.name) + '-brochure.pdf', file); n.textContent = 'Your brochure is ready.';
  } catch (e) { console.error(e); n.textContent = 'The brochure wasn’t saved. Press it again to retry.'; }
  making = false; setTimeout(() => { n.hidden = true; }, 3500);
}

// ------------------------------------------------------------------ the owner's dashboard
function field(id, label, value, o = {}) {
  const i = el(o.area ? 'textarea' : o.options ? 'select' : 'input', { id }); if (o.options) i.append(...o.options.map(([v, t]) => el('option', { value: v }, t))); else if (!o.area) i.type = o.type || 'text';
  for (const [k, v] of Object.entries(o.attr || {})) i.setAttribute(k, v); if (o.type !== 'file') i.value = value ?? '';
  return el('label', {}, label, o.hint && el('small', {}, o.hint), i);
}
const val = i => $(i)?.value.trim() ?? '';
const say = (m, t, bad) => { m.className = 'msg' + (bad ? ' bad' : ''); m.textContent = t; };
async function save(path, data, msg) { say(msg, 'Saving…'); try { await db.doc(path).set(data); say(msg, 'Saved to your draft.'); return true; } catch (e) { say(msg, 'That didn’t save. ' + (e?.message || 'Try again.'), true); return false; } }
async function erase(path, msg) { try { await db.doc(path).delete(); return true; } catch (e) { say(msg, 'That didn’t work. ' + (e?.message || 'Try again.'), true); return false; } }
async function changed(id) { await build(); W?.refresh(id); if (view === 'studio') drawStudio(); if (detailId) openDetail(detailId, view === 'walk'); }
const SOLID = ['r1', 'k1', 'k2', 'k3', 'k4', 'o1', 'o2', 'o3', 'o4'];

// Accepts what Bunny Stream gives you: a stream address, or the link to its player.
const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
function readVideo(t, host) {
  t = t.trim(); const src = /src=["']([^"']+)/.exec(t); if (src) t = src[1]; if (!link(t)) return { error: 'The video link needs to start with https://' };
  const u = new URL(t), id = /([0-9a-f]{8}-[0-9a-f-]{27})/i.exec(u.pathname)?.[1];
  if (HLS.test(t)) return { video: t, image: id && u.pathname.startsWith('/' + id) ? `${u.origin}/${id}/thumbnail.jpg` : '' };
  if (/\.(mp4|webm|mov)$/i.test(u.pathname)) return { video: t, image: '' };
  if (/(^|\.)mediadelivery\.net$/.test(u.hostname) && id) return host ? { video: `https://${host}/${id}/playlist.m3u8`, image: `https://${host}/${id}/thumbnail.jpg` } : { needHost: true };
  return { error: 'Use a Bunny Stream link, or a link that ends in .m3u8 or .mp4' };
}
function editPiece(id) {
  const fresh = !getPiece(id), p = getPiece(id) || { title: '', image: '', video: '' }, msg = el('p', { className: 'msg', role: 'status' }), d = $('editor'), solid = SOLID.includes(id), site = getSite();
  const host = el('div', { hidden: !site.bunnyHost && true }, field('e-host', 'Your Bunny CDN hostname', site.bunnyHost, { hint: 'In Bunny: Stream, your library, API. It looks like vz-1234abcd-567.b-cdn.net. You only enter it once.', attr: { placeholder: 'vz-….b-cdn.net' } }));
  const look = el('div', { className: 'now' }); if (p.image || p.video) look.append(media(p));
  const f = el('form', { noValidate: true }, look,
    solid ? field('e-file', 'Replace the photo', '', { type: 'file', attr: { accept: 'image/*' }, hint: 'This changes the photo people see up close. The 3D object in the room stays as it is.' })
      : field('e-file', p.image || p.video ? 'Replace with a picture or short video' : 'Upload a picture or short video', '', { type: 'file', attr: { accept: 'image/*,video/mp4,video/webm' }, hint: 'Any shape works, the frame fits itself. Up to 32 MB.' }),
    !solid && field('e-stream', 'Or a video link', /^https:/.test(p.video || '') ? p.video : '', { hint: 'Paste the link from Bunny Stream. Streams play on your website, not in this preview.', attr: { placeholder: 'https://' } }), !solid && host,
    field('e-title', 'Title', p.title), field('e-text', 'Narrative', p.text, { area: true, hint: 'Shown to the right of the work. Leave an empty line between paragraphs.', attr: { rows: 7 } }),
    el('div', { className: 'two' }, field('e-medium', 'Medium', p.medium), field('e-size', 'Real size', p.size)),
    !solid && field('e-scale', 'Size on the wall', String(p.scale || 1), { options: [['1', 'Large'], ['0.8', 'Medium'], ['0.6', 'Small']] }),
    el('div', { className: 'two' }, field('e-price', 'Price in US dollars', p.price || '', { type: 'number', hint: 'Empty if not for sale.', attr: { min: 0 } }), field('e-buy', 'Stripe payment link', p.buy, { hint: 'Turns on Buy now.', attr: { placeholder: 'https://' } })),
    msg, el('div', { className: 'acts' }, el('button', { className: 'btn', type: 'submit' }, 'Save'),
      !solid && !fresh && !p.hidden && el('button', { className: 'btn lite', type: 'button', onclick: async () => { if (D.pieces[id]) { const o = { ...over.pieces[id], hidden: true }; if (!await save('pieces/' + id, o, msg)) return; over.pieces[id] = o; } else { if (!await erase('pieces/' + id, msg)) return; delete over.pieces[id]; } d.close(); if (detailId === id) $('detail').close(); changed(id); } }, 'Take it down'),
      D.pieces[id] && over.pieces[id] && el('button', { className: 'btn lite', type: 'button', onclick: async () => { if (await erase('pieces/' + id, msg)) { delete over.pieces[id]; await changed(id); editPiece(id); } } }, 'Restore the sample')));
  f.onsubmit = async e => {
    e.preventDefault();
    const o = { ...over.pieces[id], title: val('e-title') || D.pieces[id]?.title || 'Untitled', medium: val('e-medium'), size: val('e-size'), text: val('e-text'), price: Math.max(0, +val('e-price') || 0), buy: val('e-buy') }; delete o.hidden;
    if (!D.pieces[id]) o.type ||= 'Work'; if (!solid) o.scale = +val('e-scale') || 1;
    if (o.buy && !link(o.buy)) return say(msg, 'The payment link needs to start with https://', true);
    const file = $('e-file').files[0], s = val('e-stream');
    if (!file && s && s !== p.video) {
      const h = val('e-host').replace(/^https?:\/\//, '').replace(/\/.*$/, ''); if (h && !HOST.test(h)) return say(msg, 'That hostname doesn’t look right. It should look like vz-1234abcd-567.b-cdn.net', true);
      const r = readVideo(s, h); if (r.needHost) { host.hidden = false; $('e-host').focus(); return say(msg, 'Add your Bunny CDN hostname so the film can play on the wall too.', true); }
      if (r.error) return say(msg, r.error, true); o.video = r.video; o.image = r.image;
      if (h && h !== site.bunnyHost) { const t = { ...over.site, bunnyHost: h }; if (!await save('site/main', t, msg)) return; over.site = t; }
    }
    if (file) {
      if (file.size > 32 * 1048576) return say(msg, 'That file is over 32 MB. Use a smaller one, or put a long video on Bunny Stream and paste its link.', true);
      say(msg, 'Uploading…');
      try { const u = '/_blob/' + (await assets.upload(file)).id; if (file.type.startsWith('video/')) { o.video = u; o.image = ''; } else { o.image = u; o.video = ''; } } catch (err) { return say(msg, err?.message || 'The upload didn’t finish. Try again.', true); }
    }
    if (!D.pieces[id] && !o.image && !o.video) return say(msg, 'Choose a picture or a video first.', true);
    if (await save('pieces/' + id, o, msg)) { over.pieces[id] = o; await changed(id); if (view === 'studio') d.close(); else editPiece(id); }
  };
  d.replaceChildren(el('div', { className: 'side' }, closeButton(() => d.close()), el('h2', {}, fresh ? 'Add a work' : 'Edit piece'), f)); if (!d.open) d.showModal();
}

// ---- draft and published version
const sorted = v => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
const flat = o => JSON.stringify(sorted(o)), EMPTY = { pieces: {}, rooms: {}, site: {} };
function pending() { let n = 0; const a = over, b = live || EMPTY; for (const k of ['pieces', 'rooms']) for (const i of new Set([...Object.keys(a[k]), ...Object.keys(b[k])])) if (flat(a[k][i] ?? null) !== flat(b[k][i] ?? null)) n++; for (const i of new Set([...Object.keys(a.site), ...Object.keys(b.site)])) if (flat(a.site[i] ?? null) !== flat(b.site[i] ?? null)) n++; return n; }
let room = 'at', confirmRoom = null;
function drawStudio() {
  if (!base) return; const n = pending(), s = getSite(), y = scrollY; if (!roomIds().includes(room)) room = 'at';
  $('state').textContent = n ? `${n} ${n === 1 ? 'change' : 'changes'} not published yet` : live ? 'Everything is published' : 'Nothing changed yet';
  $('styles').replaceChildren(...Object.entries(STYLES).map(([k, v]) => el('button', { type: 'button', className: 'style', ariaPressed: String(k === style()), onclick: async () => { if (k === style()) return; const o = { ...over.site, style: k }; if (await save('site/main', o, $('styleMsg'))) { over.site = o; await changed(); say($('styleMsg'), `The museum is now ${v.name}. Your works are hung in the same places.`); } } }, el('img', { src: `a/${k}/hero.jpg`, alt: '' }), el('b', {}, v.name), el('span', {}, k === style() ? 'In use' : v.note))));
  $('tabs').replaceChildren(...roomIds().map(id => el('button', { type: 'button', ariaPressed: String(id === room), onclick: () => { room = id; confirmRoom = null; drawStudio(); } }, getRoom(id).name)), el('button', { type: 'button', className: 'plus', onclick: addRoom }, 'Add a room'));
  const R = getRoom(room), msg = el('p', { className: 'msg', role: 'status' });
  const f = el('form', {}, field('r-name', 'Room name', R.name, { hint: 'The sign over its door changes too.' }), field('r-blurb', 'Short description', R.blurb, { area: true }), msg, el('div', { className: 'acts' }, el('button', { className: 'btn', type: 'submit' }, 'Save room'), R.added && el('button', { className: 'btn lite', type: 'button', onclick: () => confirmRoom === room ? dropRoom(room, msg) : (confirmRoom = room, drawStudio()) }, confirmRoom === room ? 'Yes, remove it and its works' : 'Remove room')));
  f.onsubmit = async e => { e.preventDefault(); const o = { ...over.rooms[room], name: val('r-name') || D.rooms[room]?.name || 'New room', blurb: val('r-blurb') }; if (await save('rooms/' + room, o, msg)) { over.rooms[room] = o; changed(); } };
  $('roomForm').replaceChildren(f);
  const solids = base.sculpt.filter(k => k.room === room).map(k => k.id);
  $('spots').replaceChildren(...[...spotsOf(room), ...solids].map((id, i) => { const p = getPiece(id), up = p && !p.hidden; return el('li', {}, el('button', { type: 'button', className: 'card' + (up ? '' : ' empty'), onclick: () => editPiece(id) }, el('div', { className: 'thumb' }, up ? media(p) : el('i', {}, '+'), up && p.video && el('span', { className: 'film' }, 'Video')), el('b', {}, up ? p.title || 'Untitled' : 'Add a work'), el('span', {}, up ? (p.text ? 'Edit' : 'Edit, no narrative yet') : `Empty spot ${i + 1}`))); }));
  if (!document.activeElement?.closest('#siteForm')) {
    const m = el('p', { className: 'msg', role: 'status' }), g = el('form', {}, field('g-name', 'Museum name', s.name), field('g-tag', 'One-line description', s.tagline), field('g-pdf', 'Brochure', '', { type: 'file', attr: { accept: 'application/pdf' }, hint: s.brochure ? 'Your own PDF is in use. Choose another to replace it.' : 'Visitors get a PDF made from your rooms and works. Upload your own to use that instead.' }), m, el('div', { className: 'acts' }, el('button', { className: 'btn', type: 'submit' }, 'Save'), s.brochure && el('button', { className: 'btn lite', type: 'button', onclick: async () => { const o = { ...over.site }; delete o.brochure; if (await save('site/main', o, m)) { over.site = o; document.activeElement.blur(); drawStudio(); } } }, 'Use the automatic brochure')));
    g.onsubmit = async e => { e.preventDefault(); const o = { ...over.site, name: val('g-name') || D.site.name, tagline: val('g-tag') }, q = $('g-pdf').files[0]; if (q) { say(m, 'Uploading…'); try { o.brochure = '/_blob/' + (await assets.upload(q)).id; } catch (err) { return say(m, err?.message || 'The upload didn’t finish. Try again.', true); } } if (await save('site/main', o, m)) { over.site = o; changed(); } };
    $('siteForm').replaceChildren(g);
  }
  scrollTo(0, y);
}
async function addRoom() {
  const l = added(), id = 'r' + Date.now().toString(36), o = { added: true, n: (l.at(-1)?.n || 0) + 1, name: `Gallery ${l.length + 1}`, blurb: '' };
  if (await save('rooms/' + id, o, $('roomMsg'))) { over.rooms[id] = o; room = id; await changed(); say($('roomMsg'), 'Room added. Its door is now open in the museum. Name it and hang your first work.'); $('r-name').select(); }
}
async function dropRoom(id, msg) { for (const s of spotsOf(id)) if (over.pieces[s]) { if (!await erase('pieces/' + s, msg)) return; delete over.pieces[s]; } if (await erase('rooms/' + id, msg)) { delete over.rooms[id]; confirmRoom = null; room = 'at'; changed(); say($('roomMsg'), 'Room removed.'); } }
function openPublish() {
  const d = $('editor'), n = pending(), msg = el('p', { className: 'msg', role: 'status' }), bar = el('progress', { max: 1, value: 0, hidden: true });
  const go = el('button', { className: 'btn', type: 'button', onclick: async () => {
    go.disabled = true; const v = JSON.parse(JSON.stringify(over));
    try {
      say(msg, 'Saving this version…'); await db.doc('live/current').set({ json: JSON.stringify(v), at: new Date().toISOString() }); live = v; drawStudio();
      say(msg, 'Packing your website…'); bar.hidden = false; const z = await (await import('./pack.js')).packSite(v, style(), k => { bar.value = k; });
      say(msg, 'Saving the file…'); await saveFile(slug(getSite().name) + '-website.zip', z); say(msg, 'Published version saved, and your website file is ready.'); next.hidden = false;
    } catch (e) { console.error(e); say(msg, 'That didn’t finish. ' + (e?.message || 'Try again.'), true); }
    bar.hidden = true; go.disabled = false;
  } }, 'Publish');
  const next = el('ol', { className: 'steps', hidden: true }, el('li', {}, 'Open ', el('a', { href: 'https://app.netlify.com/drop', target: '_blank', rel: 'noopener' }, 'Netlify Drop'), ' and sign in, so the site is yours and anyone can open it.'), el('li', {}, 'Drag the zip file onto the page. Netlify gives you the web address.'), el('li', {}, 'To update the site later, publish again here and drop the new file under Production deploys in your Netlify project.'));
  d.replaceChildren(el('div', { className: 'side' }, closeButton(() => d.close()), el('h2', {}, 'Publish'), el('p', {}, n ? `${n} ${n === 1 ? 'change' : 'changes'} will go into this version.` : 'There are no new changes, but you can make the website file again.'), el('p', { className: 'note' }, 'No website is connected yet, so this makes a complete copy of the museum as one file, ready to put on Netlify. Your dashboard stays here and is not part of the website.'), bar, msg, el('div', { className: 'acts top' }, go), next)); d.showModal();
}
$('publish').onclick = openPublish;
async function connect() {
  if (!window.claude?.use) return;
  [db, assets, downloads] = await Promise.all(['db', 'assets', 'downloads'].map(k => window.claude.use(k))); if (!db) return;
  let first; const begun = new Promise(r => { first = r; });
  const draft = { pieces: {}, rooms: {}, site: {} };
  const redraw = async () => { await build(); W?.refresh(); if (view === 'studio' && !$('editor').open && !document.activeElement?.closest('#studio form')) drawStudio(); };
  let soon = 0; const later = () => { clearTimeout(soon); soon = setTimeout(redraw, 60); };
  const parse = q => { try { const v = JSON.parse(q.data().json); return { ...EMPTY, ...v }; } catch { return null; } };
  if (assets) {
    over = draft; editing = true; $('edit').hidden = false;
    for (const k of ['pieces', 'rooms']) db.collection(k).onSnapshot(s => { const v = {}; for (const q of s.docs) if (Object.keys(q.data()).length) v[q.id] = { ...q.data() }; if (flat(v) !== flat(over[k])) { over[k] = v; later(); } }, () => {});
    db.collection('site').onSnapshot(s => { const q = s.docs.find(x => x.id === 'main'), v = q ? { ...q.data() } : {}; if (flat(v) !== flat(over.site)) { over.site = v; later(); } first(); }, () => first());
    db.collection('live').onSnapshot(s => { const q = s.docs.find(x => x.id === 'current'); live = q ? parse(q) : null; if (view === 'studio' && !$('editor').open) later(); }, () => {});
    drawGrid();
    await begun;
  } else await new Promise(r => { db.collection('live').onSnapshot(s => { const q = s.docs.find(x => x.id === 'current'), v = q && parse(q); if (v) { over = v; later(); } r(); }, r); });
}

// ------------------------------------------------------------------ the walk
let startRoom = null, startPiece = null, tour = null, loading = null, last = -1;
const hint = () => $('hint').classList.add('off');
// Press a sphere: the work opens at once, and behind it you are placed right in front of the wall.
function show(id) { hint(); last = order().indexOf(id); sel = id; W.hush(true); openDetail(id, true); setTimeout(() => { if (sel === id) W.stand(id); }, 420); }
function leave() { sel = null; W?.hush(false); if (tour) { clearTimeout(tour.t); tour.t = setTimeout(() => go(1, true), 700); } }
function select(id, onTour) { if (!onTour) stopTour(); if ($('detail').open) $('detail').close(); hint(); last = order().indexOf(id); W.visit(id, () => { show(id); if (tour) { clearTimeout(tour.t); tour.t = setTimeout(() => $('detail').close(), getPiece(id).video ? 14000 : 10000); } }); }
function go(n, onTour) { const l = order(); last = (last + n + l.length) % l.length; select(l[last], onTour); }
function stopTour() { if (!tour) return; clearTimeout(tour.t); tour = null; $('play').ariaPressed = 'false'; $('play').textContent = 'Guided tour'; }
$('play').onclick = () => { if (tour) return stopTour(); tour = {}; $('play').ariaPressed = 'true'; $('play').textContent = 'Stop tour'; go(1, true); };
$('next').onclick = () => go(1); $('prev').onclick = () => last < 0 ? go(0) : go(-1);
$('mapT').onclick = () => $('mapT').ariaExpanded = String(!$('mapT').parentNode.classList.toggle('shut'));
if (innerWidth < 760) $('mapT').click();
function onRoom(r) { $('where').textContent = getRoom(r).name; mini?.mark(r); }
const shape = () => style() + '|' + added().map(r => r.id).join();
let built = '';
async function enter() {
  if (W && built !== shape()) { const c = $('view'); W.dispose(); W = window.WALK = null; c.replaceWith(c.cloneNode()); loading = null; $('load').classList.remove('done'); }
  if (!W) {
    if (!loading) { built = shape(); $('loadP').hidden = false; $('loadT').textContent = 'Opening the doors'; const mine = built; loading = import('./walk.js').then(m => m.createWalk({
      canvas: $('view'), hud: $('hud'), getPiece, getRoom, getSite, style: style(), added: added(), onRoom, isSelected: () => !!sel, onSelect: id => { stopTour(); show(id); }, onMove: () => { hint(); stopTour(); }, onBrochure: getBrochure,
      onProgress: k => { if (mine !== built) return; $('loadP').value = k; $('loadN').textContent = k < .99 ? Math.round(k * 100) + '%' : 'Turning on the lights'; },
    })); }
    const mine = loading;
    try { const w = await loading; if (loading !== mine) { return; } W = window.WALK = w; } catch (e) {
      loading = null; console.error(e); $('loadT').textContent = 'The walkthrough couldn’t start'; $('loadN').textContent = 'Your browser may not support 3D graphics. Everything is still in the collection.'; $('loadP').hidden = true; return;
    }
    mini = plan(r => { hint(); stopTour(); W.goRoom(r); }, 2.2);
    me = document.createElementNS('http://www.w3.org/2000/svg', 'path'); me.setAttribute('class', 'me'); me.setAttribute('d', 'M0 -1.9L1.25 1.3L0 .7L-1.25 1.3Z'); mini.append(me); $('mini').replaceChildren(mini);
    ticking ||= setInterval(() => { if (view === 'walk' && W) me.setAttribute('transform', `translate(${W.cam.x.toFixed(2)} ${W.cam.z.toFixed(2)}) rotate(${(-W.cam.yaw * 57.2958).toFixed(1)})`); }, 60);
    if (built !== shape()) return enter();
    W.refresh();
  }
  if (view !== 'walk') return;
  onRoom(W.room); W.start(); $('load').classList.add('done'); $('view').focus({ preventScroll: true });
  if (startPiece) select(startPiece); else if (startRoom && startRoom !== W.room && scene.rooms[startRoom]) W.goRoom(startRoom);
  startPiece = startRoom = null;
}
let ticking = 0;

// ------------------------------------------------------------------ routes: #home, #collection, #work-<id>, #walk
function route() {
  const h = location.hash.slice(1), w = h.startsWith('work-') && getPiece(h.slice(5)) ? h.slice(5) : null, v = h === 'walk' ? 'walk' : h === 'studio' && editing ? 'studio' : h === 'collection' || w ? 'collection' : 'home', was = view;
  view = v; document.body.dataset.view = v; for (const k of ['home', 'collection', 'walk', 'studio']) $(k).hidden = k !== v;
  if (v !== 'walk') { stopTour(); W?.stop(); }
  if (was !== v) scrollTo(0, 0);
  if (w) openDetail(w); else if ($('detail').open) $('detail').close();
  if (v === 'walk') enter(); if (v === 'studio') drawStudio();
}
addEventListener('hashchange', route);
// The plan and the pictures follow the chosen style and the added rooms.
async function build() {
  const f = `a/${style()}/scene.json`; if (base?.from !== f) { const b = await fetch(f).then(r => r.json()); b.from = f; base = b; }
  scene = expand(base, added()); bigPlan = plan(r => { startRoom = r; location.hash = 'walk'; }); $('plan').replaceChildren(bigPlan);
  drawText(); drawGrid(); if (view === 'walk' && W && built !== shape()) enter();
}
saveBag(); drawText();
const ready = connect().catch(() => {});
// On the museum's own website the published version is a file next to the page.
if (!window.claude?.use) await fetch('published.json').then(r => r.ok ? r.json() : null).then(v => { if (v) over = v; }).catch(() => {});
// Wait a moment for the saved museum, so the default one doesn’t flash by first.
else await Promise.race([ready, new Promise(r => setTimeout(r, 4000))]);
await build(); saveBag(); route(); ready.then(() => { if (location.hash === '#studio' && view !== 'studio') route(); });
