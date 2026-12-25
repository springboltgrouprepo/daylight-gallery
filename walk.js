// The walkthrough. The building was modeled and lit in Blender: each room has a baked light map
// (lm_*.jpg), a reflection probe (env_*.png, light stored as RGBE) and a mesh (mesh_*.json), one set per gallery style,
// in a/<style>/. This file puts them together,
// hangs the work from content.js on the walls, and handles moving around.
import * as THREE from 'three';
import { expand } from './layout.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V3 = THREE.Vector3, EYE = 1.62, PI = Math.PI;
const FONT = '"Familjen Grotesk", "Helvetica Neue", Arial, sans-serif';
const b2t = p => new V3(p[0], p[2], -p[1]);           // Blender is z-up, three.js is y-up
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const KD = 8;                                          // range of the light stored on sculptures

export async function createWalk({ canvas, hud, getPiece, getRoom, getSite, style, added, own, onProgress, onSelect, onRoom, onMove, isSelected, onBrochure }) {
  // ---------------------------------------------------------------- loading
  const base = `a/${style}/`, plan0 = await fetch(base + 'scene.json').then(r => r.json()), S = expand(plan0, added, own);
  const ids = own ? ['at', 'ex'] : ['at', 'hn', 'ls', 'bh', 'ag', ...(added.length ? ['ex'] : [])], LOOK = S.look;
  const pics = [...new Set(Object.values(S.mats).flatMap(m => [m.t, m.rt, m.nt]).filter(Boolean))].filter(f => !/^[shalf]\d\.jpg$/.test(f));
  const files = [...pics.map(f => 'a/' + f), ...ids.flatMap(r => [`${base}mesh_${r}.json`, `${base}lm_${r}.jpg`, `${base}env_${r}.png`])];
  const sizes = await fetch('a/sizes.json').then(r => r.json());
  const total = files.reduce((s, f) => s + (sizes[f] || 1e5), 0);
  let got = 0;
  const raw = {};
  await Promise.all(files.map(async f => {
    const res = await fetch(f);
    if (!res.ok) throw new Error(`Could not load ${f}`);
    if (!res.body) { raw[f] = await res.arrayBuffer(); got += raw[f].byteLength; onProgress(got / total); return; }
    const rd = res.body.getReader(), parts = [];
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onProgress(Math.min(.99, got / total)); }
    raw[f] = await new Blob(parts).arrayBuffer();
  }));
  const json = f => JSON.parse(new TextDecoder().decode(raw[f]));

  // ---------------------------------------------------------------- renderer
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.CustomToneMapping;
  // A soft film curve: whites roll off instead of clipping, colors stay true.
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
    `vec3 CustomToneMapping( vec3 c ) { c *= toneMappingExposure; float p = max( c.r, max( c.g, c.b ) ); float k = p < .55 ? p : .55 + .45 * ( 1. - exp( -( p - .55 ) / .45 ) );
      c *= k / max( p, 1e-5 ); c = mix( c, vec3( k ), .55 * smoothstep( 1., 4., p ) ); return pow( c, vec3( 1.06 ) ); }`);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xffffff);
  const camera = new THREE.PerspectiveCamera(58, 1, .05, 90);
  camera.rotation.order = 'YXZ';
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  // Each style is exposed so its walls read the way they would to an adjusted eye.
  const AIM = { modern: { at: .82, hn: .90, ls: .76, ag: .90, bh: .46, ex: .90 }, grand: { at: .68, hn: .92, ls: .74, ag: .74, bh: .42, ex: .8 }, foundry: { at: .86, hn: .70, ls: .78, ag: .70, bh: .40, ex: .82 }, retro: { at: .76, hn: .74, ls: .72, ag: .76, bh: .40, ex: .74 } }[style];
  const LM = {}, EXB = {}; for (const r in S.lm) { LM[r] = S.lm[r].k; EXB[r] = AIM[r] / S.lm[r].med; }
  const EXPO = Object.fromEntries(Object.entries(S.rooms).map(([id, R]) => [id, EXB[R.base]]));

  const bitmap = async f => createImageBitmap(new Blob([raw[f]]), { colorSpaceConversion: 'none' });
  async function tex(f, { srgb = false, repeat = false, aniso = 1, mips = true } = {}) {
    const t = new THREE.Texture(await bitmap(f));
    t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.min(aniso, maxAniso);
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (!mips) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    t.needsUpdate = true; return t;
  }
  const T = {};
  await Promise.all(pics.map(async f => { T[f] = await tex('a/' + f, { srgb: !/_[nr]\.jpg$/.test(f), repeat: true, aniso: 8 }); }));
  const pm = new THREE.PMREMGenerator(renderer), ENV = {}, LT = {};
  await Promise.all(ids.map(async r => {
    LT[r] = await tex(`${base}lm_${r}.jpg`, { mips: false }); LT[r].channel = 1;
    // Top half of the picture: color. Bottom half: the exponent that makes it high dynamic range.
    const b = await bitmap(`${base}env_${r}.png`), eh = b.height / 2, cv = document.createElement('canvas'); cv.width = b.width; cv.height = b.height;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(b, 0, 0); const px = cx.getImageData(0, 0, b.width, b.height).data, n = b.width * eh, out = new Uint16Array(n * 4), hf = THREE.DataUtils.toHalfFloat;
    for (let i = 0; i < n; i++) { const e = px[(n + i) * 4], k = e ? 2 ** (e - 136) : 0; for (let c = 0; c < 3; c++) out[i * 4 + c] = hf(Math.min(6e4, px[i * 4 + c] * k)); out[i * 4 + 3] = 15360; }
    const h = new THREE.DataTexture(out, b.width, eh, THREE.RGBAFormat, THREE.HalfFloatType);
    h.mapping = THREE.EquirectangularReflectionMapping; h.minFilter = h.magFilter = THREE.LinearFilter; h.flipY = true; h.needsUpdate = true;
    ENV[r] = pm.fromEquirectangular(h).texture; h.dispose();
  }));

  // ---------------------------------------------------------------- floor reflections
  const refl = { rt: new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 2 }), cam: new THREE.PerspectiveCamera(), m: { value: new THREE.Matrix4() }, on: { value: 1 }, floors: [] };
  const flip = new THREE.Matrix4().makeScale(1, -1, 1);
  function renderReflection() {
    const c = refl.cam;
    camera.updateMatrixWorld();
    // Mirror the camera in the floor, then mirror its own x axis so triangles keep their winding.
    c.matrixAutoUpdate = false;
    c.matrix.copy(flip).multiply(camera.matrixWorld).multiply(new THREE.Matrix4().makeScale(1, -1, 1));
    c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.matrixWorldAutoUpdate = false;
    // Flipping the camera's y axis turns the picture upside down, so the projection is flipped back when sampling.
    c.projectionMatrix.copy(camera.projectionMatrix); c.projectionMatrix.elements[9] *= -1; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    refl.m.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    refl.floors.forEach(f => f.visible = false);
    renderer.setRenderTarget(refl.rt); renderer.render(scene, c); renderer.setRenderTarget(null);
    refl.floors.forEach(f => f.visible = true);
  }

  // ---------------------------------------------------------------- materials
  const col = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
  const FLOOR = { stone: .5, oak: .5, check: .4, herr: .5, conc: .5, terr: .2 }, BUMP = { brick: .9, brickw: .7, w_at: .6 };
  const box = r => { const R = S.rooms[r]; return { a: new V3(R.x0, 0, -R.y1), b: new V3(R.x1, R.h, -R.y0) }; };
  const PROBE = { ls: [16, 9.6, 1.7], at: [0, 5.5, 2.4], ag: [-12, 22.2, 1.5], hn: [-14, 9, 1.8], bh: [12, 22.6, 1.7], ex: [-15.6, 34, 1.8] };
  const baseOf = r => S.rooms[r].base;
  const mats = {};
  function material(r, name, lit) {
    const key = r + name + lit; if (mats[key]) return mats[key];
    const q = S.mats[name] || S.mats.white, floor = FLOOR[name], d = { color: name === 'oak' ? col(.93, .97, 1.07) : col(...q.c), roughness: q.rt ? 1 : q.r, metalness: q.m };
    if (name === 'ceil') d.side = THREE.DoubleSide;
    for (const [k, f] of [['map', q.t], ['normalMap', q.nt], ['roughnessMap', q.rt]]) if (f && T[f]) { const t = T[f].clone(); t.repeat.set(1 / q.s, 1 / q.s); t.needsUpdate = true; d[k] = t; }
    const m = new THREE.MeshStandardMaterial(d), b = baseOf(r);
    m.envMap = ENV[b]; m.dithering = true;
    if (lit === 'map') { m.lightMap = LT[b]; m.lightMapIntensity = LM[b] * PI; } else m.vertexColors = true;
    if (d.normalMap) m.normalScale.setScalar(floor || BUMP[name] || .5);
    patch(m, r, lit, floor); return mats[key] = m;
  }
  function patch(m, r, lit, floor, extra) {
    const B = box(r), R = S.rooms[r], P = b2t([PROBE[R.base][0] * (R.m || 1) + R.x, PROBE[R.base][1] + R.y, PROBE[R.base][2]]);
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { bA: { value: B.a }, bB: { value: B.b }, bP: { value: P }, tR: { value: refl.rt.texture }, mR: refl.m, rOn: refl.on }, extra?.uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = ( modelMatrix * vec4( transformed, 1. ) ).xyz;');
      let f = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; uniform vec3 bA, bB, bP; uniform sampler2D tR; uniform mat4 mR; uniform float rOn; ${extra?.pars || ''}`);
      f = f.replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );\n\n\t\t\tvec4', `reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
          { vec3 q = max( ( bA - vW ) / reflectVec, ( bB - vW ) / reflectVec ); float k = max( min( min( q.x, q.y ), q.z ), 0. ); reflectVec = vW + reflectVec * k - bP; }
          vec4`));
      let L = THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', lit === 'map' ? '' : `irradiance += vColor.rgb * ${(KD * PI).toFixed(4)};`)
        .replace('lightMapTexel.rgb * lightMapIntensity', 'lightMapTexel.rgb * lightMapTexel.rgb * lightMapIntensity');
      if (floor) L = L.replace('radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `
          vec4 rp = mR * vec4( vW, 1. ); vec2 ru = rp.xy / rp.w; vec3 wn = inverseTransformDirection( geometryNormal, viewMatrix ); ru += wn.xz * .035;
          float ro = material.roughness, ld = ro * 9.; vec2 st = vec2( .006, .016 ) * ( ro * 3. );
          vec3 rc = textureLod( tR, ru, ld ).rgb * .3 + ( textureLod( tR, ru + st * vec2( .7, 1. ), ld ).rgb + textureLod( tR, ru - st * vec2( .7, 1. ), ld ).rgb + textureLod( tR, ru + st * vec2( -1., .5 ), ld ).rgb + textureLod( tR, ru - st * vec2( -1., .5 ), ld ).rgb ) * .175;
          radiance += mix( getIBLRadiance( geometryViewDir, geometryNormal, ro ), rc, rOn );`);
      f = f.replace('#include <lights_fragment_maps>', L);
      if (lit !== 'map') f = f.replace('#include <color_fragment>', '');
      if (extra?.map) f = f.replace('#include <map_fragment>', extra.map);
      // Light that would reflect from behind a dark corner is held back by how little light the spot receives.
      f = f.replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectSpecular *= clamp( dot( irradiance, vec3( .3 ) ) * 1.1 + .12, 0., 1. );');
      s.fragmentShader = f;
    };
    m.customProgramCacheKey = () => [lit, floor ? 1 : 0].join();
  }
  const GLOW = { modern: { sky_at: 2.7, sky_hn: 2.3, sky_ls: 1.4, sky_ag: 1.9, sky_ex: 2.3 } }[style] || {}, LIT = { facade: 1.7, skyback: 3.2, glow: 2.4, cove: 2.2, sky_bh: 0 };
  const emissive = n => { const q = S.mats[n], k = GLOW[n] ?? LIT[n] ?? Math.max(1.5, Math.min(2.5, q.e * .7)); return new THREE.MeshBasicMaterial({ color: col(q.c[0] * k, q.c[1] * k, q.c[2] * k) }); };

  // ---------------------------------------------------------------- artwork
  // Every work is framed here to fit its own picture, whatever shape it is. It takes its light from the
  // stretch of wall behind it.
  const slots = {};               // id -> { slot, group, w, h, video, key }
  const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.filter = 'blur(9px)'; g.fillStyle = '#000'; g.fillRect(24, 24, 80, 80); const t = new THREE.CanvasTexture(c); return t; })();
  const onWall = (s, geo) => { const p = geo.attributes.position, u = new Float32Array(p.count * 2), M = s.lm; for (let i = 0; i < p.count; i++) for (const k of [0, 1]) u[i * 2 + k] = M ? M[k][0] * p.getX(i) + M[k][1] * p.getY(i) + M[k][2] : .5; geo.setAttribute('uv1', new THREE.BufferAttribute(u, 2)); return geo; };
  function litMat(r, o) { const b = baseOf(r), m = new THREE.MeshStandardMaterial({ envMap: ENV[b], lightMap: LT[b], lightMapIntensity: LM[b] * PI, dithering: true, ...o }); patch(m, r, 'map', false); return m; }
  const holder = s => { const g = new THREE.Group(); g.position.copy(b2t(s.pos)); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(b2t(s.t), new V3(0, 1, 0), b2t(s.n))); scene.add(g); return g; };
  for (const s of S.slots) slots[s.id] = { id: s.id, slot: s, room: s.room, group: holder(s), w: s.w, h: s.h, video: null, parts: [] };
  function strip(o) { for (const m of o.parts) { o.group.remove(m); m.geometry.dispose(); m.material.map && m.material.map !== soft && m.material.map.dispose(); m.material.dispose(); } o.parts = []; }
  function frameUp(o, map, W0, H0, screen, scale) {
    // Keep the wall area the spot was planned for, then stay inside its limits.
    const s = o.slot, a = W0 / H0, area = s.w * s.h * scale * scale; let h = Math.sqrt(area / a), w = h * a; const k = Math.min(1, s.w * 1.28 / w, s.h * 1.14 / h); w *= k; h *= k; o.w = w; o.h = h; strip(o);
    const add = (geo, mat, z = 0) => { if (z) geo.translate(0, 0, z); const m = new THREE.Mesh(geo, mat); o.group.add(m); o.parts.push(m); return m; };
    const fw = screen ? .03 : LOOK.fw, fd = screen ? .06 : LOOK.fd, d = fd - (screen ? .008 : .016);
    const sh = add(new THREE.PlaneGeometry((w + 2 * fw) * 1.6 + .1, (h + 2 * fw) * 1.6 + .1), new THREE.MeshBasicMaterial({ map: soft, transparent: true, opacity: screen ? .5 : .42, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1 }), .004); sh.position.y = -Math.min(.09, h * .045); sh.renderOrder = 1;
    add(onWall(s, new THREE.PlaneGeometry(w, h).translate(0, 0, d)), screen ? new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.12, 1.12, 1.12) }) : litMat(o.room, { map, roughness: .62, envMapIntensity: .6 }));
    const q = S.mats[screen ? 'black' : LOOK.frame], fm = litMat(o.room, { color: col(...q.c), roughness: q.r, metalness: q.m * .75, map: q.t ? T[q.t] : null });
    const bars = [[0, h / 2 + fw / 2, w + 2 * fw, fw], [0, -h / 2 - fw / 2, w + 2 * fw, fw], [-w / 2 - fw / 2, 0, fw, h], [w / 2 + fw / 2, 0, fw, h]];
    for (const [x, y, bw, bh] of bars) add(onWall(s, new THREE.BoxGeometry(bw, bh, fd).translate(x, y, fd / 2)), fm);
    if (LOOK.fw > .06 && !screen) for (const [x, y, bw, bh] of bars) { const v = bw > bh; add(onWall(s, new THREE.BoxGeometry(v ? bw - fw * .5 : fw * .34, v ? fw * .34 : bh + fw * .5, .02).translate(x * (v ? 1 : 1 + fw * .4 / (w / 2)), y * (v ? 1 + fw * .4 / (h / 2) : 1), fd + .008)), fm); }
    seat(o);
  }
  async function hang(id) {
    const o = slots[id]; if (!o) return;
    const p = getPiece(id), shown = p && !p.hidden && (p.image || p.video), key = shown ? [p.video, p.image, p.poster, p.scale].join('|') : ''; if (o.key === key) return; o.key = key;
    o.hls?.destroy(); o.hls = null; o.playing = false; o.film = null; o.on = false;
    if (o.video) { o.video.pause(); o.video.removeAttribute('src'); o.video.load(); o.video = null; }
    o.shown = !!shown; if (!shown) { strip(o); return; }
    const scale = +p.scale || 1, screen = !!p.video, still = p.image || p.poster;
    const blank = () => { const t = new THREE.DataTexture(new Uint8Array(screen ? [14, 15, 17, 255] : [225, 224, 220, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    if (still) {
      try {
        const im = new Image(); im.crossOrigin = 'anonymous'; im.src = still; await im.decode(); if (o.key !== key) return;
        const max = 2400, k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)); let src = im;
        if (k < 1) { src = document.createElement('canvas'); src.width = im.naturalWidth * k; src.height = im.naturalHeight * k; src.getContext('2d').drawImage(im, 0, 0, src.width, src.height); }
        const t = new THREE.Texture(src); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; t.needsUpdate = true;
        if (!o.playing) frameUp(o, t, im.naturalWidth || 4, im.naturalHeight || 3, screen, scale);
      } catch { if (o.key === key && !o.playing) frameUp(o, blank(), screen ? 16 : 4, screen ? 9 : 3, screen, scale); }
    } else frameUp(o, blank(), 16, 9, screen, scale);
    o.film = p.video || null; if (o.film) runVideos();
  }
  // A film is only fetched once a visitor is near it, so a gallery can hold many of them.
  async function roll(o) {
    if (o.video) { o.hls?.startLoad(); o.video.play().catch(() => {}); return; }
    const url = o.film, key = o.key, scale = +getPiece(o.id)?.scale || 1, v = document.createElement('video'); Object.assign(v, { loop: true, muted: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous' }); o.video = v;
    v.addEventListener('playing', () => {
      if (o.video !== v || o.playing) return; o.playing = true;
      const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; frameUp(o, t, v.videoWidth, v.videoHeight, true, scale);
    });
    if (/\.m3u8(\?|$)/.test(url)) {
      // hls.js plays streams in most browsers; iPhones play them natively.
      const Hls = await import('hls.js').then(m => m.default, () => null); if (o.key !== key || o.video !== v) return;
      if (Hls?.isSupported()) {
        const h = new Hls({ capLevelToPlayerSize: false, maxBufferLength: 12, maxMaxBufferLength: 20 }); o.hls = h;
        // 720p is plenty on a wall. Opening the film plays it at full quality.
        h.on(Hls.Events.MANIFEST_PARSED, () => { let top = 0; h.levels.forEach((l, i) => { if (Math.min(l.width || 1e4, l.height || 1e4) <= 720) top = Math.max(top, i); }); h.autoLevelCapping = top; });
        h.loadSource(url); h.attachMedia(v);
      } else v.src = url;
    } else v.src = url;
    if (o.on) v.play().catch(() => {});
  }
  // The nearest few films in sight play. The rest hold still.
  const PLAYING = 3; let started = false, quiet = false;
  function runVideos() {
    const films = Object.values(slots).filter(o => o.film), near = started && !quiet && !document.hidden ? films.map(o => { const f = front(o.slot, .8); return { o, d: Math.hypot(f.x - cam.x, f.z - cam.z), f }; }).filter(q => q.d < 22 && (q.o.room === state.room || lineOfSight(cam.x, cam.z, q.f.x, q.f.z))).sort((a, b) => a.d - b.d).slice(0, PLAYING).map(q => q.o) : [];
    for (const o of films) { const on = near.includes(o); if (on === o.on && (!on || !o.video?.paused)) continue; o.on = on; if (on) roll(o); else if (o.video) { o.video.pause(); o.hls?.stopLoad(); } }
  }

  // ---------------------------------------------------------------- meshes
  const loader = new GLTFLoader(), PLUG = [-20.2, 41.0];
  function place(root, r, dx, dy, m = 1) {
    root.position.set(dx, 0, -dy); root.scale.x = m; root.updateMatrixWorld(true);
    root.traverse(o => {
      if (!o.isMesh) return;
      const n = o.material.name.replace(/\.\d+$/, ''), dyn = o.geometry.hasAttribute('color') && !o.geometry.hasAttribute('uv1');
      o.matrixAutoUpdate = false; for (let q = o; q; q = q.parent) if (/_plug/.test(q.name)) { o.userData.door = true; o.visible = S.closed.some(c => c.room === r); }
      if (o.userData.door) { o.updateMatrix(); o.matrix.premultiply(new THREE.Matrix4().makeTranslation(0, 0, .105)); o.matrixWorldNeedsUpdate = true; o.updateMatrixWorld(true); }
      if (n.startsWith('cov_')) { o.material = litMat(r, { color: 0xffffff, roughness: .6 }); const c = o; new THREE.ImageLoader().load(getPiece('s1')?.image || 'a/s1.jpg', im => { const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; c.material.map = t; c.material.needsUpdate = true; }); }
      else if (S.mats[n]?.e) o.material = emissive(n);
      else { o.material = material(r, n, dyn ? 'vtx' : 'map'); if (FLOOR[n]) refl.floors.push(o); }
    });
    scene.add(root);
  }
  await Promise.all(ids.map(async r => {
    const s = atob(json(`${base}mesh_${r}.json`).data), bin = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bin[i] = s.charCodeAt(i);
    const g = (await loader.parseAsync(bin.buffer, '')).scene;
    if (r !== 'ex') return place(g, r, 0, 0);
    if (S.shut.length) {
      // Doorways of the entrance hall that lead nowhere yet are closed with the same doors the galleries have.
      const leaf = []; g.updateMatrixWorld(true); g.traverse(o => { if (!o.isMesh) return; for (let q = o; q; q = q.parent) if (/_plug/.test(q.name)) { leaf.push(o); break; } });
      for (const d of S.shut) {
        const T = new THREE.Matrix4().makeTranslation(d.pos[0], 0, -d.pos[1]).multiply(new THREE.Matrix4().makeRotationY(d.turn)).multiply(new THREE.Matrix4().makeScale(d.w / 2.4, d.h / 3.2, 1)).multiply(new THREE.Matrix4().makeTranslation(-PLUG[0], 0, PLUG[1]));
        for (const o of leaf) { const c = new THREE.Mesh(o.geometry, S.mats[o.material.name.replace(/\.\d+$/, '')]?.e ? o.material : material('at', o.material.name.replace(/\.\d+$/, ''), 'vtx')); c.matrixAutoUpdate = false; c.matrix.copy(T).multiply(o.matrixWorld); scene.add(c); }
      }
    }
    // Copy the room first: placing it swaps its materials for lit ones.
    const each = S.copies.map((c, i) => i ? g.clone() : g); S.copies.forEach((c, i) => place(each[i], c.id, c.x, c.y, c.m));
  }));
  for (const k in raw) delete raw[k];

  // ---------------------------------------------------------------- signs
  const signs = [];
  function plane(pos, n, t, w, h, px, draw, opt = {}) {
    const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = maxAniso;
    let geo = opt.geo || new THREE.PlaneGeometry(w, h);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tx, toneMapped: !opt.raw, transparent: !opt.solid, depthWrite: !!opt.solid, polygonOffset: true, polygonOffsetFactor: -2 }));
    if (!opt.geo) { const N = b2t(n), X = b2t(t); m.position.copy(b2t(pos)); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, new V3(0, 1, 0), N)); }
    const s = { mesh: m, redraw() { const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.save(); g.scale(px, px); draw(g, w, h); g.restore(); tx.needsUpdate = true; } };
    scene.add(m); signs.push(s); return s;
  }
  function lines(g, text, w) { const out = []; let l = ''; for (const q of String(text).split(/\s+/)) { const t = l ? l + ' ' + q : q; if (g.measureText(t).width > w && l) { out.push(l); l = q; } else l = t; } if (l) out.push(l); return out; }
  const fitText = (g, t, w, size, weight = 500) => { do { g.font = `${weight} ${size}px ${FONT}`; size *= .96; } while (g.measureText(t).width > w && size > .02); return size; };
  const arrow = (g, x, y, s, a) => { g.save(); g.translate(x, y); g.rotate(a); g.lineWidth = s * .11; g.lineCap = 'butt'; g.beginPath(); g.moveTo(-s / 2, 0); g.lineTo(s / 2 - s * .04, 0); g.moveTo(s * .08, -s * .38); g.lineTo(s * .46, 0); g.lineTo(s * .08, s * .38); g.stroke(); g.restore(); };
  const INK = '#1b1a18', PALE = { retro: ['bh'] }[style] || [];
  const hits = [];               // things that can be pointed at
  // The name of the next room, over each door.
  for (const s of S.signs) {
    plane(s.pos, s.n, s.t, s.w, s.h, 260, (g, w, h) => { g.fillStyle = PALE.includes(baseOf(s.room)) ? '#f6f1e6' : LOOK.ink; const nm = getRoom(s.to).name; const plate = style === 'foundry', z = fitText(g, nm, w - (plate ? .4 : .06), plate ? .29 : .36, 500); if (plate) { const q = nm.trim() ? g.measureText(nm).width + .34 : 0; g.fillStyle = '#131416'; g.fillRect((w - q) / 2, .02, q, h - .04); g.fillStyle = '#ffffff'; } g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nm, w / 2, h / 2 + .01); }, { raw: style === 'foundry' });
    hits.push({ kind: 'go', to: s.to, c: b2t(s.pos), n: b2t(s.n), t: b2t(s.t), w: s.w, h: s.h, room: s.room });
  }
  // The gallery's name on the curved wall of the entrance hall.
  {
    const C = S.curve, w = 5.6, h = 1.7, r = C.r - .012, half = w / 2 / r, seg = 40, pos = [], uv = [], ix = [];
    for (let i = 0; i <= seg; i++) for (const j of [0, 1]) { const a = PI / 2 + half - 2 * half * i / seg; pos.push(...b2t([C.c[0] + r * Math.cos(a), C.c[1] + r * Math.sin(a), 1.2 + j * h]).toArray()); uv.push(i / seg, j); }
    for (let i = 0; i < seg; i++) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix);
    plane(null, null, null, w, h, 380, (g, W, H) => { g.fillStyle = style === 'retro' ? '#fff3de' : LOOK.ink; g.textBaseline = 'middle'; g.textAlign = 'center'; const n = getSite().name; fitText(g, n, W - .1, 1.35, 500); g.fillText(n, W / 2, H / 2); }, { geo, raw: style === 'retro' });
  }
  // The brochures on the front desk.
  const covers = [], offers = () => getSite().brochures !== false;
  const DESK = { x: 4.88, y: .25, z: 1.12 };
  for (const [x, y, z, a] of [[4.75, .24, 1.1175, .05], [5.02, .26, 1.1015, -.03]]) {
    const m = plane([x, y, z], [0, 0, 1], [1, 0, 0], .21, .297, 1400, (g, w, h) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#d93a20'; g.beginPath(); g.arc(w * .5, h * .40, w * .30, 0, 7); g.fill(); g.fillStyle = INK; const n = getSite().name; fitText(g, n, w - .03, .036, 600); g.textAlign = 'center'; g.fillText(n, w / 2, h * .84); }, { solid: true }).mesh;
    m.quaternion.setFromEuler(new THREE.Euler(-PI / 2, 0, a)); covers.push(m);
  }
  hits.push({ kind: 'brochure', c: b2t([DESK.x, DESK.y, DESK.z]), r: .3, room: 'at', get off() { return !offers(); } });
  const redrawSigns = () => { signs.forEach(s => s.redraw()); covers.forEach(m => { m.visible = offers(); }); };

  // ---------------------------------------------------------------- floor plan: where one can stand and see
  const YMAX = Math.max(...Object.values(S.rooms).map(R => R.y1)), CELL = .2, X0 = -23.4, Y0 = -3, NX = 235, NY = Math.ceil((YMAX + 1.2 - Y0) / CELL), walk = new Uint8Array(NX * NY), open = new Uint8Array(NX * NY);
  const at = (x, y) => { const i = Math.floor((x - X0) / CELL), j = Math.floor((y - Y0) / CELL); return i < 0 || j < 0 || i >= NX || j >= NY ? -1 : j * NX + i; };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + (i + .5) * CELL, y = Y0 + (j + .5) * CELL, k = j * NX + i; let w = 0, o = 0;
    for (const R of Object.values(S.rooms)) { if (x > R.x0 + .5 && x < R.x1 - .5 && y > R.y0 + .5 && y < R.y1 - .5) w = 1; if (x > R.x0 && x < R.x1 && y > R.y0 && y < R.y1) o = 1; }
    for (const d of S.doors) { const u = d.ax === 'x' ? y - d.c : x - d.c, v = d.ax === 'x' ? x - d.at : y - d.at; if (Math.abs(v) < .85 && Math.abs(u) < d.w / 2 - .4) w = 1; if (Math.abs(v) < .35 && Math.abs(u) < d.w / 2) o = 1; }
    for (const q of S.obst) if (x > q[0] - .38 && x < q[2] + .38 && y > q[1] - .38 && y < q[3] + .38) w = 0;
    const dx = x - S.curve.c[0], dy = y - S.curve.c[1], rr = Math.hypot(dx, dy); if (rr > S.curve.r - .1 && rr < S.curve.r + .42 && Math.abs(Math.atan2(dx, dy)) < S.curve.an) o = 0;
    walk[k] = w; open[k] = o;
  }
  const canWalk = (x, z) => { const k = at(x, -z); return k >= 0 && walk[k] === 1; };
  function clear(grid, x, z, X, Z) { const d = Math.hypot(X - x, Z - z), n = Math.ceil(d / .1); for (let i = 0; i <= n; i++) { const k = at(lerp(x, X, i / n), -lerp(z, Z, i / n)); if (k < 0 || !grid[k]) return false; } return true; }
  function lineOfSight(x, z, X, Z) { return clear(open, x, z, X, Z); }
  const roomAt = (x, z) => { let best = 'at', bd = 1e9; for (const [r, R] of Object.entries(S.rooms)) { const dx = Math.max(R.x0 - x, 0, x - R.x1), dy = Math.max(R.y0 + z, 0, -z - R.y1), d = dx * dx + dy * dy; if (d < bd) { bd = d; best = r; } } return best; };
  function nearest(x, z, max = 4) { if (canWalk(x, z)) return { x, z }; for (let r = .2; r < max; r += .2) for (let a = 0; a < 16; a++) { const X = x + r * Math.cos(a * PI / 8), Z = z + r * Math.sin(a * PI / 8); if (canWalk(X, Z)) return { x: X, z: Z }; } return null; }
  function route(ax, az, bx, bz) {
    if (clear(walk, ax, az, bx, bz)) return [{ x: bx, z: bz }];
    const s = at(ax, -az), e = at(bx, -bz), g = new Float64Array(NX * NY).fill(1e9), shut = new Uint8Array(NX * NY), from = new Int32Array(NX * NY).fill(-1), heap = [];
    const H = k => Math.hypot(k % NX - e % NX, (k / NX | 0) - (e / NX | 0));
    const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    g[s] = 0; push(s, H(s));
    while (heap.length) {
      const [, k] = pop(); if (k === e) break; if (shut[k]) continue; shut[k] = 1;
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { if (!dx && !dy) continue; const q = k + dy * NX + dx; if (q < 0 || q >= walk.length || !walk[q] || (dx && dy && (!walk[k + dx] || !walk[k + dy * NX]))) continue; const c = g[k] + Math.hypot(dx, dy); if (c < g[q]) { g[q] = c; from[q] = k; push(q, c + H(q)); } }
    }
    if (from[e] < 0) return null;
    const P = []; for (let k = e; k !== -1; k = from[k]) P.push({ x: X0 + (k % NX + .5) * CELL, z: -(Y0 + ((k / NX | 0) + .5) * CELL) }); P.reverse(); P[0] = { x: ax, z: az }; P[P.length - 1] = { x: bx, z: bz };
    const out = []; let i = 0; while (i < P.length - 1) { let j = P.length - 1; while (j > i + 1 && !clear(walk, P[i].x, P[i].z, P[j].x, P[j].z)) j--; out.push(P[j]); i = j; } return out;
  }

  // ---------------------------------------------------------------- moving
  const cam = { x: 0, z: .9, yaw: 0, pitch: .03 }, state = { room: 'at', moving: null, vx: 0, vz: 0 }, keys = {};
  const view = { ox: 0, oy: 0, tx: 0, ty: 0 };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const front = (s, d) => ({ x: s.pos[0] + s.n[0] * d, z: -(s.pos[1] + s.n[1] * d) });
  const size = () => ({ w: canvas.clientWidth || 1, h: canvas.clientHeight || 1 });
  let instant = false;
  function moveTo(x, z, look, done) {
    const q = nearest(x, z); if (!q) return;
    if (still.matches || instant) { cam.x = q.x; cam.z = q.z; if (look) { cam.yaw = look.yaw; cam.pitch = look.pitch; } state.moving = null; done?.(); return; }
    let P = route(cam.x, cam.z, q.x, q.z); if (!P) { cam.x = q.x; cam.z = q.z; if (look) { cam.yaw = look.yaw; cam.pitch = look.pitch; } return; }
    P = [{ x: cam.x, z: cam.z }, ...P]; const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
    const len = L[L.length - 1]; state.moving = { P, L, len, s: 0, v: 0, look, done, free: false, y0: cam.yaw, p0: cam.pitch, t: 0 };
  }
  const along = (m, s) => { s = Math.max(0, Math.min(m.len, s)); let i = 1; while (i < m.L.length - 1 && m.L[i] < s) i++; const k = m.L[i] > m.L[i - 1] ? (s - m.L[i - 1]) / (m.L[i] - m.L[i - 1]) : 1; return { x: lerp(m.P[i - 1].x, m.P[i].x, k), z: lerp(m.P[i - 1].z, m.P[i].z, k) }; };
  const yawTo = (x, z, X, Z) => Math.atan2(-(X - x), -(Z - z));
  // How far back to stand so a work fills the free part of the screen.
  function standBack(w, h) { const { w: W, h: H } = size(), t = Math.tan(camera.fov * PI / 360), fw = 1 - Math.abs(view.tx) * 2, fh = 1 - Math.abs(view.ty) * 2; return Math.max(h / 2 / (t * fh), w / 2 / (t * (W / H) * fw)) * 1.22; }
  function visit(id, done) {
    const s = S.slots.find(q => q.id === id), k = S.sculpt.find(q => q.id === id);
    if (s) {
      const o = slots[id], d = Math.min(Math.max(1.8, standBack(o.w, o.h) * 1.3), 11); let p; for (let q = d; q > 1.2; q -= .3) { p = front(s, q); if (canWalk(p.x, p.z) && lineOfSight(p.x, p.z, ...Object.values(front(s, .15)))) break; }
      // Level and square to the wall, so the work is seen straight on.
      moveTo(p.x, p.z, { yaw: yawTo(0, 0, -s.n[0], s.n[1]), pitch: 0 }, done);
    } else if (k) {
      const px = k.pos[0], pz = -k.pos[1], d = k.view * Math.max(1, Math.min(1.6, .85 / (size().w / size().h * (1 - Math.abs(view.tx) * 2)))); let best = null, bs = 1e9;
      for (let a = 0; a < 24; a++) { const x = px + d * Math.cos(a * PI / 12), z = pz + d * Math.sin(a * PI / 12); if (!canWalk(x, z) || !lineOfSight(x, z, px, pz) || roomAt(x, z) !== k.room) continue; const c = Math.hypot(x - cam.x, z - cam.z) + (k.room === 'ls' && x > px ? 1.5 : 0); if (c < bs) { bs = c; best = { x, z }; } }
      if (!best) best = nearest(px, pz) || { x: px, z: pz + 1 };
      moveTo(best.x, best.z, { yaw: yawTo(best.x, best.z, px, pz), pitch: Math.atan2(k.pos[2] - EYE, Math.hypot(best.x - px, best.z - pz)) }, done);
    }
  }
  const ARR0 = { at: [0, 1.6, 0, 9], hn: [-10.4, 9.4, -20, 11.6], ls: [10.2, 11.4, 18, 9.8], bh: [6.2, 21.2, 12.4, 28], ag: [-5.2, 20.6, -13, 26.5] };
  function goRoom(r, done) { const q = S.rooms[r], m = q.m || 1, a = ARR0[r] || [-20.2 * m + q.x, 31.3 + q.y, -13.4 * m + q.x, 37.6 + q.y]; moveTo(a[0], -a[1], { yaw: yawTo(a[0], -a[1], a[2], -a[3]), pitch: r === 'at' ? .06 : 0 }, done); }

  // ---------------------------------------------------------------- pointing
  for (const s of S.slots) hits.push({ kind: 'piece', id: s.id, c: b2t(s.pos), n: b2t(s.n), t: b2t(s.t), get w() { return slots[s.id].w + .1; }, get h() { return slots[s.id].h + .1; }, get off() { return !slots[s.id].shown; }, room: s.room });
  const SR = { r1: 2.1, k1: 1.0, k2: .85, k3: 1.4, k4: .95, o1: .3, o2: .24, o3: .27, o4: .27 };
  for (const k of S.sculpt) hits.push({ kind: 'piece', id: k.id, c: b2t([k.pos[0], k.pos[1], k.id === 'r1' ? 5.9 : k.pos[2]]), r: SR[k.id], room: k.room });
  const ray = new THREE.Raycaster(), sph = new THREE.Sphere(), pt = new V3();
  function pick(px, py) {
    const { w, h } = size(); ray.setFromCamera(new THREE.Vector2(px / w * 2 - 1, 1 - py / h * 2), camera); const R = ray.ray; let best = null, bd = 1e9;
    for (const q of hits) {
      let d; if (q.off) continue;
      if (q.n) { const dn = R.direction.dot(q.n); if (dn > -.05) continue; d = (q.c.clone().sub(R.origin)).dot(q.n) / dn; if (d < 0) continue; pt.copy(R.origin).addScaledVector(R.direction, d).sub(q.c); if (Math.abs(pt.dot(q.t)) > q.w / 2 || Math.abs(pt.y) > q.h / 2) continue; pt.add(q.c).addScaledVector(q.n, .15); }
      else { sph.set(q.c, q.r); if (!R.intersectSphere(sph, pt)) continue; d = pt.distanceTo(R.origin); }
      if (d < bd && lineOfSight(cam.x, cam.z, pt.x, pt.z)) { bd = d; best = q; }
    }
    if (best) return best;
    if (R.direction.y < -.02) { const d = -R.origin.y / R.direction.y, x = R.origin.x + R.direction.x * d, z = R.origin.z + R.direction.z * d; if (d < 26 && lineOfSight(cam.x, cam.z, x, z)) { const q = nearest(x, z, 1.2); if (q) return { kind: 'floor', ...q }; } }
    return null;
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(.23, .27, 48), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: .75, depthWrite: false })); ring.rotation.x = -PI / 2; ring.position.y = .012; ring.visible = false; scene.add(ring);
  let drag = null, hover = null; const touch = new Map();
  const xy = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); const [x, y] = xy(e); touch.set(e.pointerId, 1); drag = { x, y, sx: x, sy: y, t: performance.now(), far: false }; canvas.focus({ preventScroll: true }); });
  canvas.addEventListener('pointermove', e => {
    const [x, y] = xy(e);
    if (drag) {
      if (Math.hypot(x - drag.sx, y - drag.sy) > 6) drag.far = true;
      if (drag.far) { const k = camera.fov * PI / 180 / size().h; cam.yaw += (x - drag.x) * k; cam.pitch = Math.max(-1.1, Math.min(1.2, cam.pitch + (y - drag.y) * k)); if (state.moving) state.moving.free = true; ring.visible = false; canvas.style.cursor = 'grabbing'; }
      drag.x = x; drag.y = y; return;
    }
    if (e.pointerType === 'mouse') hover = { x, y };
  });
  const up = e => {
    touch.delete(e.pointerId); if (!drag) return; const d = drag; drag = null; canvas.style.cursor = 'grab'; if (d.far || e.type === 'pointercancel') return;
    const q = pick(d.x, d.y); if (!q) return; if (q.kind === 'piece') onSelect(q.id); else if (q.kind === 'brochure') onBrochure(); else if (q.kind === 'go') { onMove?.(); goRoom(q.to); } else { onMove?.(); moveTo(q.x, q.z, null); }
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { hover = null; ring.visible = false; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); const f = -Math.sign(e.deltaY) * Math.min(.5, Math.abs(e.deltaY) / 200); const x = cam.x - Math.sin(cam.yaw) * f, z = cam.z - Math.cos(cam.yaw) * f; if (canWalk(x, z)) { state.moving = null; state.vx -= Math.sin(cam.yaw) * f * 5; state.vz -= Math.cos(cam.yaw) * f * 5; } }, { passive: false });
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  const K = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr', KeyQ: 'tl', KeyE: 'tr' };
  const kd = e => { if (!running || typing() || e.metaKey || e.ctrlKey || e.altKey || !K[e.code] || document.querySelector('dialog[open]')) return; keys[K[e.code]] = 1; e.preventDefault(); }, ku = e => { if (K[e.code]) keys[K[e.code]] = 0; };
  addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });

  // ---------------------------------------------------------------- floating spheres: press one to open the work
  const ORB = { modern: ['#e2371b', '#ffffff', 0], grand: ['#e0982a', '#fffaf0', .15], foundry: ['#f29a12', '#ffffff', 0], retro: ['#0f6d6a', '#fff3de', 0] }[style];
  // A real ball stretches toward the edges of a wide view. These are drawn parallel to the screen and shaded as a ball, so the outline is a true circle everywhere.
  const orbGeo = new THREE.PlaneGeometry(2, 2), shadeGeo = new THREE.PlaneGeometry(2, 2);
  const orbMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ink: { value: new THREE.Color(ORB[1]) }, tint: { value: new THREE.Color(ORB[0]) }, metal: { value: ORB[2] } },
    vertexShader: `varying vec2 q; void main(){ q = position.xy * 1.04; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.xy += q * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * c; }`,
    fragmentShader: `varying vec2 q; uniform vec3 tint, ink; uniform float metal;
      // A plus with rounded ends: distance to its outline.
      float bar(vec2 p, vec2 b){ vec2 d = abs(p) - b + .03; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - .03; }
      float plus(vec2 p){ return min(bar(p, vec2(.47, .088)), bar(p, vec2(.088, .47))); }
      void main(){
        float r = length(q), a = 1. - smoothstep(1. - fwidth(r) * 1.5, 1., r); if (a <= 0.) discard;
        vec3 n = vec3(q, sqrt(max(0., 1. - r * r))), l = normalize(vec3(-.45, .72, .62)), h = normalize(vec3(-.52, .60, .60));
        float d = dot(n, l), lit = smoothstep(-.75, 1., d), rim = pow(1. - n.z, 3.);
        vec3 c = tint * mix(.16, 1.12, lit * lit * (1.6 - .6 * lit));
        c += tint * .30 * smoothstep(.15, 1., -n.y) * (1. - n.z);
        c += vec3(.95, .97, 1.) * rim * (.10 + .32 * smoothstep(-.1, .9, n.y));
        float s = max(0., dot(n, h));
        c += mix(vec3(1.), tint, metal * .5) * (.16 * pow(s, 18.) + .7 * smoothstep(.986, .996, s));
        // The plus stands off the ball: its shadow falls down and to the right, its sides show below, its edge catches the light.
        float w = fwidth(r) * .9 + .004;
        c *= 1. - .50 * (1. - smoothstep(-.02, .17, plus(q - vec2(.075, -.105)))) * (1. - smoothstep(.80, 1., r));
        float side = 1e3; for (int i = 1; i <= 6; i++) side = min(side, plus(q - vec2(.0085, -.0150) * float(i)));
        c = mix(c, ink * mix(vec3(.50), tint, .35), 1. - smoothstep(-w, w, side));
        float e = plus(q), t = .012; vec2 g = vec2(plus(q + vec2(t, 0.)) - plus(q - vec2(t, 0.)), plus(q + vec2(0., t)) - plus(q - vec2(0., t))) / (2. * t);
        float edge = smoothstep(-.045, -.005, e);
        vec3 top = ink * (.90 + .08 * q.y) + edge * dot(g, normalize(vec2(-.5, .85))) * vec3(.14) ;
        c = mix(c, top, 1. - smoothstep(-w, w, e));
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }` });
  const shadeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), k = g.createRadialGradient(64, 64, 4, 64, 64, 64); k.addColorStop(0, 'rgba(20,14,10,.42)'); k.addColorStop(.45, 'rgba(20,14,10,.22)'); k.addColorStop(1, 'rgba(20,14,10,0)'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const shadeMat = new THREE.MeshBasicMaterial({ map: shadeTex, transparent: true, depthWrite: false, toneMapped: false });
  const spots = []; let bare = false;
  function orb(id, room, p, r, open) {
    const g = new THREE.Mesh(orbGeo, orbMat); g.renderOrder = 3; g.frustumCulled = false; g.scale.setScalar(r); scene.add(g);
    const b = document.createElement('button'); b.className = 'spot'; b.type = 'button'; b.onclick = open; b.append(document.createElement('span')); hud.append(b);
    const s = { id, room, p, r, g, b, shade: null, k: 1, on: null, ph: spots.length * 2.4, live: () => true }; spots.push(s); return s;
  }
  const byId = {};
  for (const s of S.slots) { byId[s.id] = orb(s.id, s.room, b2t(s.pos), .14, () => onSelect(s.id)); byId[s.id].n = b2t(s.n); const sh = byId[s.id].shade = new THREE.Mesh(shadeGeo, shadeMat); sh.renderOrder = 2; sh.quaternion.setFromUnitVectors(new V3(0, 0, 1), byId[s.id].n); scene.add(sh); byId[s.id].live = () => slots[s.id].shown; }
  function seat(o) { const q = byId[o.id], s = o.slot; if (!q) return; const side = o.w / 2 + LOOK.fw + .26; q.p.copy(b2t(s.pos)).addScaledVector(b2t(s.t), side).addScaledVector(b2t(s.n), .24); q.p.y = Math.max(1.3, Math.min(1.75, s.pos[2] - o.h / 2 + .45)); }
  const PUT = { r1: [2.5, 6.4, 1.7, .125], k1: [13.45, 7.25, 1.45, .125], k2: [15.95, 10.1, 1.45, .125], k3: [14.45, 13.9, 1.5, .125], k4: [19.6, 6.5, 1.45, .125] };
  for (const k of S.sculpt) { const q = PUT[k.id] || [k.pos[0], k.pos[1], k.pos[2] + SR[k.id] + .10, .06]; byId[k.id] = orb(k.id, k.room, b2t(q), q[3], () => onSelect(k.id)); byId[k.id].live = () => { const w = getPiece(k.id); return !!w && !w.hidden; }; }
  const leaflet = orb('brochure', 'at', b2t([DESK.x, DESK.y, 1.47]), .11, () => onBrochure()); leaflet.always = 9; leaflet.live = offers;
  const nameSpots = () => spots.forEach(s => { const p = s.id === 'brochure' ? null : getPiece(s.id), t = p ? p.title || 'Untitled' : s.id === 'brochure' ? 'Download brochure' : ''; s.b.firstChild.textContent = p?.video ? 'Watch ' + t : t; s.b.setAttribute('aria-label', p ? (p.video ? 'Watch ' : 'Look closer: ') + t : t); });
  const pr = new V3(), at3 = new V3();
  function placeSpots(t = performance.now()) {
    camera.updateMatrixWorld();
    const { w, h } = size(), f = h / 2 / Math.tan(camera.fov * PI / 360); let best = null, bs = 1e9;
    for (const s of spots) {
      const d = Math.hypot(s.p.x - cam.x, s.p.z - cam.z), live = s.live(); s.g.visible = live && !bare && d < 24; if (s.shade) s.shade.visible = s.g.visible; if (!live) { if (s.on !== false) { s.on = false; s.b.hidden = true; } continue; }
      // A slow drift, a little different for each sphere.
      const m = still.matches ? 0 : 1; at3.copy(s.p); at3.y += Math.sin(t * .00085 + s.ph) * .055 * m; at3.x += Math.sin(t * .0005 + s.ph * 2) * .022 * m; at3.z += Math.cos(t * .00043 + s.ph) * .022 * m;
      s.k += ((s.hot ? 1.22 : 1) - s.k) * .15; s.g.position.copy(at3);
      // Sized by depth, never under 15 px or over 34 px in radius, so it stays a small ball up close.
      const deep = Math.max(.2, pr.copy(at3).applyMatrix4(camera.matrixWorldInverse).z * -1), size3 = Math.min(Math.max(s.r, Math.min(s.r * 2.2, 15 * deep / f)), 34 * deep / f) * s.k; s.g.scale.setScalar(size3);
      if (s.shade) { s.shade.position.copy(at3).addScaledVector(s.n, -.232); s.shade.position.y -= size3 * .75; s.shade.scale.setScalar(size3 * 1.55); }
      const n = s.n, show = !isSelected() && d < 16 && d > .4 && (!n || (cam.x - s.p.x) * n.x + (cam.z - s.p.z) * n.z > -.1) && lineOfSight(cam.x, cam.z, s.p.x, s.p.z);
      pr.copy(at3).project(camera); const vis = show && pr.z < 1 && Math.abs(pr.x) < 1.02 && Math.abs(pr.y) < 1.02;
      if (vis !== s.on) { s.on = vis; s.b.hidden = !vis; }
      if (!vis) continue;
      const px = Math.max(44, 2 * size3 * f / deep + 10); s.b.style.width = s.b.style.height = px.toFixed(0) + 'px';
      s.b.style.transform = `translate(${((pr.x + 1) / 2 * w).toFixed(1)}px,${((1 - pr.y) / 2 * h).toFixed(1)}px) translate(-50%,-50%)`;
      if (s.always ? d < s.always : d < 7) { const c = d + Math.abs(pr.x) * 5; if (c < bs) { bs = c; best = s; } }
      s.hot = s.b.matches(':hover,:focus-visible');
    }
    for (const s of spots) if (s.on) s.b.classList.toggle('near', s === best || (!!s.always && s.on && Math.hypot(s.p.x - cam.x, s.p.z - cam.z) < s.always));
  }

  // ---------------------------------------------------------------- frame loop
  let baseFov = 58, running = false, last = 0, expo = 1, dpr = Math.min(devicePixelRatio || 1, 2), slow = 0, fast = 0, W = 0, H = 0;
  function resize() {
    const { w, h } = size(); if (w === W && h === H && renderer.getPixelRatio() === dpr) return; W = w; H = h;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; baseFov = camera.fov = w / h < .8 ? 72 : w / h < 1.3 ? 64 : 56;
    const k = Math.min(1024, Math.max(384, w * dpr * .5)) | 0; refl.rt.setSize(k, Math.max(256, k * Math.min(1.6, h / w) | 0));
  }
  function step(dt) {
    const m = state.moving, key = keys.f || keys.b || keys.l || keys.r;
    if (key && m) state.moving = null;
    if (keys.tl) cam.yaw += dt * 1.5; if (keys.tr) cam.yaw -= dt * 1.5;
    if (state.moving) {
      const rest = m.len - m.s, top = Math.min(4.2, 1.7 + m.len * .16); m.v = Math.min(top, m.v + dt * 3.2, Math.sqrt(2 * 2.4 * rest) + .06); m.s = Math.min(m.len, m.s + m.v * dt); m.t += dt;
      const p = along(m, m.s); cam.x = p.x; cam.z = p.z;
      if (!m.free) {
        let yaw = null, pitch = 0; const near = m.look && rest < 2.6;
        if (near) { yaw = m.look.yaw; pitch = m.look.pitch; } else if (rest > .6 && (m.look || m.len > 2.2)) { const a = along(m, m.s + 1.6); yaw = yawTo(cam.x, cam.z, a.x, a.z); }
        if (yaw !== null) { const k = 1 - Math.exp(-dt * (near ? 3.2 : 2.6)); cam.yaw += wrap(yaw - cam.yaw) * k; cam.pitch += (pitch - cam.pitch) * k; }
      }
      const settled = !m.look || m.free || Math.abs(wrap(m.look.yaw - cam.yaw)) < .004; if (rest < .01 && settled) { state.moving = null; m.done?.(); }
    } else {
      const f = (keys.f ? 1 : 0) - (keys.b ? 1 : 0), r = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), sp = 2.6, n = Math.hypot(f, r) || 1, s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), k = 1 - Math.exp(-dt * 8);
      if (key) onMove?.();
      state.vx += ((-s * f + c * r) / n * sp - state.vx) * k; state.vz += ((-c * f - s * r) / n * sp - state.vz) * k;
      const nx = cam.x + state.vx * dt, nz = cam.z + state.vz * dt; if (canWalk(nx, cam.z)) cam.x = nx; else state.vx = 0; if (canWalk(cam.x, nz)) cam.z = nz; else state.vz = 0;
    }
    const k = still.matches ? 1 : 1 - Math.exp(-dt * 5); view.ox += (view.tx - view.ox) * k; view.oy += (view.ty - view.oy) * k;
    const r = roomAt(cam.x, cam.z); if (r !== state.room) { state.room = r; onRoom(r); runVideos(); }
    expo += (EXPO[r] - expo) * (1 - Math.exp(-dt * 1.8));
  }
  let lens = null;               // only set while taking stills
  function draw() {
    resize(); camera.fov = lens ? lens.fov : baseFov; camera.position.set(cam.x, lens ? lens.y : EYE, cam.z); camera.rotation.set(cam.pitch, cam.yaw, 0);
    if (Math.abs(view.ox) + Math.abs(view.oy) > .001) camera.setViewOffset(W, H, view.ox * W, view.oy * H, W, H); else camera.clearViewOffset();
    camera.updateProjectionMatrix(); renderer.toneMappingExposure = expo;
    placeSpots(); if (refl.on.value) renderReflection(); renderer.render(scene, camera);
  }
  let vt = 0;
  function frame(t) {
    if (!running) return; requestAnimationFrame(frame); const ms = t - last, dt = Math.min(.05, ms / 1000); last = t; step(dt);
    if (hover && !drag) { const q = pick(hover.x, hover.y); canvas.style.cursor = q && q.kind !== 'floor' ? 'pointer' : 'grab'; ring.visible = q?.kind === 'floor'; if (ring.visible) { ring.position.x = q.x; ring.position.z = q.z; } }
    draw();
    // Trade sharpness for smoothness on slower machines.
    if (ms > 30 && ms < 400) { slow++; fast = 0; } else { fast++; if (fast > 40) slow = 0; } if (slow > 45) { slow = 0; if (dpr > .85) dpr = Math.max(.8, dpr * .82); else refl.on.value = 0; }
    if ((vt += dt) > 1) { vt = 0; runVideos(); }
  }
  const ac = new AbortController(); document.addEventListener('visibilitychange', runVideos, { signal: ac.signal });
  await document.fonts.load(`500 20px "Familjen Grotesk"`).catch(() => {}); await document.fonts.ready;
  redrawSigns(); nameSpots(); await Promise.all(Object.keys(slots).filter(i => !getPiece(i)?.video).map(hang)); Object.keys(slots).filter(i => getPiece(i)?.video).forEach(hang);
  // Send everything to the graphics card once, so turning around never stutters.
  resize(); scene.traverse(o => { if (o.isMesh) { o.userData.c = o.frustumCulled; o.frustumCulled = false; } }); expo = EXPO.at; draw(); scene.traverse(o => { if (o.isMesh) o.frustumCulled = o.userData.c; });
  onProgress(1);

  return {
    start() { if (running) return; running = started = true; last = performance.now(); requestAnimationFrame(frame); runVideos(); },
    stop() { running = false; started = false; runVideos(); for (const k in keys) keys[k] = 0; },
    reset() { Object.assign(cam, { x: 0, z: .9, yaw: 0, pitch: .06 }); state.moving = null; },
    // Put the visitor squarely in front of a work without the walk (used while the work is open on top).
    stand(id) { instant = true; try { visit(id); } finally { instant = false; } },
    bare(on) { bare = on; },
    hush(on) { quiet = on; runVideos(); },
    dispose() { running = started = false; ac.abort(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); for (const o of Object.values(slots)) { o.key = null; o.hls?.destroy(); o.video?.pause(); } hud.replaceChildren(); scene.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); Object.values(LT).forEach(t => t.dispose()); Object.values(ENV).forEach(t => t.dispose()); refl.rt.dispose(); pm.dispose(); renderer.dispose(); },
    // Straight into a room, facing its best wall.
    jump(r) { instant = true; try { goRoom(r); } finally { instant = false; } step(0); expo = EXPO[state.room]; },
    visit, goRoom, moveTo, cam, plan: S,
    offset(x, y) { view.tx = x; view.ty = y; },
    refresh(id) { if (id) hang(id); else Object.keys(slots).forEach(hang); redrawSigns(); nameSpots(); },
    roomOf: id => (S.slots.find(s => s.id === id) || S.sculpt.find(s => s.id === id))?.room,
    get room() { return state.room; },
    // Used to take stills and to test without the frame loop.
    shot(y, fov) { lens = { y, fov }; draw(); lens = null; },
    still(o) { Object.assign(cam, o); state.room = roomAt(cam.x, cam.z); onRoom(state.room); expo = EXPO[state.room]; view.ox = view.tx; view.oy = view.ty; draw(); }, step, draw, state, renderer, scene, slots, canWalk, route,
  };
}
