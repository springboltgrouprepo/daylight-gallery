// Makes the brochure visitors download at the front desk: a PDF of the rooms and works, built in the browser.
const W = 595, H = 842, M = 48, ENC = { '’': 146, '‘': 145, '“': 147, '”': 148, '–': 150, '—': 151, '…': 133, '•': 149, '€': 128 };
const F = { r: '400 100px Helvetica, Arial, "Liberation Sans", sans-serif', b: '700 100px Helvetica, Arial, "Liberation Sans", sans-serif' };
const pen = document.createElement('canvas').getContext('2d');
const wide = (t, f, s) => { pen.font = F[f]; return pen.measureText(t).width * s / 100; };
const code = t => { let o = ''; for (const c of String(t).normalize('NFC')) { const n = ENC[c] || c.charCodeAt(0); o += n > 255 ? '?' : c === '(' || c === ')' || c === '\\' ? '\\' + c : n > 126 ? '\\' + n.toString(8) : c; } return o; };
function wrap(t, f, s, w) { const out = []; let l = ''; for (const q of String(t || '').split(/\s+/)) { const k = l ? l + ' ' + q : q; if (wide(k, f, s) > w && l) { out.push(l); l = q; } else l = k; } if (l) out.push(l); return out; }
async function picture(src, max = 1100) {
  if (!src) return null;
  try {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src; await im.decode(); const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); const b = atob(c.toDataURL('image/jpeg', .84).split(',')[1]), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return { a, w: c.width, h: c.height };
  } catch { return null; }
}
export async function makeBrochure({ site, hero, rooms }) {
  const imgs = [], pages = []; let p, y;
  const page = () => { p = { o: '', im: new Set() }; pages.push(p); y = H - M; };
  const text = (t, x, yy, s, f = 'r', c = '0.106 0.102 0.094') => { p.o += `BT /${f} ${s} Tf ${c} rg ${x.toFixed(1)} ${yy.toFixed(1)} Td (${code(t)}) Tj ET\n`; };
  const image = (i, x, yy, w, h) => { let n = imgs.indexOf(i); if (n < 0) n = imgs.push(i) - 1; p.im.add(n); const k = Math.max(w / i.w, h / i.h), dw = i.w * k, dh = i.h * k; p.o += `q ${x} ${yy.toFixed(1)} ${w} ${h.toFixed(1)} re W n ${dw.toFixed(1)} 0 0 ${dh.toFixed(1)} ${(x + (w - dw) / 2).toFixed(1)} ${(yy + (h - dh) / 2).toFixed(1)} cm /I${n} Do Q\n`; };
  const mute = '0.38 0.37 0.34';
  page(); const h = await picture(hero, 1600); if (h) image(h, 0, 330, W, H - 330);
  let s = 84; while (wide(site.name, 'b', s) > W - 2 * M && s > 20) s -= 2; text(site.name, M - 3, 226, s, 'b'); wrap(site.tagline, 'r', 16, W - 2 * M).slice(0, 3).forEach((l, i) => text(l, M, 186 - i * 22, 16)); text(rooms.map(r => r.name).join('   '), M, 52, 10, 'r', mute);
  for (const r of rooms) {
    if (!r.works.length) continue; page(); const i = await picture(r.img); if (i) { image(i, 0, H - 200, W, 200); y = H - 200 - 52; }
    text(r.name, M - 1, y, 34, 'b'); y -= 26; for (const l of wrap(r.blurb, 'r', 12, W - 2 * M)) { text(l, M, y, 12); y -= 17; } y -= 14;
    for (const w of r.works) {
      const lines = wrap(w.text, 'r', 10, W - 2 * M - 150), tall = Math.max(118, 40 + lines.length * 14); if (y - tall < M) { page(); }
      const im = await picture(w.image, 520); if (im) { const k = Math.min(130 / im.w, 104 / im.h); image(im, M, y - im.h * k, im.w * k, im.h * k); }
      text(w.title || 'Untitled', M + 150, y - 11, 13, 'b'); text([w.medium, w.size, w.price > 0 ? '$' + w.price : ''].filter(Boolean).join(', '), M + 150, y - 27, 9.5, 'r', mute); lines.forEach((l, i) => text(l, M + 150, y - 45 - i * 14, 10)); y -= tall + 16;
    }
  }
  // ---- write the file
  const enc = new TextEncoder(), out = [], at = []; let len = 0; const put = b => { const a = typeof b === 'string' ? enc.encode(b) : b; out.push(a); len += a.length; }, obj = (n, f) => { at[n] = len; put(`${n} 0 obj\n`); f(); put('\nendobj\n'); };
  put('%PDF-1.4\n'); const P0 = 5 + imgs.length;
  obj(1, () => put('<</Type/Catalog/Pages 2 0 R>>')); obj(2, () => put(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => P0 + i * 2 + ' 0 R').join(' ')}]>>`));
  obj(3, () => put('<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>')); obj(4, () => put('<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>'));
  imgs.forEach((i, n) => obj(5 + n, () => { put(`<</Type/XObject/Subtype/Image/Width ${i.w}/Height ${i.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${i.a.length}>>stream\n`); put(i.a); put('\nendstream'); }));
  pages.forEach((g, i) => { obj(P0 + i * 2, () => put(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</r 3 0 R/b 4 0 R>>/XObject<<${[...g.im].map(n => `/I${n} ${5 + n} 0 R`).join('')}>>>>/Contents ${P0 + i * 2 + 1} 0 R>>`)); obj(P0 + i * 2 + 1, () => put(`<</Length ${enc.encode(g.o).length}>>stream\n${g.o}endstream`)); });
  const x = len, n = at.length; put(`xref\n0 ${n}\n0000000000 65535 f \n${at.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${n}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(out, { type: 'application/pdf' });
}
