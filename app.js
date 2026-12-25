// The website around the walkthrough: entry page, collection, bag, sign-up, admin and account.
import * as SAMPLE from './content.js';
import * as M from './member.js';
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
const blank = () => ({ pieces: {}, rooms: {}, site: {} }), src = M.src;
let over = blank(), live = null, mine = false, site0 = null;
// A member's own gallery starts from an empty entrance hall instead of the sample's rooms and works.
const OWN = { site: { style: 'modern', name: 'My gallery', tagline: '' }, rooms: { at: { name: 'Entrance hall', blurb: '' } }, pieces: {}, order: ['a1', 'a2'] };
const own = () => !!over.site.own;
const D = { get site() { return (own() ? OWN : SAMPLE).site; }, get rooms() { return (own() ? OWN : SAMPLE).rooms; }, get pieces() { return (own() ? OWN : SAMPLE).pieces; }, get order() { return (own() ? OWN : SAMPLE).order; } };
// The preview on claude.ai can't reach outside video hosts, so it may carry its own copies of the films, listed in films/list.json.
let copies = {};
const nearby = u => { const m = /^https:\/\/[^/]+\/([0-9a-f-]{36})\/(playlist\.m3u8|thumbnail\.jpg)$/.exec(u || ''); return m && copies[m[1]] ? `films/${m[1]}.${m[2][0] === 'p' ? 'mp4' : 'jpg'}` : u; };
const getPiece = (id, asSaved) => { if (!D.pieces[id] && !over.pieces[id]) return null; const p = { id, ...D.pieces[id], ...over.pieces[id] }; p.image = src(p.image); p.video = src(p.video); if (asSaved !== true) { p.image = nearby(p.image); p.video = nearby(p.video); } if (/^a\/p_/.test(p.image)) p.image = `a/${style()}/${p.image.slice(2)}`; return p; };
const added = () => Object.entries(over.rooms).filter(([, r]) => r.added).sort((a, b) => a[1].n - b[1].n).map(([id, r]) => ({ id, ...r }));
const roomIds = () => [...Object.keys(D.rooms), ...added().map(r => r.id)];
const getRoom = id => ({ id, name: 'New room', blurb: '', ...D.rooms[id], ...over.rooms[id] });
const getSite = () => ({ ...D.site, ...over.site });
const style = () => STYLES[getSite().style] ? getSite().style : 'modern';
const roomPic = id => own() ? `a/${style()}/own_${id === 'at' ? 'at' : 'ex'}.jpg` : `a/${style()}/room_${D.rooms[id] ? id : 'ex'}.jpg`;
const heroPic = () => own() ? roomPic('at') : `a/${style()}/hero.jpg`;
const spotsOf = id => D.rooms[id] ? base.slots.filter(s => s.room === id).map(s => s.id) : Array.from({ length: SPOTS }, (_, i) => `${id}-${i + 1}`);
const order = () => [...D.order, ...added().flatMap(r => spotsOf(r.id))].filter(i => { const p = getPiece(i); return p && !p.hidden && (p.image || p.video); });
let W = null, db = null, store = null, downloads = null, base = null, scene = null, view = 'home', sel = null, editing = false;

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
  const s = mk('svg', { viewBox: `${(Math.min(...Object.values(scene.rooms).map(R => R.x0)) - .4).toFixed(1)} ${(-Math.max(...Object.values(scene.rooms).map(R => R.y1)) - .4).toFixed(1)} ${(Math.max(...Object.values(scene.rooms).map(R => R.x1)) - Math.min(...Object.values(scene.rooms).map(R => R.x0)) + .8).toFixed(1)} ${(Math.max(...Object.values(scene.rooms).map(R => R.y1)) + 3).toFixed(1)}`, class: 'plan', role: 'group', 'aria-label': 'Floor plan' });
  for (const [id, R] of Object.entries(scene.rooms)) {
    let d = `M${R.x0} ${-R.y1}H${R.x1}V${-R.y0}H${R.x0}Z`;
    for (const o of scene.doors) if (o.a === id) d += o.ax === 'x' ? `M${o.at - .3} ${-o.c - o.w / 2}h.6v${o.w}h-.6Z` : `M${o.c - o.w / 2} ${-o.at - .3}h${o.w}v.6h${-o.w}Z`;
    const g = mk('g', { class: 'r', 'data-r': id, tabindex: 0, role: 'button' });
    g.append(mk('path', { d }), mk('text', { x: (R.x0 + R.x1) / 2, y: -(R.y0 + R.y1) / 2 + .5 }));
    g.onclick = () => onPick(id);
    if (R.base === 'ex' && !own()) g.classList.add('extra');
    g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(id); } };
    s.append(g);
  }
  s.names = () => s.querySelectorAll('.r').forEach(g => { if (!scene.rooms[g.dataset.r]) return; const n = getRoom(g.dataset.r).name; g.setAttribute('aria-label', n); const t = g.querySelector('text'), R = scene.rooms[g.dataset.r]; t.textContent = n; t.style.fontSize = Math.min(size, (R.x1 - R.x0) * .92 / (n.length * .56)).toFixed(2) + 'px'; });
  s.mark = r => s.querySelectorAll('.r').forEach(g => g.classList.toggle('on', g.dataset.r === r));
  s.names(); return s;
}
let bigPlan, mini, me;

// ------------------------------------------------------------------ entry page and collection
let filter = 'All';
const KIND = { All: () => true, Paintings: p => p.type === 'Painting', Sculpture: p => p.type === 'Sculpture', Photographs: p => p.type === 'Photograph', Films: p => !!p.video, Store: p => p.price > 0 };
const MYKIND = { All: () => true, Pictures: p => !p.video, Videos: p => !!p.video, 'For sale': p => p.price > 0 };
function drawText() {
  const s = getSite(); document.querySelectorAll('[data-t]').forEach(e => { e.textContent = s[e.dataset.t]; });
  $('roomlist').replaceChildren(...roomIds().map(id => {
    const r = getRoom(id);
    return el('li', {}, el('a', { href: '#walk', onclick: () => { startRoom = id; } }, el('div', { className: 'pic' }, el('img', { src: roomPic(id), alt: '', loading: 'lazy' })), el('div', { className: 'cap' }, el('h3', {}, r.name), el('p', {}, r.blurb))));
  }));
  document.querySelectorAll('img[data-hero]').forEach(i => { const u = heroPic(); if (i.getAttribute('src') !== u) i.src = u; });
  document.title = s.name + (own() || /museum|gallery/i.test(s.name) ? '' : ' gallery'); bigPlan?.names(); mini?.names(); if (W) $('where').textContent = getRoom(W.room).name;
}
function drawGrid() {
  const all = order().map(getPiece), kinds = own() ? MYKIND : KIND, ks = Object.keys(kinds).filter(k => all.some(kinds[k])); if (!ks.includes(filter)) filter = 'All';
  $('empty').hidden = all.length > 0; $('empty').replaceChildren(...(all.length ? [] : [el('p', {}, 'Nothing is hanging here yet.'), mine && el('a', { className: 'btn', href: '#admin' }, 'Add your first piece')].filter(Boolean)));
  $('filters').replaceChildren(...(ks.length > 1 ? ks : []).map(k => el('button', { type: 'button', ariaPressed: String(k === filter), onclick: () => { filter = k; drawGrid(); } }, k)));
  $('grid').replaceChildren(...all.filter(kinds[filter] || (() => true)).map(p => el('li', {},
    el('a', { href: '#work-' + p.id }, el('div', { className: 'media' }, media(p), p.video && el('span', { className: 'film' }, 'Film')), el('h3', {}, p.title || 'Untitled', p.price > 0 && el('span', {}, usd(p.price))), el('p', {}, p.medium || '')),
    editing && !mine && el('button', { className: 'pen', type: 'button', onclick: () => editPiece(p.id) }, 'Edit'))));
}
function info(p, inWalk) {
  const buy = link(p.buy), acts = el('div', { className: 'acts' });
  if (p.price > 0) {
    if (buy) acts.append(el('a', { className: 'btn', href: buy, target: '_blank', rel: 'noopener' }, 'Buy now'));
    acts.append(el('button', { className: 'btn' + (buy ? ' lite' : ''), type: 'button', onclick: e => { add(p.id); e.currentTarget.textContent = 'Added to bag'; } }, 'Add to bag'));
  }
  if (!inWalk) acts.append(el('a', { className: 'btn lite', href: '#walk', onclick: () => { startPiece = p.id; } }, 'See it in the gallery'));
  if (editing) acts.append(el('button', { className: 'btn lite', type: 'button', onclick: () => editPiece(p.id) }, 'Edit'));
  const story = String(p.text || '').split(/\n\s*\n/).filter(Boolean).map(t => el('p', { className: 't' }, t));
  return el('div', { className: 'info' }, el('h2', {}, p.title || 'Untitled'), el('p', { className: 'meta' }, [p.medium, p.size].filter(Boolean).join(', ')), p.price > 0 && el('p', { className: 'price' }, usd(p.price)), el('div', { className: 'story' }, story), acts);
}
// A work opened: straight on, hung on a stretch of the gallery's own wall, with its story on the right.
let detailId = null;
const roomOf = id => (scene?.slots.find(s => s.id === id) || scene?.sculpt.find(s => s.id === id))?.room;
function stage(p) {
  const photo = !p.video && SOLID.includes(p.id), rb = scene?.rooms[roomOf(p.id)]?.base || 'at', st = el('div', { className: `stage ${photo ? 'shot' : p.video ? 'screen' : 'hung'} w-${style()} r-${rb}` });
  const m = media(p, true); st.append(photo ? m : el('div', { className: 'piece' }, m));
  if (p.video) { m.addEventListener('loadedmetadata', () => { if (m.videoWidth) m.style.setProperty('--a', (m.videoWidth / m.videoHeight).toFixed(4)); }); m.removeAttribute('loop'); m.loop = true; m.muted = false; m.play?.().catch(() => { m.muted = true; m.play().catch(() => {}); }); m.addEventListener('error', () => st.append(el('p', { className: 'oops' }, 'This video can’t play here. If it’s a Bunny Stream link, it will play once the gallery is on its own web address.')), { once: true }); }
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
$('detail').addEventListener('close', () => { if ($('detail').open) return; const was = view === 'walk'; detailId = null; $('detail').querySelectorAll('video').forEach(v => v.pause()); $('detail').replaceChildren(); if (location.hash.startsWith('#work-')) history.replaceState(null, '', '#collection'); if (was) leave(); });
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
// One brochure downloads straight away. With several, the visitor picks.
function getBrochure() {
  const s = getSite(), l = [...(s.autoBrochure !== false ? [{ title: `${s.name}: rooms and works` }] : []), ...(s.pdfs || [])]; if (!l.length) return; if (l.length < 2) return sendBrochure(l[0]);
  const d = $('editor'); d.replaceChildren(el('div', { className: 'side' }, closeButton(() => d.close()), el('h2', {}, 'Brochures'), el('ul', { className: 'rows' }, l.map(b => el('li', {}, el('div', {}, el('b', {}, b.title), el('span', {}, 'PDF')), el('button', { className: 'btn', type: 'button', onclick: () => { d.close(); sendBrochure(b); } }, 'Download')))))); d.showModal();
}
async function sendBrochure(b) {
  if (making) return; making = true; const n = $('note'); n.hidden = false; n.textContent = 'Preparing the brochure…';
  try {
    const s = getSite(), file = b.file ? await fetch(src(b.file)).then(r => { if (!r.ok) throw new Error('missing'); return r.blob(); }) : await (await import('./brochure.js')).makeBrochure({ site: s, hero: heroPic(), rooms: roomIds().map(id => ({ ...getRoom(id), img: roomPic(id), works: order().filter(i => roomOf(i) === id).map(getPiece) })) });
    await saveFile(slug(b.file ? b.title : s.name + ' brochure') + '.pdf', file); n.textContent = 'Your brochure is ready.';
  } catch (e) { console.error(e); n.textContent = 'The brochure wasn’t saved. Press it again to retry.'; }
  making = false; setTimeout(() => { n.hidden = true; }, 3500);
}

// ------------------------------------------------------------------ admin: rooms, works, gallery, brochures
function field(id, label, value, o = {}) {
  const i = el(o.area ? 'textarea' : o.options ? 'select' : 'input', { id }); if (o.options) i.append(...o.options.map(([v, t]) => el('option', { value: v }, t))); else if (!o.area) i.type = o.type || 'text';
  for (const [k, v] of Object.entries(o.attr || {})) i.setAttribute(k, v); if (o.type !== 'file') i.value = value ?? '';
  return el('label', {}, label, o.hint && el('small', {}, o.hint), i);
}
// One of a few choices, each a large button.
function choice(name, value, opts, onChange) {
  const f = el('fieldset', { className: 'choice' }); for (const [v, t, note] of opts) { const i = el('input', { type: 'radio', name, value: v, checked: v === value }); i.onchange = () => onChange?.(v); f.append(el('label', {}, i, el('span', {}, el('b', {}, t), note && el('small', {}, note)))); }
  f.value = () => f.querySelector(':checked')?.value; return f;
}
const val = i => $(i)?.value.trim() ?? '';
const say = (m, t, bad) => { m.className = 'msg' + (bad ? ' bad' : ''); m.textContent = t; };
const many = (n, one, more) => `${n} ${n === 1 ? one : more || one + 's'}`;
async function save(path, data, msg) { say(msg, 'Saving…'); try { await db.doc(path).set(data); say(msg, 'Saved.'); return true; } catch (e) { say(msg, 'That didn’t save. ' + (e?.message || 'Try again.'), true); return false; } }
async function erase(path, msg) { try { await db.doc(path).delete(); return true; } catch (e) { say(msg, 'That didn’t work. ' + (e?.message || 'Try again.'), true); return false; } }
async function saveSite(patch, msg) { const o = { ...over.site, ...patch }; for (const k in o) if (o[k] === undefined) delete o[k]; if (!await save('site/main', o, msg)) return false; over.site = o; return true; }
async function changed(id) { await build(); W?.refresh(id); if (view === 'studio') drawStudio(); if (detailId) openDetail(detailId, view === 'walk'); }
const SOLID = ['r1', 'k1', 'k2', 'k3', 'k4', 'o1', 'o2', 'o3', 'o4'];
const MB = 1048576, LIMIT = () => mine ? 200 : 32;

// Accepts what Bunny Stream gives you: a stream address, or the link to its player.
const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
function readVideo(t, host) {
  t = t.trim(); const q = /src=["']([^"']+)/.exec(t); if (q) t = q[1]; if (!link(t)) return { error: 'The video link needs to start with https://' };
  const u = new URL(t), id = /([0-9a-f]{8}-[0-9a-f-]{27})/i.exec(u.pathname)?.[1];
  if (HLS.test(t)) return { video: t, image: id && u.pathname.startsWith('/' + id) ? `${u.origin}/${id}/thumbnail.jpg` : '' };
  if (/\.(mp4|webm|mov)$/i.test(u.pathname)) return { video: t, image: '' };
  if (/(^|\.)mediadelivery\.net$/.test(u.hostname) && id) return host ? { video: `https://${host}/${id}/playlist.m3u8`, image: `https://${host}/${id}/thumbnail.jpg` } : { needHost: true };
  return { error: 'Use a Bunny Stream link, or a link that ends in .m3u8 or .mp4' };
}
function editPiece(id, kind) {
  const old = getPiece(id, true), fresh = !old || old.hidden, p = old || { title: '', image: '', video: '' }, msg = el('p', { className: 'msg', role: 'status' }), d = $('editor'), solid = SOLID.includes(id), site = getSite();
  kind ||= p.video ? 'video' : 'image'; if (solid) kind = 'image';
  const host = el('div', { hidden: !site.bunnyHost && true }, field('e-host', 'Your Bunny CDN hostname', site.bunnyHost, { hint: 'In Bunny: Stream, your library, API. It looks like vz-1234abcd-567.b-cdn.net. You only enter it once.', attr: { placeholder: 'vz-….b-cdn.net' } }));
  const look = el('div', { className: 'now' }); if (p.image || p.video) look.append(media(old ? getPiece(id) : p));
  const pic = solid ? field('e-file', 'Replace the photo', '', { type: 'file', attr: { accept: 'image/*' }, hint: 'This changes the photo people see up close. The 3D object in the room stays as it is.' })
    : field('e-file', p.image && !p.video ? 'Replace the picture' : 'Choose a picture', '', { type: 'file', attr: { accept: 'image/*' }, hint: 'Any shape works. The frame fits itself.' });
  const film = el('div', { className: 'stack' }, field('e-film', 'Upload a video', '', { type: 'file', attr: { accept: 'video/mp4,video/webm,video/quicktime' }, hint: `MP4 works best. Up to ${LIMIT()} MB.` }), field('e-stream', 'Or paste a video link', /^https:/.test(p.video || '') ? p.video : '', { hint: 'From Bunny Stream, or any link that ends in .mp4 or .m3u8.', attr: { placeholder: 'https://' } }), host);
  const what = !solid && choice('e-kind', kind, [['image', 'Picture'], ['video', 'Video']], v => { kind = v; flip(); });
  const flip = () => { pic.hidden = kind !== 'image'; film.hidden = kind !== 'video'; };
  flip();
  const selling = fresh ? !!site.sells : p.price > 0, money = el('div', { className: 'two', hidden: !selling }, field('e-price', 'Price in US dollars', p.price || '', { type: 'number', attr: { min: 1, step: 'any', inputmode: 'decimal' } }), field('e-buy', 'Stripe payment link', p.buy, { hint: 'Optional. Turns on Buy now.', attr: { placeholder: 'https://' } }));
  const sale = choice('e-sale', selling ? 'sell' : 'show', [['show', 'Just showing', 'No price, no buy button'], ['sell', 'For sale', 'Shows a price and a way to buy']], v => { money.hidden = v !== 'sell'; if (v === 'sell') $('e-price').focus(); });
  const f = el('form', { noValidate: true }, look, what, pic, !solid && film,
    field('e-title', 'Title', p.title), field('e-text', 'The story', p.text, { area: true, hint: 'Shown to the right of the piece. Leave an empty line between paragraphs.', attr: { rows: 6 } }),
    el('div', { className: 'two' }, field('e-medium', 'Medium', p.medium), field('e-size', 'Real size', p.size)),
    !solid && field('e-scale', 'Size on the wall', String(p.scale || 1), { options: [['1', 'Large'], ['0.8', 'Medium'], ['0.6', 'Small']] }),
    el('div', { className: 'stack' }, el('p', { className: 'lab' }, 'Is this piece for sale?'), sale, money),
    msg, el('div', { className: 'acts' }, el('button', { className: 'btn', type: 'submit' }, fresh ? 'Hang it' : 'Save'),
      !solid && !fresh && el('button', { className: 'btn lite', type: 'button', onclick: async () => { if (D.pieces[id]) { const o = { ...over.pieces[id], hidden: true }; if (!await save('pieces/' + id, o, msg)) return; over.pieces[id] = o; } else { if (!await erase('pieces/' + id, msg)) return; delete over.pieces[id]; } d.close(); if (detailId === id) $('detail').close(); changed(id); } }, 'Take it down'),
      D.pieces[id] && over.pieces[id] && el('button', { className: 'btn lite', type: 'button', onclick: async () => { if (await erase('pieces/' + id, msg)) { delete over.pieces[id]; await changed(id); editPiece(id); } } }, 'Restore the sample')));
  f.oninput = () => { if (msg.classList.contains('bad')) say(msg, ''); };
  f.onsubmit = async e => {
    e.preventDefault(); const go = f.querySelector('[type=submit]'); if (go.disabled) return; go.disabled = true; try { await keep(); } finally { go.disabled = false; }
  };
  async function keep() {
    const o = { ...over.pieces[id], title: val('e-title') || (kind === 'video' ? 'Untitled video' : 'Untitled'), medium: val('e-medium'), size: val('e-size'), text: val('e-text'), price: 0, buy: '' }; delete o.hidden;
    if (!D.pieces[id]) o.type ||= 'Work'; if (!solid) o.scale = +val('e-scale') || 1;
    if (sale.value() === 'sell') { o.price = +val('e-price') || 0; if (!(o.price > 0)) { $('e-price').focus(); return say(msg, 'Add a price, or choose Just showing.', true); } o.buy = val('e-buy'); if (o.buy && !link(o.buy)) return say(msg, 'The payment link needs to start with https://', true); }
    const file = $(kind === 'video' ? 'e-film' : 'e-file').files[0], s = kind === 'video' ? val('e-stream') : '';
    if (!file && s && s !== p.video) {
      const h = val('e-host').replace(/^https?:\/\//, '').replace(/\/.*$/, ''); if (h && !HOST.test(h)) return say(msg, 'That hostname doesn’t look right. It should look like vz-1234abcd-567.b-cdn.net', true);
      const r = readVideo(s, h); if (r.needHost) { host.hidden = false; $('e-host').focus(); return say(msg, 'Add your Bunny CDN hostname so the video can play on the wall too.', true); }
      if (r.error) return say(msg, r.error, true); o.video = r.video; o.image = r.image;
      if (h && h !== site.bunnyHost && !await saveSite({ bunnyHost: h }, msg)) return;
    }
    if (file) {
      if (!file.type.startsWith(kind + '/')) return say(msg, kind === 'video' ? 'That isn’t a video file.' : 'That isn’t a picture file.', true);
      if (file.size > LIMIT() * MB) return say(msg, `That file is over ${LIMIT()} MB. Use a smaller one, or paste a video link.`, true);
      say(msg, 'Adding your file…');
      try { const u = await store(file); o.video = kind === 'video' ? u : ''; o.image = kind === 'video' ? '' : u; } catch (err) { return say(msg, err?.message || 'The upload didn’t finish. Try again.', true); }
    }
    const has = kind === 'video' ? o.video || (old && !fresh && p.video) : (o.image && !o.video) || (D.pieces[id] && !p.video && p.image);
    if (!has) return say(msg, kind === 'video' ? 'Choose a video or paste a link first.' : 'Choose a picture first.', true);
    if (await save('pieces/' + id, o, msg)) { over.pieces[id] = o; await changed(id); if (view === 'studio') d.close(); else editPiece(id); }
  }
  d.replaceChildren(el('div', { className: 'side' }, closeButton(() => d.close()), el('h2', {}, fresh ? 'Add a piece' : 'Edit piece'), f)); if (!d.open) d.showModal();
}

// ---- draft and published version
const sorted = v => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
const flat = o => JSON.stringify(sorted(o));
function pending() { let n = 0; const a = over, b = live || (mine ? { ...blank(), site: a.site } : blank()); for (const k of ['pieces', 'rooms']) for (const i of new Set([...Object.keys(a[k]), ...Object.keys(b[k])])) if (flat(a[k][i] ?? null) !== flat(b[k][i] ?? null)) n++; for (const i of new Set([...Object.keys(a.site), ...Object.keys(b.site)])) if (flat(a.site[i] ?? null) !== flat(b.site[i] ?? null)) n++; return n; }

const TABS = { rooms: 'Rooms', museum: 'Gallery', brochures: 'Brochures', account: 'Account' };
let tab = 'rooms', room = null, confirmRoom = null;
const shown = id => { const p = getPiece(id); return p && !p.hidden && (p.image || p.video) ? p : null; };
const placesIn = id => [...spotsOf(id), ...(own() ? [] : base.sculpt.filter(k => k.room === id).map(k => k.id))];
function drawStudio() {
  if (!base) return; const n = pending(), y = scrollY, m = $('panel');
  $('state').textContent = n ? `${many(n, 'change')} not published yet` : live ? 'Everything is published' : ''; $('publish').hidden = !n && !live;
  $('tabs').replaceChildren(...Object.entries(TABS).filter(([k]) => k !== 'account' || mine).map(([k, t]) => el('a', { href: k === 'account' ? '#account' : k === 'rooms' ? '#admin' : '#admin-' + k, ariaCurrent: k === tab ? 'page' : null }, t)));
  if (m.dataset.at === tab + room && m.contains(document.activeElement) && document.activeElement.closest('form') && m.dataset.v === String(mine)) return;
  m.dataset.at = tab + room; m.dataset.v = String(mine);
  m.replaceChildren(...(tab === 'account' ? drawAccount() : tab === 'museum' ? drawMuseum() : tab === 'brochures' ? drawBrochures() : room ? drawRoom() : drawRooms()));
  scrollTo(0, y);
}
const message = () => el('p', { className: 'msg', role: 'status' });
function drawRooms() {
  const ids = roomIds(), made = added(), first = mine && !made.length, msg = message();
  const f = el('form', { className: 'make' + (first ? ' first' : '') }, el('div', {}, el('h3', {}, first ? 'Create your first room' : 'Create a room'), el('p', { className: 'note' }, first ? 'Give it a name. Its door opens off your entrance hall, with space on the walls for eight pieces.' : 'Each room has space for eight pieces.')),
    el('div', { className: 'inline' }, field('n-name', 'Room name', '', { attr: { placeholder: first ? 'Paintings, New work, Films…' : '', autocomplete: 'off' } }), el('button', { className: 'btn', type: 'submit' }, 'Create room')), msg);
  f.onsubmit = async e => { e.preventDefault(); const l = added(), id = 'r' + Date.now().toString(36), o = { added: true, n: (l.at(-1)?.n || 0) + 1, name: val('n-name') || `Room ${l.length + 1}`, blurb: '' }; if (await save('rooms/' + id, o, msg)) { over.rooms[id] = o; document.activeElement.blur(); await build(); W?.refresh(); location.hash = 'admin-room-' + id; } };
  const list = el('ul', { className: 'roomcards' }, ids.map(id => { const r = getRoom(id), all = placesIn(id), k = all.filter(shown).length; return el('li', {}, el('a', { href: '#admin-room-' + id }, el('img', { src: roomPic(id), alt: '', loading: 'lazy' }), el('b', {}, r.name), el('span', {}, k ? `${k} of ${all.length} spaces filled` : `Empty, ${many(all.length, 'space')}`), k > 0 && el('div', { className: 'strip' }, all.map(shown).filter(Boolean).slice(0, 5).map(p => media(p))))); }));
  return first ? [head('Your rooms', `Welcome, ${account.name.split(' ')[0]}. Your gallery has an entrance hall. Now give it some rooms.`), f, list] : [head('Rooms', 'Open a room to hang pictures and videos in it.'), list, f];
}
const head = (t, note, ...more) => el('div', { className: 'phead' }, el('h2', {}, t), note && el('p', {}, note), ...more);
function drawRoom() {
  const R = getRoom(room), msg = message(), all = placesIn(room), free = all.filter(i => !shown(i) && !SOLID.includes(i));
  const adder = (k, t, path) => { const b = el('button', { className: 'addbig', type: 'button', disabled: !free.length, onclick: () => editPiece(free[0], k) }); b.innerHTML = `<svg viewBox="0 0 24 24">${path}</svg>`; b.append(t); return b; };
  const f = el('form', { className: 'card2' }, field('r-name', 'Room name', R.name, { hint: 'Shown over its door and on the floor plan.' }), field('r-blurb', 'Short description', R.blurb, { area: true, attr: { rows: 3 } }), msg, el('div', { className: 'acts' }, el('button', { className: 'btn', type: 'submit' }, 'Save room'), R.added && el('button', { className: 'btn lite', type: 'button', onclick: e => { if (confirmRoom === room) return dropRoom(room, msg); confirmRoom = room; e.currentTarget.textContent = 'Yes, remove it and its pieces'; e.currentTarget.classList.add('warn'); } }, 'Remove room')));
  f.onsubmit = async e => { e.preventDefault(); const o = { ...over.rooms[room], name: val('r-name') || D.rooms[room]?.name || 'New room', blurb: val('r-blurb') }; if (await save('rooms/' + room, o, msg)) { over.rooms[room] = o; document.activeElement.blur(); await changed(); say($('panel').querySelector('.card2 .msg'), 'Saved.'); } };
  const grid = el('ul', { id: 'spots' }, all.map((id, i) => { const p = shown(id); return el('li', {}, el('button', { type: 'button', className: 'card' + (p ? '' : ' empty'), onclick: () => editPiece(id) }, el('div', { className: 'thumb' }, p ? media(p) : el('i', {}, '+'), p?.video && el('span', { className: 'film' }, 'Video')), el('b', {}, p ? p.title || 'Untitled' : `Space ${i + 1}`), el('span', {}, p ? p.price > 0 ? usd(p.price) : 'Just showing' : 'Empty'))); }));
  return [el('a', { className: 'back', href: '#admin' }, 'All rooms'), el('div', { className: 'phead row' }, el('div', {}, el('h2', {}, R.name), el('p', {}, free.length ? `${many(free.length, 'free space')} on the walls.` : 'Every space is filled.')), el('a', { className: 'btn lite', href: '#walk', onclick: () => { startRoom = room; } }, 'Walk this room')),
    el('div', { className: 'adders' }, adder('image', 'Add a picture', '<path d="M3 5h18v14H3zM3 16l5-5 5 5 3-3 5 5"/><circle cx="16" cy="9" r="1.4"/>'), adder('video', 'Add a video', '<path d="M3 5h18v14H3zM10 9l5 3-5 3z"/>')), grid, f];
}
async function dropRoom(id, msg) { for (const s of spotsOf(id)) if (over.pieces[s]) { if (!await erase('pieces/' + s, msg)) return; delete over.pieces[s]; } if (await erase('rooms/' + id, msg)) { delete over.rooms[id]; confirmRoom = null; await build(); W?.refresh(); location.hash = 'admin'; } }
function drawMuseum() {
  const s = getSite(), m1 = message(), m2 = message();
  const styles = el('div', { id: 'styles' }, Object.entries(STYLES).map(([k, v]) => el('button', { type: 'button', className: 'style', ariaPressed: String(k === style()), onclick: async () => { if (k === style()) return; if (await saveSite({ style: k }, m1)) { await changed(); } } }, el('img', { src: `a/${k}/hero.jpg`, alt: '' }), el('b', {}, v.name), el('span', {}, k === style() ? 'In use' : v.note))));
  const f = el('form', { className: 'card2' }, field('g-name', 'Gallery name', s.name, { hint: 'On the wall as people walk in, and at the top of every page.' }), field('g-tag', 'One-line description', s.tagline), m2, el('div', { className: 'acts' }, el('button', { className: 'btn', type: 'submit' }, 'Save')));
  f.onsubmit = async e => { e.preventDefault(); if (await saveSite({ name: val('g-name') || D.site.name, tagline: val('g-tag') }, m2)) { document.activeElement.blur(); await changed(); } };
  const sell = choice('g-sells', s.sells ? 'sell' : 'show', [['show', 'Showing my work', 'A portfolio. New pieces start with no price.'], ['sell', 'Showing and selling', 'New pieces start with a price. You can still leave any of them unpriced.']], async v => { if (await saveSite({ sells: v === 'sell' }, m2)) $('state').textContent = `${many(pending(), 'change')} not published yet`; });
  return [head('Gallery', 'Choose the building and put your name on it.'), el('h3', {}, 'Building'), styles, m1, el('h3', {}, 'Name'), f, ...(mine ? [el('h3', {}, 'What it’s for'), sell] : [])];
}
function drawBrochures() {
  const s = getSite(), on = s.brochures !== false, msg = message(), files = s.pdfs || [], auto = s.autoBrochure !== false;
  const pick = choice('b-on', on ? 'yes' : 'no', [['yes', 'Offer brochures', 'They wait on the front desk, with a floating sphere to download them.'], ['no', 'No brochures', 'The front desk stays clear.']], async v => { if (await saveSite({ brochures: v === 'yes' ? undefined : false, ...(mine ? { brochures: v === 'yes' } : {}) }, msg)) { document.activeElement.blur(); changed(); } });
  const row = (t, note, ...b) => el('li', {}, el('div', {}, el('b', {}, t), el('span', {}, note)), ...b);
  const list = el('ul', { className: 'rows' },
    row('Made for you', auto ? 'A PDF of your rooms and pieces, always up to date.' : 'Off. Only your own PDFs are offered.', el('button', { className: 'btn lite', type: 'button', onclick: async () => { if (await saveSite({ autoBrochure: auto ? false : undefined }, msg)) { document.activeElement.blur(); changed(); } } }, auto ? 'Turn off' : 'Turn on')),
    files.map((b, i) => row(b.title, 'Your PDF', el('button', { className: 'btn lite', type: 'button', onclick: async () => { if (await saveSite({ pdfs: files.filter((_, j) => j !== i) }, msg)) { document.activeElement.blur(); changed(); } } }, 'Remove'))));
  const f = el('form', { className: 'card2' }, el('h3', {}, 'Add your own brochure'), field('b-title', 'Name', '', { attr: { placeholder: 'Spring catalogue' } }), field('b-file', 'PDF file', '', { type: 'file', attr: { accept: 'application/pdf' } }), msg, el('div', { className: 'acts' }, el('button', { className: 'btn', type: 'submit' }, 'Add brochure')));
  f.onsubmit = async e => {
    e.preventDefault(); const q = $('b-file').files[0]; if (!q) return say(msg, 'Choose a PDF first.', true); if (q.type !== 'application/pdf') return say(msg, 'That isn’t a PDF.', true); if (q.size > LIMIT() * MB) return say(msg, `That file is over ${LIMIT()} MB.`, true);
    say(msg, 'Adding your file…'); try { const u = await store(q); if (await saveSite({ pdfs: [...files, { title: val('b-title') || q.name.replace(/\.pdf$/i, ''), file: u }] }, msg)) { document.activeElement.blur(); $('panel').dataset.at = ''; changed(); } } catch (err) { say(msg, err?.message || 'The upload didn’t finish. Try again.', true); }
  };
  return [head('Brochures', 'Something for visitors to take away. Entirely optional.'), pick, ...(on ? [list, f] : [msg])];
}
function openPublish() {
  const d = $('editor'), n = pending(), msg = message(), bar = el('progress', { max: 1, value: 0, hidden: true });
  const go = el('button', { className: 'btn', type: 'button', onclick: async () => {
    go.disabled = true; const v = JSON.parse(JSON.stringify(over));
    try {
      say(msg, 'Saving this version…'); await db.doc('live/current').set({ json: JSON.stringify(v), at: new Date().toISOString() }); live = v; drawStudio();
      say(msg, 'Packing your website…'); bar.hidden = false; const z = await (await import('./pack.js')).packSite(v, style(), k => { bar.value = k; }, src);
      say(msg, 'Saving the file…'); await saveFile(slug(getSite().name) + '-website.zip', z); say(msg, 'Your website file is ready.'); next.hidden = false;
    } catch (e) { console.error(e); say(msg, 'That didn’t finish. ' + (e?.message || 'Try again.'), true); }
    bar.hidden = true; go.disabled = false;
  } }, 'Make my website file');
  const next = el('ol', { className: 'steps', hidden: true }, el('li', {}, 'Open ', el('a', { href: 'https://app.netlify.com/drop', target: '_blank', rel: 'noopener' }, 'Netlify Drop'), ' and sign in, so the site is yours and anyone can open it.'), el('li', {}, 'Drag the zip file onto the page. Netlify gives you the web address.'));
  d.replaceChildren(el('div', { className: 'side' }, closeButton(() => d.close()), el('h2', {}, 'Publish'), el('p', {}, n ? `${many(n, 'change')} will go into this version.` : 'There are no new changes, but you can make the website file again.'), el('p', { className: 'note' }, mine ? 'In this demonstration your gallery doesn’t get its own web address yet. Instead, this makes the finished gallery as one file that you can put online.' : 'This makes a complete copy of the gallery as one file, ready to put online. The admin area stays here and is not part of the website.'), bar, msg, el('div', { className: 'acts top' }, go), next)); d.showModal();
}
$('publish').onclick = openPublish;

// ------------------------------------------------------------------ account
let account = null, sure = false;
function drawAccount() {
  const msg = message(), s = getSite(), l = order().map(getPiece), size = M.used(), rows = [['Rooms', String(added().length)], ['Pictures', String(l.filter(p => !p.video).length)], ['Videos', String(l.filter(p => p.video).length)], ['For sale', String(l.filter(p => p.price > 0).length)], ['Space used', size > MB ? (size / MB).toFixed(1) + ' MB' : Math.round(size / 1024) + ' KB']];
  const f = el('form', { className: 'card2' }, field('c-name', 'Your name', account.name, { attr: { autocomplete: 'name' } }), field('c-mail', 'Email', account.email, { type: 'email', hint: 'Kept in this browser. Nothing is sent to it.', attr: { autocomplete: 'email' } }), msg, el('div', { className: 'acts' }, el('button', { className: 'btn', type: 'submit' }, 'Save')));
  f.onsubmit = async e => { e.preventDefault(); if (!val('c-name')) return say(msg, 'Add your name.', true); const a = { ...account, name: val('c-name'), email: val('c-mail') }; try { await M.saveAccount(a); account = a; document.activeElement.blur(); $('panel').dataset.at = ''; drawTop(); drawStudio(); say($('panel').querySelector('.card2 .msg'), 'Saved.'); } catch (err) { say(msg, 'That didn’t save. ' + (err?.message || ''), true); } };
  const drop = el('button', { className: 'btn lite' + (sure ? ' warn' : ''), type: 'button', onclick: async () => { if (!sure) { sure = true; $('panel').dataset.at = ''; return drawStudio(); } sure = false; await M.wipe(); account = null; await useMine(false); location.hash = 'join'; } }, sure ? 'Yes, delete everything' : 'Delete account');
  return [head('Account'), el('div', { className: 'acct' }, el('div', {}, el('h3', {}, 'Your details'), f),
    el('div', {}, el('h3', {}, s.name), el('dl', { className: 'facts' }, rows.map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b)))), el('h3', {}, 'Plan'), el('div', { className: 'card2' }, el('p', {}, el('b', {}, 'Demonstration')), el('p', { className: 'note' }, 'Free. Your account and everything you add are kept in this browser, on this device. Clearing the browser’s data removes them.')),
      el('div', { className: 'acts' }, el('button', { className: 'btn lite', type: 'button', onclick: async () => { await M.saveAccount({ ...account, out: true }); account.out = true; await useMine(false); location.hash = 'join'; } }, 'Sign out'), drop), sure && el('p', { className: 'note' }, 'This removes your account, rooms and uploads for good.')))];
}
function drawJoin() {
  const back = account?.out, msg = message(), panel = $('joinForm');
  if (back) { panel.replaceChildren(el('h2', {}, `Welcome back, ${account.name.split(' ')[0]}`), el('p', {}, 'Your gallery is just as you left it.'), el('button', { className: 'btn', type: 'button', onclick: async () => { account.out = false; await M.saveAccount(account); await useMine(true); location.hash = 'admin'; } }, 'Sign in'), el('p', { className: 'note' }, 'To start over with a new account, sign in and choose Delete account.')); return; }
  const use = choice('j-use', 'show', [['show', 'Show my work', 'A portfolio to walk through'], ['sell', 'Show and sell it', 'Add prices where you want them']]);
  const f = el('form', { noValidate: true }, field('j-name', 'Your name', '', { attr: { autocomplete: 'name', required: '' } }), field('j-mail', 'Email', '', { type: 'email', attr: { autocomplete: 'email' } }), field('j-museum', 'Name your museum', '', { hint: 'You can change it later.', attr: { autocomplete: 'off' } }), el('div', { className: 'stack' }, el('p', { className: 'lab' }, 'What is it for?'), use), msg, el('button', { className: 'btn', type: 'submit' }, 'Create account'),
    el('p', { className: 'note' }, M.isKept() ? 'This is a demonstration, so there’s no password. What you enter and upload stays in this browser and isn’t sent anywhere.' : 'This is a demonstration. This browser is blocking storage, so your gallery will last until you close the page.'));
  f.onsubmit = async e => {
    e.preventDefault(); const name = val('j-name'), mail = val('j-mail'); if (!name) { $('j-name').focus(); return say(msg, 'Add your name.', true); } if (!/^\S+@\S+\.\S+$/.test(mail)) { $('j-mail').focus(); return say(msg, 'Add an email address. Any address works in this demonstration.', true); }
    const a = { name, email: mail, at: new Date().toISOString() }, m = { pieces: {}, rooms: {}, site: { own: true, style: 'modern', name: val('j-museum') || `${name.split(' ')[0]}’s gallery`, tagline: '', sells: use.value() === 'sell', brochures: false } };
    try { await M.saveAccount(a); await M.saveMuseum(m); account = a; own1.over = m; own1.live = null; await useMine(true); location.hash = 'admin'; } catch (err) { say(msg, 'That didn’t work. ' + (err?.message || 'Try again.'), true); }
  };
  panel.replaceChildren(el('h2', {}, 'Create your account'), f);
}

// ------------------------------------------------------------------ whose gallery is showing
const sample = { over: null, live: null, db: null, store: null, editing: false }, own1 = { over: null, live: null };
const localDb = { doc: path => { const [k, id] = path.split('/'); const write = async (v, was) => { try { await M.saveMuseum(own1.over); } catch (e) { put(was); throw e; } M.tidy(own1.over, own1.live).catch(() => {}); }, put = v => { if (k === 'site') own1.over.site = v; else if (v === undefined) delete own1.over[k][id]; else own1.over[k][id] = v; }, was = k === 'site' ? own1.over?.site : own1.over?.[k]?.[id];
  return { async set(v) { if (k === 'live') { own1.live = JSON.parse(v.json); return M.saveLive(own1.live); } put(v); await write(v, was); }, async delete() { put(undefined); await write(undefined, was); } }; } };
async function useMine(on) {
  if (!mine) Object.assign(sample, { over, live, db, store, editing });
  mine = on; W?.stop();
  if (on) { over = own1.over; live = own1.live; db = localDb; store = M.addFile; editing = true; } else ({ over, live, db, store, editing } = sample);
  room = null; tab = 'rooms'; filter = 'All'; last = -1; if ($('editor').open) $('editor').close(); $('panel').dataset.at = '';
  await build(); saveBag(); drawTop();
}
// Header: two clear ways to see the gallery, then the person's own things.
function drawTop() {
  const dash = editing, join = !site0 && (!account || account.out), s = getSite();
  $('admin').hidden = !dash; $('admin').textContent = mine ? 'My admin' : 'Admin'; $('joinBtn').hidden = !join; $('joinBtn').textContent = account?.out ? 'Sign in' : 'Create account'; $('acctBtn').hidden = !(account && !account.out);
  if (account) { $('acctBtn').firstElementChild.textContent = account.name.trim().split(/\s+/).map(q => q[0]).slice(0, 2).join('').toUpperCase(); $('acctBtn').title = account.name; }
  $('bagBtn').hidden = !order().some(i => getPiece(i).price > 0) || ['studio', 'join'].includes(view);
  $('swap').hidden = !(account && !account.out) || view === 'join'; $('swapT').textContent = mine ? `This is your gallery, ${s.name}.` : 'This is the sample gallery.'; $('swapB').textContent = mine ? 'See the sample' : 'Back to my gallery';
  document.querySelectorAll('[data-sample]').forEach(e => { e.hidden = own(); }); $('promo').hidden = !join;
  for (const [id, v] of [['navWalk', 'walk'], ['navGrid', 'collection'], ['admin', 'studio']]) view === v && !(id === 'admin' && tab === 'account') ? $(id).setAttribute('aria-current', 'page') : $(id).removeAttribute('aria-current');
  tab === 'account' && view === 'studio' ? $('acctBtn').setAttribute('aria-current', 'page') : $('acctBtn').removeAttribute('aria-current');
}
$('swapB').onclick = async () => { const was = view; await useMine(!mine); if (was === 'studio') location.hash = editing ? 'admin' : 'home'; else if (was === 'walk') enter(); if ($('detail').open) $('detail').close(); route(); };

async function connect() {
  if (!window.claude?.use) return;
  const [cdb, assets, dl] = await Promise.all(['db', 'assets', 'downloads'].map(k => window.claude.use(k))); downloads = dl; if (!cdb) return;
  copies = await fetch('films/list.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
  let first; const begun = new Promise(r => { first = r; });
  const draft = { pieces: {}, rooms: {}, site: {} };
  const redraw = async () => { if (mine) return; await build(); W?.refresh(); if (view === 'studio' && !$('editor').open && !document.activeElement?.closest('#studio form')) drawStudio(); };
  let soon = 0; const later = () => { clearTimeout(soon); soon = setTimeout(redraw, 60); };
  const parse = q => { try { const v = JSON.parse(q.data().json); return { ...blank(), ...v }; } catch { return null; } };
  const set = o => { Object.assign(sample, o); if (!mine) ({ over, live, db, store, editing } = sample); };
  if (assets) {
    set({ over: draft, db: cdb, editing: true, live: null, store: async f => '/_blob/' + (await assets.upload(f)).id });
    for (const k of ['pieces', 'rooms']) cdb.collection(k).onSnapshot(s => { const v = {}; for (const q of s.docs) if (Object.keys(q.data()).length) v[q.id] = { ...q.data() }; if (flat(v) !== flat(draft[k])) { draft[k] = v; later(); } }, () => {});
    cdb.collection('site').onSnapshot(s => { const q = s.docs.find(x => x.id === 'main'), v = q ? { ...q.data() } : {}; if (flat(v) !== flat(draft.site)) { draft.site = v; later(); } first(); }, () => first());
    cdb.collection('live').onSnapshot(s => { const q = s.docs.find(x => x.id === 'current'); set({ live: q ? parse(q) : null }); if (view === 'studio' && !$('editor').open) later(); }, () => {});
    await begun;
  } else await new Promise(r => { cdb.collection('live').onSnapshot(s => { const q = s.docs.find(x => x.id === 'current'), v = q && parse(q); if (v) { set({ over: v }); later(); } r(); }, r); });
}

// ------------------------------------------------------------------ the walk
let startRoom = null, startPiece = null, tour = null, loading = null, last = -1;
const hint = () => $('hint').classList.add('off');
// Press a sphere: the work opens at once, and behind it you are placed right in front of the wall.
function show(id) { hint(); last = order().indexOf(id); sel = id; W.hush(true); openDetail(id, true); setTimeout(() => { if (sel === id) W.stand(id); }, 420); }
function leave() { sel = null; W?.hush(false); if (tour) { clearTimeout(tour.t); tour.t = setTimeout(() => go(1, true), 700); } }
function select(id, onTour) { if (!onTour) stopTour(); if ($('detail').open) $('detail').close(); hint(); last = order().indexOf(id); W.visit(id, () => { show(id); if (tour) { clearTimeout(tour.t); tour.t = setTimeout(() => $('detail').close(), getPiece(id).video ? 14000 : 10000); } }); }
function go(n, onTour) { const l = order(); if (!l.length) return stopTour(); last = (last + n + l.length) % l.length; select(l[last], onTour); }
function stopTour() { if (!tour) return; clearTimeout(tour.t); tour = null; $('play').ariaPressed = 'false'; $('play').textContent = 'Guided tour'; }
$('play').onclick = () => { if (tour) return stopTour(); tour = {}; $('play').ariaPressed = 'true'; $('play').textContent = 'Stop tour'; go(1, true); };
$('next').onclick = () => go(1); $('prev').onclick = () => last < 0 ? go(0) : go(-1);
$('mapT').onclick = () => $('mapT').ariaExpanded = String(!$('mapT').parentNode.classList.toggle('shut'));
if (innerWidth < 760) $('mapT').click();
function onRoom(r) { $('where').textContent = getRoom(r).name; mini?.mark(r); }
const shape = () => (mine ? 'mine|' : '') + style() + '|' + added().map(r => r.id).join();
let built = '';
async function enter() {
  if (W && built !== shape()) { const c = $('view'); W.dispose(); W = window.WALK = null; c.replaceWith(c.cloneNode()); loading = null; $('load').classList.remove('done'); }
  if (!W) {
    if (!loading) { built = shape(); $('loadP').hidden = false; $('loadT').textContent = 'Opening the doors'; const mine = built; loading = import('./walk.js').then(m => m.createWalk({
      canvas: $('view'), hud: $('hud'), getPiece, getRoom, getSite, style: style(), added: added(), own: own(), onRoom, isSelected: () => !!sel, onSelect: id => { stopTour(); show(id); }, onMove: () => { hint(); stopTour(); }, onBrochure: getBrochure,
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
    W.refresh(); document.querySelector('.tour').hidden = !order().length;
  }
  if (view !== 'walk') return;
  onRoom(W.room); W.start(); $('load').classList.add('done'); $('view').focus({ preventScroll: true });
  if (startPiece) select(startPiece); else if (startRoom && scene.rooms[startRoom]) W.jump(startRoom);
  startPiece = startRoom = null;
}
let ticking = 0;

// ------------------------------------------------------------------ routes
// #home, #collection, #work-<id>, #walk, #join, #admin, #admin-museum, #admin-brochures, #admin-room-<id>, #account
function route() {
  let h = location.hash.slice(1); if (h === 'studio') h = 'admin';
  if (site0 && /^(join|admin|account)/.test(h)) h = '';
  if ((/^admin/.test(h) && !editing) || (h === 'account' && !mine)) h = 'join';
  if (h === 'join' && mine) h = 'admin';
  const w = h.startsWith('work-') && getPiece(h.slice(5)) ? h.slice(5) : null, v = h === 'walk' ? 'walk' : h === 'join' ? 'join' : /^(admin|account)/.test(h) ? 'studio' : h === 'collection' || w ? 'collection' : 'home', was = view + tab + room;
  if (v === 'studio') { const id = /^admin-room-(.+)/.exec(h)?.[1]; room = id && roomIds().includes(id) ? id : null; tab = h === 'account' ? 'account' : h === 'admin-museum' ? 'museum' : h === 'admin-brochures' ? 'brochures' : 'rooms'; confirmRoom = null; sure = false; }
  view = v; document.body.dataset.view = v; for (const k of ['home', 'collection', 'walk', 'join', 'studio']) $(k).hidden = k !== v;
  if (v !== 'walk') { stopTour(); W?.stop(); }
  if (was !== v + tab + room) scrollTo(0, 0);
  if (v !== 'studio' && $('editor').open) $('editor').close();
  if (w) openDetail(w); else if ($('detail').open) $('detail').close();
  drawTop(); fit(); if (v === 'walk') enter(); if (v === 'studio') drawStudio(); if (v === 'join') drawJoin();
}
addEventListener('hashchange', route);
// The walkthrough starts right under the header, however tall the header is.
const fit = () => document.documentElement.style.setProperty('--top', $('top').offsetHeight + 'px'); new ResizeObserver(fit).observe($('top'));
// The plan and the pictures follow the chosen style and the added rooms.
async function build() {
  const f = `a/${style()}/scene.json`; if (base?.from !== f) { const b = await fetch(f).then(r => r.json()); b.from = f; base = b; }
  scene = expand(base, added(), own()); bigPlan = plan(r => { startRoom = r; location.hash = 'walk'; }); $('plan').replaceChildren(bigPlan);
  drawText(); drawGrid(); drawTop(); if (view === 'walk' && W && built !== shape()) enter();
}
saveBag();
const ready = connect().catch(e => console.error(e));
// On a gallery's own website the published version is a file next to the page, and there is no sign-up there.
if (!window.claude?.use) await fetch('site.json').then(r => r.ok ? r.json() : null).then(async v => { if (!v?.published) return; site0 = await fetch('published.json').then(r => r.json()); over = { ...blank(), ...site0 }; }).catch(() => {});
// Wait a moment for the saved gallery, so the default one doesn’t flash by first.
else await Promise.race([ready, new Promise(r => setTimeout(r, 4000))]);
if (!site0) { const m = await M.load().catch(() => ({})); account = m.account || null; own1.over = m.museum || null; own1.live = m.live || null; if (account && !own1.over) account = null; }
if (account && !account.out) await useMine(true); else await build();
saveBag(); route(); ready.then(() => { if (/^#(studio|admin)/.test(location.hash) && view !== 'studio') route(); });
