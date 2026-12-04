// =============================================================
// Türk Çakısı - teknik çizim (DWG / DXF) → PDF
// DWG/DXF okuma: LibreDWG (libredwg-web, GPL-3.0). Çizim ve PDF: kendi çizicimiz + jsPDF.
// =============================================================
UZANTI.cizim = ['dwg', 'dxf'];
UZANTI.model3d = ['step', 'stp', 'iges', 'igs', 'stl', 'brep', 'brp'];
UZANTI.solidworks = ['sldprt', 'sldasm', 'slddrw'];
Object.assign(TUR_AD, { cizim: 'Teknik çizim', model3d: '3D model', solidworks: 'SolidWorks' });
Object.assign(TUR_IKON, { cizim: '📐', model3d: '🧊', solidworks: '⚙️' });

const libUrl = y => new URL(y, document.baseURI).href;
let _dwgLib = null;
function dwgKutuphane() {
  if (!_dwgLib) _dwgLib = (async () => {
    const L = await import(libUrl('lib/cad/libredwg-web.mjs'));
    const lib = await L.LibreDwg.create(libUrl('lib/cad/'));
    return { L, lib };
  })().catch(e => { _dwgLib = null; throw new Error('Çizim okuyucu yüklenemedi (ilk kullanımda internet gerekir).'); });
  return _dwgLib;
}

/** DWG/DXF dosyasını okur, çizim veritabanını döndürür */
async function cizimOku(d) {
  const { L, lib } = await dwgKutuphane();
  const dxf = uzanti(d.name) === 'dxf';
  const veri = await d.arrayBuffer(); // ham bayt: kütüphane yazıları dosyanın kod sayfasına ($DWGCODEPAGE) göre çözer
  let p = 0;
  try { p = lib.dwg_read_data(veri, dxf ? L.Dwg_File_Type.DXF : L.Dwg_File_Type.DWG); } catch (e) { p = 0; }
  if (!p) throw new Error(`"${d.name}" okunamadı. Dosya bozuk ya da çok yeni/eski bir sürüm olabilir. AutoCAD/SolidWorks'te "2018 DWG" ya da "DXF" olarak kaydedip dene.`);
  try { return Object.assign(lib.convert(p), { _cevir: s => L.decodeUnicodeEscapes ? L.decodeUnicodeEscapes(s) : s }); }
  finally { try { lib.dwg_free(p); } catch { } }
}

// ---------- Matris (2B afin) [a,b,c,d,e,f]: x' = a·x + c·y + e, y' = b·x + d·y + f ----------
const M_BIRIM = [1, 0, 0, 1, 0, 0];
const mCarp = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const mTasi = (x, y) => [1, 0, 0, 1, x, y];
const mDon = a => [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
const mOlcek = (x, y) => [x, 0, 0, y, 0, 0];
const mUygula = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const mBuyukluk = m => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;

// ---------- AutoCAD renk tablosu (ACI) ----------
function aciRenk(i) {
  const sabit = { 1: [255, 0, 0], 2: [255, 255, 0], 3: [0, 255, 0], 4: [0, 255, 255], 5: [0, 0, 255], 6: [255, 0, 255], 7: [0, 0, 0], 8: [128, 128, 128], 9: [192, 192, 192] };
  if (sabit[i]) return sabit[i];
  if (i >= 250) { const g = [51, 91, 132, 173, 214, 255][i - 250]; return [g, g, g]; }
  if (i >= 10 && i < 250) {
    const h = (Math.floor(i / 10) - 1) * 15, k = i % 10, v = [1, 1, 0.65, 0.65, 0.5, 0.5, 0.3, 0.3, 0.15, 0.15][k], s = k % 2 ? 0.5 : 1;
    const f = n => { const kk = (n + h / 60) % 6; return Math.round(255 * v * (1 - s * Math.max(0, Math.min(kk, 4 - kk, 1)))); };
    return [f(5), f(3), f(1)];
  }
  return [0, 0, 0];
}

// ---------- MTEXT biçim kodlarını temizle ----------
function cadYazi(s, db) {
  s = String(s ?? '');
  if (db && db._cevir) try { s = db._cevir(s); } catch { }
  s = s.replace(/\\U\+([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%%/g, '%').replace(/%%[uUoO]/g, '')
    .replace(/\\[Pp]/g, '\n').replace(/\\~/g, ' ')
    .replace(/\\S([^;^#/]*)[\^#/]([^;]*);/g, '$1/$2')
    .replace(/\\[ACcFfHhQqTtWwp][^;\\]*;/g, '').replace(/\\[LlOoKkNn]/g, '')
    .replace(/\\\\/g, '\u0001').replace(/\\([{}])/g, '$1').replace(/[{}]/g, '').replace(/\u0001/g, '\\');
  return s;
}

// ---------- Eğri parçalama ----------
function yayNoktalar(cx, cy, r, a0, a1, ccw = true, rx, oran = 1, egim = 0) {
  // a0→a1 arası (radyan). ccw=false ise ters yön
  let fark = ccw ? a1 - a0 : a0 - a1;
  while (fark <= 0) fark += Math.PI * 2;
  if (fark > Math.PI * 2 + 1e-9) fark = Math.PI * 2;
  const n = Math.max(4, Math.min(256, Math.ceil(fark / (Math.PI * 2) * 96)));
  const p = [], cs = Math.cos(egim), sn = Math.sin(egim), R = rx ?? r;
  for (let i = 0; i <= n; i++) {
    const t = a0 + (ccw ? 1 : -1) * fark * i / n, x = R * Math.cos(t), y = R * oran * Math.sin(t);
    p.push(cx + x * cs - y * sn, cy + x * sn + y * cs);
  }
  return p;
}
/** Şişkinlik (bulge) değerli çoklu çizgi */
function bulgeNoktalar(v, kapali) {
  const p = [], n = v.length;
  for (let i = 0; i < n; i++) {
    const a = v[i], b = v[(i + 1) % n];
    p.push(a.x, a.y);
    if (i === n - 1 && !kapali) break;
    const bl = a.bulge || 0;
    if (Math.abs(bl) > 1e-9) {
      const th = 4 * Math.atan(bl), dx = b.x - a.x, dy = b.y - a.y, c = Math.hypot(dx, dy);
      if (c < 1e-12) continue;
      const r = c / (2 * Math.sin(th / 2)), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const h = r * Math.cos(th / 2), nx = -dy / c, ny = dx / c;
      const cx = mx + nx * h, cy = my + ny * h, rr = Math.abs(r);
      const a0 = Math.atan2(a.y - cy, a.x - cx), a1 = Math.atan2(b.y - cy, b.x - cx);
      const yay = yayNoktalar(cx, cy, rr, a0, a1, bl > 0);
      for (let k = 2; k < yay.length - 2; k += 2) p.push(yay[k], yay[k + 1]);
    }
  }
  if (kapali && n) p.push(v[0].x, v[0].y);
  return p;
}
/** B-spline (de Boor), ağırlıklı olabilir */
function bsplineNoktalar(cp, derece, dugum, agirlik) {
  const n = cp.length, k = derece;
  if (n < 2 || !dugum || dugum.length !== n + k + 1) return cp.flatMap(p => [p.x, p.y]);
  const lo = dugum[k], hi = dugum[n], adim = Math.max(24, Math.min(600, n * 12)), p = [];
  for (let s = 0; s <= adim; s++) {
    const t = s === adim ? hi - 1e-10 * (hi - lo) : lo + (hi - lo) * s / adim;
    let sp = k; while (sp < n - 1 && dugum[sp + 1] <= t) sp++;
    const d = [];
    for (let j = 0; j <= k; j++) { const q = cp[sp - k + j], w = agirlik ? agirlik[sp - k + j] ?? 1 : 1; d.push([q.x * w, q.y * w, w]); }
    for (let r = 1; r <= k; r++) for (let j = k; j >= r; j--) {
      const i = sp - k + j, al = (t - dugum[i]) / ((dugum[i + k - r + 1] - dugum[i]) || 1);
      d[j] = [d[j - 1][0] * (1 - al) + d[j][0] * al, d[j - 1][1] * (1 - al) + d[j][1] * al, d[j - 1][2] * (1 - al) + d[j][2] * al];
    }
    p.push(d[k][0] / d[k][2], d[k][1] / d[k][2]);
  }
  return p;
}
/** Uydurma noktalarından geçen yumuşak eğri (Catmull-Rom) */
function egriNoktalar(f) {
  if (f.length < 3) return f.flatMap(p => [p.x, p.y]);
  const p = [];
  for (let i = 0; i < f.length - 1; i++) {
    const a = f[i - 1] || f[i], b = f[i], c = f[i + 1], d = f[i + 2] || c;
    for (let s = 0; s < 12; s++) {
      const t = s / 12, t2 = t * t, t3 = t2 * t;
      const k = (q0, q1, q2, q3) => 0.5 * (2 * q1 + (-q0 + q2) * t + (2 * q0 - 5 * q1 + 4 * q2 - q3) * t2 + (-q0 + 3 * q1 - 3 * q2 + q3) * t3);
      p.push(k(a.x, b.x, c.x, d.x), k(a.y, b.y, c.y, d.y));
    }
  }
  const s = f[f.length - 1]; p.push(s.x, s.y);
  return p;
}

// ---------- Çizimi sade parçalara çevir ----------
/**
 * Sonuç: { ogeler: [...], kutu } — öğe türleri:
 *  {t:'c', p:[x,y,...], r:[r,g,b], w:mm, d:[desen]|null}  çizgi
 *  {t:'f', h:[[x,y,...],...], r}                             dolgu
 *  {t:'y', x, y, h, a, m:'yazı', hz:0|1|2, dk:0|1|2|3, r}     yazı (dk: 0 taban, 1 alt, 2 orta, 3 üst)
 */
function cizimSahnesi(db, { alan = 'model', duzen = null } = {}) {
  const katman = new Map((db.tables.LAYER?.entries || []).map(l => [l.name, l]));
  const blok = new Map((db.tables.BLOCK_RECORD?.entries || []).map(b => [b.name.toLowerCase(), b]));
  const blokHandle = new Map((db.tables.BLOCK_RECORD?.entries || []).map(b => [String(b.handle || '').toUpperCase(), b]));
  const cizgiTip = new Map((db.tables.LTYPE?.entries || []).map(l => [l.name.toLowerCase(), l]));
  const ltOlcek = (db.header && +db.header.LTSCALE) || 1;
  const ogeler = [];
  const uyari = new Set();
  let kok = 0; // en üst düzey nesne numarası (sınır hesabı için)

  const katmanRenk = l => { const k = katman.get(l); if (!k) return [0, 0, 0]; if (k.colorIndex > 0 && k.colorIndex < 256 && !(k.color > 0 && k.colorIndex === 7 && k.color !== 16777215)) return aciRenk(Math.abs(k.colorIndex)); return k.color != null && k.color >= 0 ? [(k.color >> 16) & 255, (k.color >> 8) & 255, k.color & 255] : [0, 0, 0]; };
  const renkBul = (e, ust) => {
    const i = e.colorIndex;
    if (i === 0) return ust.r; // BYBLOCK
    if (i === 256 || i == null) { if (e.color != null && i == null) return [(e.color >> 16) & 255, (e.color >> 8) & 255, e.color & 255]; return e.layer === '0' && ust.blokta ? ust.r : katmanRenk(e.layer); }
    if (i > 0 && i < 256) return aciRenk(i);
    return [0, 0, 0];
  };
  const kalinlikBul = (e, ust) => {
    const w = e.lineweight;
    if (w >= 0) return w / 100;
    if (w === -2) return ust.w;
    if (w === -1 || w == null) { const k = katman.get(e.layer); if (e.layer === '0' && ust.blokta) return ust.w; return k && k.lineweight >= 0 ? k.lineweight / 100 : 0.25; }
    return 0.25;
  };
  const desenBul = (e, ust, M) => {
    let ad = (e.lineType || 'ByLayer').toLowerCase();
    if (ad === 'byblock') return ust.d;
    if (ad === 'bylayer') { if (e.layer === '0' && ust.blokta) return ust.d; ad = ((katman.get(e.layer) || {}).lineType || 'continuous').toLowerCase(); }
    const lt = cizgiTip.get(ad);
    if (!lt || !lt.pattern || !lt.pattern.length) return null;
    const o = ltOlcek * (e.lineTypeScale || 1) * mBuyukluk(M);
    const d = lt.pattern.map(p => Math.abs(+p.elementLength || 0) * o);
    return d.length % 2 ? d.concat(d) : d;
  };
  // DXF okuyucu "yazdırma" bayrağını hep 0 verir: bayrak ancak bazı katmanlarda 1 ise anlamlıdır
  const yazdirmaBayragi = [...katman.values()].some(k => k.plotFlag);
  const gorunur = e => {
    if (e.isVisible === false) return false;
    const k = katman.get(e.layer);
    return !(k && (k.off || k.frozen || (yazdirmaBayragi && k.plotFlag === 0) || /^defpoints$/i.test(k.name)));
  };

  const cizgi = (p, M, ust, e, kapali) => {
    if (p.length < 4) return;
    const q = new Array(p.length);
    for (let i = 0; i < p.length; i += 2) { const r = mUygula(M, p[i], p[i + 1]); q[i] = r[0]; q[i + 1] = r[1]; }
    if (kapali && (q[0] !== q[q.length - 2] || q[1] !== q[q.length - 1])) q.push(q[0], q[1]);
    ogeler.push({ k: kok, t: 'c', p: q, r: renkBul(e, ust), w: kalinlikBul(e, ust), d: desenBul(e, ust, M) });
  };
  const dolgu = (halkalar, M, ust, e) => {
    const h = halkalar.filter(x => x.length >= 6).map(p => { const q = []; for (let i = 0; i < p.length; i += 2) q.push(...mUygula(M, p[i], p[i + 1])); return q; });
    if (h.length) ogeler.push({ k: kok, t: 'f', h, r: renkBul(e, ust) });
  };
  const yazi = (x, y, h, a, m, hz, dk, M, ust, e, genislik) => {
    if (!m || !String(m).trim() || !(h > 0)) return;
    const [px, py] = mUygula(M, x, y), o = mBuyukluk(M);
    const aci = a + Math.atan2(M[1], M[0]);
    ogeler.push({ k: kok, t: 'y', x: px, y: py, h: h * o, a: aci, m: String(m), hz, dk, r: renkBul(e, ust), g: genislik ? genislik * o : 0 });
  };
  /** OCS: çıkış yönü -Z ise X ekseni ters */
  const ocs = (e, M) => e.extrusionDirection && e.extrusionDirection.z < -0.5 ? mCarp(M, mOlcek(-1, 1)) : M;

  const tarama = (e, M, ust) => {
    const halkalar = [];
    for (const yol of e.boundaryPaths || []) {
      let p = [];
      if (yol.vertices) p = bulgeNoktalar(yol.vertices, true);
      else for (const k of yol.edges || []) {
        let q = [];
        if (k.type === 1) q = [k.start.x, k.start.y, k.end.x, k.end.y];
        else if (k.type === 2) {
          const a0 = k.startAngle, a1 = k.endAngle;
          q = k.isCCW === false ? yayNoktalar(k.center.x, k.center.y, k.radius, -a0, -a1, false) : yayNoktalar(k.center.x, k.center.y, k.radius, a0, a1, true);
        } else if (k.type === 3) {
          const R = Math.hypot(k.end.x, k.end.y), eg = Math.atan2(k.end.y, k.end.x);
          q = k.isCCW === false ? yayNoktalar(k.center.x, k.center.y, R, -k.startAngle, -k.endAngle, false, R, k.lengthOfMinorAxis, eg) : yayNoktalar(k.center.x, k.center.y, R, k.startAngle, k.endAngle, true, R, k.lengthOfMinorAxis, eg);
        } else if (k.type === 4) q = k.controlPoints && k.controlPoints.length ? bsplineNoktalar(k.controlPoints, k.degree, k.knots) : egriNoktalar(k.fitDatum || []);
        p.push(...q);
      }
      if (p.length >= 6) halkalar.push(p);
    }
    if (!halkalar.length) return;
    if (e.solidFill === 1 || /^solid$/i.test(e.patternName || '')) return dolgu(halkalar, M, ust, e);
    // desen çizgileri: her çizgi ailesi için paralel çizgiler, sınırla kırp (tek-çift kuralı)
    const kenar = [];
    halkalar.forEach(p => { for (let i = 0; i + 3 < p.length; i += 2) kenar.push([p[i], p[i + 1], p[i + 2], p[i + 3]]); const n = p.length; if (p[0] !== p[n - 2] || p[1] !== p[n - 1]) kenar.push([p[n - 2], p[n - 1], p[0], p[1]]); });
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    kenar.forEach(k => { x0 = Math.min(x0, k[0]); x1 = Math.max(x1, k[0]); y0 = Math.min(y0, k[1]); y1 = Math.max(y1, k[1]); });
    let toplam = 0;
    for (const dl of e.definitionLines || []) {
      const dx = Math.cos(dl.angle), dy = Math.sin(dl.angle), nx = -dy, ny = dx;
      const bx = dl.base?.x || 0, by = dl.base?.y || 0, ox = dl.offset?.x || 0, oy = dl.offset?.y || 0;
      const ar = ox * nx + oy * ny, kay = ox * dx + oy * dy;
      if (Math.abs(ar) < 1e-9) continue;
      const iz = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => ((x - bx) * nx + (y - by) * ny) / ar);
      const k0 = Math.floor(Math.min(...iz)), k1 = Math.ceil(Math.max(...iz));
      if (k1 - k0 > 4000) { uyari.add('Bazı taramalar çok sık olduğu için çizilmedi.'); continue; }
      const desen = (dl.dashLengths || []).filter(v => isFinite(v));
      const desenBoy = desen.reduce((t, v) => t + Math.abs(v), 0);
      for (let k = k0; k <= k1; k++) {
        const px = bx + ox * k, py = by + oy * k;
        const ts = [];
        for (const [ax, ay, cx, cy] of kenar) {
          const ex = cx - ax, ey = cy - ay, den = dx * ey - dy * ex;
          if (Math.abs(den) < 1e-12) continue;
          const t = ((ax - px) * ey - (ay - py) * ex) / den, u = ((ax - px) * dy - (ay - py) * dx) / den;
          if (u >= 0 && u < 1) ts.push(t);
        }
        ts.sort((a, b) => a - b);
        for (let i = 0; i + 1 < ts.length; i += 2) {
          const ta = ts[i], tb = ts[i + 1];
          if (desenBoy > 1e-9 && desenBoy * 2000 > tb - ta) {
            // kesikli: desen çizginin başlangıcından (k·kaydırma) başlar
            let t = ta - (((ta + kay * k) % desenBoy) + desenBoy) % desenBoy, j = 0;
            while (t < tb && toplam < 300000) {
              const v = desen[j % desen.length], son = t + Math.abs(v);
              if (v >= 0) { const s0 = Math.max(t, ta), s1 = Math.min(son, tb); if (v === 0 && t >= ta && t <= tb) { cizgi([px + dx * t, py + dy * t, px + dx * t + dx * 1e-6, py + dy * t], M, ust, e); toplam++; } else if (s1 > s0) { cizgi([px + dx * s0, py + dy * s0, px + dx * s1, py + dy * s1], M, ust, e); toplam++; } }
              t = son; j++;
              if (!desen.some(x => Math.abs(x) > 1e-9)) break;
            }
          } else { cizgi([px + dx * ta, py + dy * ta, px + dx * tb, py + dy * tb], M, ust, e); toplam++; }
        }
        if (toplam > 300000) { uyari.add('Tarama çok yoğun, bir kısmı atlandı.'); return; }
      }
    }
  };

  const bloguCiz = (b, M, ust, derinlik) => {
    if (!b || derinlik > 16) return;
    for (const e of b.entities || []) { if (!derinlik) kok++; ciz(e, M, ust, derinlik); }
  };

  function ciz(e, M0, ust, derinlik = 0) {
    if (!gorunur(e)) return;
    const M = ocs(e, M0);
    switch (e.type) {
      case 'LINE': return cizgi([e.startPoint.x, e.startPoint.y, e.endPoint.x, e.endPoint.y], M, ust, e);
      case 'CIRCLE': return cizgi(yayNoktalar(e.center.x, e.center.y, e.radius, 0, Math.PI * 2), M, ust, e);
      case 'ARC': return cizgi(yayNoktalar(e.center.x, e.center.y, e.radius, e.startAngle, e.endAngle), M, ust, e);
      case 'ELLIPSE': {
        const mx = e.majorAxisEndPoint.x, my = e.majorAxisEndPoint.y, R = Math.hypot(mx, my);
        let a0 = e.startAngle ?? 0, a1 = e.endAngle ?? Math.PI * 2; if (Math.abs(a1 - a0 - Math.PI * 2) < 1e-6) a1 = a0 + Math.PI * 2 - 1e-9;
        return cizgi(yayNoktalar(e.center.x, e.center.y, R, a0, a1, true, R, e.axisRatio, Math.atan2(my, mx)), M, ust, e);
      }
      case 'LWPOLYLINE': return cizgi(bulgeNoktalar(e.vertices || [], !!(e.flag & 1)), M, ust, e, !!(e.flag & 1));
      case 'POLYLINE2D': case 'POLYLINE3D': {
        const v = (e.vertices || []).filter(x => !(x.flag & 16)); // kontrol noktalarını atla
        return cizgi(bulgeNoktalar(v, !!(e.flag & 1)), M, ust, e, !!(e.flag & 1));
      }
      case 'SPLINE': {
        const p = e.controlPoints && e.controlPoints.length && e.knots && e.knots.length ? bsplineNoktalar(e.controlPoints, e.degree, e.knots, e.weights) : egriNoktalar(e.fitPoints || []);
        return cizgi(p, M, ust, e, !!(e.flag & 1));
      }
      case 'SOLID': case 'TRACE': {
        const c = [e.corner1, e.corner2, e.corner4 || e.corner3, e.corner3].filter(Boolean);
        return dolgu([c.flatMap(p => [p.x, p.y])], M, ust, e);
      }
      case '3DFACE': {
        const c = [e.corner1, e.corner2, e.corner3, e.corner4].filter(Boolean);
        return cizgi(c.flatMap(p => [p.x, p.y]), M, ust, e, true);
      }
      case 'HATCH': return tarama(e, M, ust);
      case 'TEXT': case 'ATTRIB': {
        const t = e.type === 'ATTRIB' ? e.text : e;
        if (!t || (e.type === 'ATTRIB' && e.flags & 1)) return; // gizli öznitelik
        let hz = t.halign || 0, dk = t.valign || 0, nok = t.startPoint;
        if ((hz || dk) && t.endPoint && (t.endPoint.x || t.endPoint.y)) nok = t.endPoint;
        if (hz === 3 || hz === 5) { hz = 1; if (t.endPoint) nok = { x: (t.startPoint.x + t.endPoint.x) / 2, y: (t.startPoint.y + t.endPoint.y) / 2 }; }
        if (hz === 4) { hz = 1; dk = 2; }
        return yazi(nok.x, nok.y, t.textHeight, t.rotation || 0, cadYazi(t.text, db), hz, dk, M, ust, e);
      }
      case 'MTEXT': {
        const ap = (e.attachmentPoint || 1) - 1, a = e.direction && (e.direction.x || e.direction.y) ? Math.atan2(e.direction.y, e.direction.x) : (e.rotation || 0);
        return yazi(e.insertionPoint.x, e.insertionPoint.y, e.textHeight, a, cadYazi(e.text, db), ap % 3, [3, 2, 1][Math.floor(ap / 3)], M, ust, Object.assign({}, e, { cokSatir: true }), e.rectWidth || 0);
      }
      case 'INSERT': {
        const b = blok.get(String(e.name || '').toLowerCase());
        const bp = b && b.basePoint || { x: 0, y: 0 };
        const yeniUst = { r: renkBul(e, ust), w: kalinlikBul(e, ust), d: desenBul(e, ust, M), blokta: true };
        for (let s = 0; s < (e.rowCount || 1); s++) for (let k = 0; k < (e.columnCount || 1); k++) {
          let N = mCarp(M, mTasi(e.insertionPoint.x, e.insertionPoint.y));
          N = mCarp(N, mDon(e.rotation || 0));
          N = mCarp(N, mTasi(k * (e.columnSpacing || 0), s * (e.rowSpacing || 0)));
          N = mCarp(N, mOlcek(e.xScale || 1, e.yScale || 1));
          N = mCarp(N, mTasi(-bp.x, -bp.y));
          bloguCiz(b, N, yeniUst, derinlik + 1);
        }
        (e.attribs || []).forEach(at => ciz(at, M0, ust, derinlik));
        return;
      }
      case 'DIMENSION': case 'ACAD_TABLE': case 'TABLE': {
        const b = blok.get(String(e.name || '').toLowerCase());
        if (b) {
          const ip = e.type === 'DIMENSION' ? { x: 0, y: 0 } : (e.insertionPoint || { x: 0, y: 0 });
          return bloguCiz(b, mCarp(M, mTasi(ip.x, ip.y)), { r: renkBul(e, ust), w: kalinlikBul(e, ust), d: null, blokta: true }, derinlik + 1);
        }
        if (e.type === 'DIMENSION' && e.textPoint) yazi(e.textPoint.x, e.textPoint.y, 2.5, 0, cadYazi(e.text && e.text !== '<>' ? e.text : (Math.round(e.measurement * 100) / 100).toString().replace('.', ','), db), 1, 2, M, ust, e);
        return;
      }
      case 'LEADER': return cizgi((e.vertices || []).flatMap(p => [p.x, p.y]), M, ust, e);
      case 'VIEWPORT': return; // ayrıca işlenir
      case 'XLINE': case 'RAY': case 'POINT': case 'WIPEOUT': case 'ATTDEF': case 'IMAGE': case 'OLE2FRAME': case 'MLINE': case 'MULTILEADER': case 'TOLERANCE': case '3DSOLID': case 'REGION': case 'BODY': case 'MESH':
        if (['MULTILEADER', 'MLINE', '3DSOLID', 'IMAGE'].includes(e.type)) uyari.add('Bazı nesneler (çoklu kılavuz, 3B katı, resim) çizilemedi.');
        return;
      default: return;
    }
  }

  // hangi alan?
  const ust0 = { r: [0, 0, 0], w: 0.25, d: null, blokta: false };
  let model = [...blok.values()].find(b => /^\*model_space$/i.test(b.name));
  if (!model || !(model.entities || []).length) { // tablosuz basit DXF: nesneler doğrudan listede
    const kagitlar = new Set([...blok.values()].filter(b => /^\*paper_space/i.test(b.name)).map(b => String(b.handle || '').toUpperCase()));
    model = { name: '*Model_Space', entities: (db.entities || []).filter(e => !kagitlar.has(String(e.ownerBlockRecordSoftId || '').toUpperCase())) };
  }
  if (alan === 'duzen' && duzen) {
    const b = blokHandle.get(String(duzen.paperSpaceTableId || '').toUpperCase());
    const vps = (b?.entities || []).filter(e => e.type === 'VIEWPORT' && e.viewportId !== 1 && e.status !== 1 && e.viewHeight > 0);
    // görünüm pencereleri: model alanını kağıda yerleştir (kırpmalı)
    for (const v of vps) {
      const o = v.height / v.viewHeight, mc = { x: (v.displayCenter?.x || 0) + (v.targetPoint?.x || 0), y: (v.displayCenter?.y || 0) + (v.targetPoint?.y || 0) };
      let M = mCarp(mTasi(v.viewportCenter.x, v.viewportCenter.y), mOlcek(o, o));
      if (v.twistAngle) M = mCarp(M, mDon(-v.twistAngle));
      M = mCarp(M, mTasi(-mc.x, -mc.y));
      const bas = ogeler.length;
      bloguCiz(model, M, ust0, 0);
      const kirp = [v.viewportCenter.x - v.width / 2, v.viewportCenter.y - v.height / 2, v.viewportCenter.x + v.width / 2, v.viewportCenter.y + v.height / 2];
      for (let i = bas; i < ogeler.length; i++) ogeler[i].kirp = kirp;
    }
    bloguCiz(b, M_BIRIM, ust0, 0);
  } else bloguCiz(model, M_BIRIM, ust0, 0);

  // sınırlar: her parçanın kutusu; çizimden çok uzaktaki aykırı parçalar sınırı bozmasın
  const kutuMap = new Map();
  for (const o of ogeler) {
    const kk = kutuMap.get(o.k) || [Infinity, Infinity, -Infinity, -Infinity]; kutuMap.set(o.k, kk);
    let [a0, b0, a1, b1] = kk;
    const ekle = (x, y) => { const k = o.kirp; if (k) { x = Math.max(k[0], Math.min(k[2], x)); y = Math.max(k[1], Math.min(k[3], y)); } if (isFinite(x) && isFinite(y)) { if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y; } };
    if (o.t === 'c') for (let i = 0; i < o.p.length; i += 2) ekle(o.p[i], o.p[i + 1]);
    else if (o.t === 'f') o.h.forEach(p => { for (let i = 0; i < p.length; i += 2) ekle(p[i], p[i + 1]); });
    else { ekle(o.x, o.y); const sat = o.m.split('\n'), uz = Math.min(Math.max(...sat.map(s => s.length)) * o.h * 0.6, o.g || Infinity); ekle(o.x + Math.cos(o.a) * uz * (1 - o.hz / 2), o.y + Math.sin(o.a) * uz * (1 - o.hz / 2)); ekle(o.x, o.y - o.h * 1.7 * sat.length); ekle(o.x, o.y + o.h); }
    kk[0] = a0; kk[1] = b0; kk[2] = a1; kk[3] = b1;
  }
  const kutular = [...kutuMap.values()].filter(k => isFinite(k[0]));
  let x0 = 0, y0 = 0, x1 = 1, y1 = 1;
  if (kutular.length) {
    const yuzde = (l, q) => l[Math.min(l.length - 1, Math.floor(q * l.length))];
    const mx = kutular.map(k => (k[0] + k[2]) / 2).sort((a, b) => a - b), my = kutular.map(k => (k[1] + k[3]) / 2).sort((a, b) => a - b);
    const px0 = yuzde(mx, 0.05), px1 = yuzde(mx, 0.95), py0 = yuzde(my, 0.05), py1 = yuzde(my, 0.95);
    const L = Math.max(px1 - px0, py1 - py0, 1e-6) * 3;
    x0 = y0 = Infinity; x1 = y1 = -Infinity;
    let atilan = 0;
    for (const k of kutular) {
      const cx = (k[0] + k[2]) / 2, cy = (k[1] + k[3]) / 2, buyuk = Math.max(k[2] - k[0], k[3] - k[1]);
      if (cx < px0 - L || cx > px1 + L || cy < py0 - L || cy > py1 + L || buyuk > L * 4) { atilan++; continue; }
      x0 = Math.min(x0, k[0]); y0 = Math.min(y0, k[1]); x1 = Math.max(x1, k[2]); y1 = Math.max(y1, k[3]);
    }
    if (!isFinite(x0)) { x0 = px0; x1 = px1; y0 = py0; y1 = py1; }
    if (atilan) uyari.add(`Çizimden çok uzakta duran ${atilan} parça sayfa dışında bırakıldı.`);
  }
  // düzen sayfası: kağıt sınırları
  let kagit = null;
  if (alan === 'duzen' && duzen && duzen.maxLimit && duzen.minLimit) {
    const w = duzen.maxLimit.x - duzen.minLimit.x, h = duzen.maxLimit.y - duzen.minLimit.y;
    if (w > 0 && h > 0) kagit = { x0: duzen.minLimit.x, y0: duzen.minLimit.y, w, h };
  }
  return { ogeler, kutu: { x0, y0, x1, y1, w: Math.max(1e-9, x1 - x0), h: Math.max(1e-9, y1 - y0) }, uyari: [...uyari], kagit };
}

/** Çizimdeki sayfalar: model + içi dolu kağıt düzenleri */
function cizimSayfalari(db, tercih) {
  const blokHandle = new Map((db.tables.BLOCK_RECORD?.entries || []).map(b => [String(b.handle || '').toUpperCase(), b]));
  const duzenler = (db.objects?.LAYOUT || []).filter(l => !/^model$/i.test(l.layoutName || '')).map(l => ({ l, b: blokHandle.get(String(l.paperSpaceTableId || '').toUpperCase()) }))
    .filter(x => x.b && (x.b.entities || []).some(e => e.type !== 'VIEWPORT' || (e.viewportId !== 1 && e.status !== 1)))
    .sort((a, b) => (a.l.tabOrder || 0) - (b.l.tabOrder || 0));
  if (tercih === 'model' || (tercih === 'oto' && !duzenler.length)) return [{ ad: 'Model', alan: 'model' }];
  if (!duzenler.length) return [{ ad: 'Model', alan: 'model' }];
  return duzenler.map(x => ({ ad: x.l.layoutName, alan: 'duzen', duzen: x.l }));
}

// ---------- Çizici: sahneyi bir hedefe (tuval ya da PDF) çiz ----------
const KAGIT = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] };
function yerlesim(sahne, a) {
  let [W, H] = KAGIT[a.kagit === 'oto' ? 'A4' : a.kagit] || KAGIT.A4;
  let kutu = sahne.kutu;
  if (sahne.kagit && a.kagit === 'oto') { // düzenin kendi kağıdı, 1:1
    W = sahne.kagit.w; H = sahne.kagit.h;
    return { W, H, s: 1, ox: -sahne.kagit.x0, oy: sahne.kagit.y0 + H, yatay: W > H };
  }
  const yatay = a.yon === 'yatay' || (a.yon !== 'dikey' && kutu.w >= kutu.h);
  if (!yatay) [W, H] = [Math.min(W, H), Math.max(W, H)]; else [W, H] = [Math.max(W, H), Math.min(W, H)];
  const m = +a.kenar;
  let s = Math.min((W - 2 * m) / kutu.w, (H - 2 * m) / kutu.h);
  if (a.olcek && a.olcek !== 'sigdir') {
    const birim = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 14: 100 }[sahne.birim] || 1;
    const istenen = birim / +a.olcek;
    if (istenen <= s * 1.0001) s = istenen; else throw new Error(`Çizim 1:${a.olcek} ölçekte bu kâğıda sığmıyor. Daha büyük kâğıt ya da "Sığdır" seç.`);
  }
  // ortala
  const ox = (W - kutu.w * s) / 2 / s - kutu.x0, oy = kutu.y1 + (H - kutu.h * s) / 2 / s;
  return { W, H, s, ox, oy, yatay };
}

/** hedef: { cizgi(p,renk,kalinlik,desen), dolgu(halkalar,renk), yazi(o,x,y,boyMm,aciRad,renk), kirpBas(x,y,w,h), kirpBit() } — koordinatlar mm, y aşağı */
function sahneyiCiz(sahne, y, hedef, renkli) {
  const X = x => (x + y.ox) * y.s, Y = v => (y.oy - v) * y.s;
  const renk = r => {
    if (!renkli) return [0, 0, 0];
    const l = (r[0] * 0.299 + r[1] * 0.587 + r[2] * 0.114) / 255;
    return l > 0.82 ? [0, 0, 0] : r; // beyaz/çok açık → siyah (kâğıtta görünsün)
  };
  let sonKirp = null;
  const kirp = k => {
    if (k === sonKirp) return;
    if (sonKirp) hedef.kirpBit();
    sonKirp = k;
    if (k) hedef.kirpBas(X(k[0]), Y(k[3]), (k[2] - k[0]) * y.s, (k[3] - k[1]) * y.s);
  };
  // önce dolgular, sonra çizgiler, en son yazılar
  for (const o of sahne.ogeler) if (o.t === 'f') { kirp(o.kirp); hedef.dolgu(o.h.map(p => p.map((v, i) => i % 2 ? Y(v) : X(v))), renk(o.r)); }
  for (const o of sahne.ogeler) if (o.t === 'c') {
    kirp(o.kirp);
    let d = o.d && o.d.map(v => v * y.s);
    if (d && (d.reduce((a, b) => a + b, 0) < 0.6 || d.every(v => v < 0.05))) d = null; // çok sık desen: düz çiz
    if (d) d = d.map(v => Math.max(v, 0.05));
    hedef.cizgi(o.p.map((v, i) => i % 2 ? Y(v) : X(v)), renk(o.r), Math.max(0.1, Math.min(2, o.w || 0.25)), d);
  }
  for (const o of sahne.ogeler) if (o.t === 'y') { kirp(o.kirp); hedef.yazi(o, X(o.x), Y(o.y), o.h * y.s, o.a, renk(o.r)); }
  kirp(null);
}

/** Yazı satırlarını yerleştir: her satır için [yazı, dx, dy] (birim: yazı yüksekliği h) — x sağa, y yukarı */
function yaziSatirlari(o, olc) {
  let satirlar = o.m.split('\n');
  // MTEXT kutu genişliğine göre satır kaydır
  if (o.g > 0) {
    const yeni = [];
    for (const s of satirlar) {
      const kelime = s.split(' '); let cur = '';
      for (const k of kelime) { const deneme = cur ? cur + ' ' + k : k; if (cur && olc(deneme) > o.g * 1.02) { yeni.push(cur); cur = k; } else cur = deneme; }
      yeni.push(cur);
    }
    satirlar = yeni;
  }
  const ara = satirlar.length > 1 ? 1.667 : 0, n = satirlar.length;
  // dikey: 0 taban, 1 alt, 2 orta, 3 üst → ilk satırın taban çizgisinin bağlantı noktasına göre konumu
  const ilk = o.dk === 3 ? -1 : o.dk === 2 ? ((n - 1) * ara) / 2 - 0.5 : o.dk === 1 ? (n - 1) * ara + 0.25 : 0;
  return satirlar.map((s, i) => [s, -olc(s) * o.hz / 2, ilk - i * ara]);
}

// ---------- PDF hedefi (jsPDF) ----------
let _jspdf = null, _fontB64 = null;
async function jspdfHazir() {
  if (!_jspdf) _jspdf = scriptYukle('lib/cad/jspdf.umd.min.js').then(() => window.jspdf.jsPDF);
  const J = await _jspdf;
  if (!_fontB64) {
    const b = await (await fetch('lib/cad/DejaVuSans.ttf')).blob();
    _fontB64 = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(b); });
  }
  return J;
}
/** Türkçe ğ ş ı İ gibi harfler varsa Unicode yazı tipi göm (yoksa PDF'in kendi Helvetica'sı yeter, dosya küçük kalır) */
const WINANSI_DISI = /[^\u0000-ÿ€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/;
function yeniPdf(J, W, H, unicode) {
  const doc = new J({ unit: 'mm', format: [Math.min(W, H), Math.max(W, H)], orientation: W > H ? 'landscape' : 'portrait', compress: true });
  if (unicode) { doc.addFileToVFS('DejaVuSans.ttf', _fontB64); doc.addFont('DejaVuSans.ttf', 'DejaVu', 'normal'); doc.setFont('DejaVu'); doc._kapYuk = 0.73; }
  else { doc.setFont('helvetica', 'normal'); doc._kapYuk = 0.718; }
  return doc;
}
function pdfHedef(doc) {
  const CAP = doc._kapYuk || 0.73; // büyük harf yüksekliği / yazı boyu
  return {
    cizgi(p, r, w, d) {
      doc.setDrawColor(r[0], r[1], r[2]); doc.setLineWidth(w); doc.setLineCap('round'); doc.setLineJoin('round');
      doc.setLineDashPattern(d || [], 0);
      doc.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) doc.lineTo(p[i], p[i + 1]);
      doc.stroke();
    },
    dolgu(h, r) {
      doc.setFillColor(r[0], r[1], r[2]);
      h.forEach(p => { doc.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) doc.lineTo(p[i], p[i + 1]); doc.close(); });
      doc.fillEvenOdd();
    },
    yazi(o, x, y, boy, a, r) {
      if (boy < 0.25) return; // okunamayacak kadar küçük
      doc.setFontSize(boy / CAP * 72 / 25.4); doc.setTextColor(r[0], r[1], r[2]);
      const ca = Math.cos(a), sa = Math.sin(a);
      yaziSatirlari(Object.assign({}, o, { g: o.g ? o.g / o.h : 0 }), s => doc.getTextWidth(s) / boy).forEach(([s, dx, dy]) => {
        if (s) doc.text(s, x + (dx * ca - dy * sa) * boy, y - (dx * sa + dy * ca) * boy, { angle: a * 180 / Math.PI, baseline: 'alphabetic' });
      });
    },
    kirpBas(x, y, w, h) { doc.saveGraphicsState(); doc.rect(x, y, w, h, null); doc.clip(); doc.discardPath(); },
    kirpBit() { doc.restoreGraphicsState(); },
  };
}
// ---------- Tuval hedefi (önizleme) ----------
function tuvalHedef(c, pxMm) {
  return {
    cizgi(p, r, w, d) {
      c.strokeStyle = `rgb(${r})`; c.lineWidth = Math.max(0.6, w * pxMm); c.setLineDash(d ? d.map(v => Math.max(1, v * pxMm)) : []);
      c.beginPath(); c.moveTo(p[0] * pxMm, p[1] * pxMm); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i] * pxMm, p[i + 1] * pxMm); c.stroke();
    },
    dolgu(h, r) { c.fillStyle = `rgb(${r})`; c.beginPath(); h.forEach(p => { c.moveTo(p[0] * pxMm, p[1] * pxMm); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i] * pxMm, p[i + 1] * pxMm); c.closePath(); }); c.fill('evenodd'); },
    yazi(o, x, y, boy, a, r) {
      const px = boy * pxMm / 0.73; if (px < 1.2) return;
      c.save(); c.translate(x * pxMm, y * pxMm); c.rotate(-a); c.fillStyle = `rgb(${r})`; c.font = `${px}px "DejaVu Sans", "Segoe UI", Arial, sans-serif`;
      const olc = s => c.measureText(s).width / (boy * pxMm);
      yaziSatirlari(Object.assign({}, o, { g: o.g ? o.g / o.h : 0 }), olc).forEach(([s, dx, dy]) => c.fillText(s, dx * boy * pxMm, -dy * boy * pxMm));
      c.restore();
    },
    kirpBas(x, y, w, h) { c.save(); c.beginPath(); c.rect(x * pxMm, y * pxMm, w * pxMm, h * pxMm); c.clip(); },
    kirpBit() { c.restore(); },
  };
}
function sahneOnizleme(sahne, a, enCok = 900) {
  const y = yerlesim(sahne, a), pxMm = enCok / Math.max(y.W, y.H);
  const t = tuval(y.W * pxMm, y.H * pxMm), c = t.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, t.width, t.height);
  sahneyiCiz(sahne, y, tuvalHedef(c, pxMm), a.renk === 'renkli');
  return t;
}

// ---------- Araç: çizimden PDF ----------
arac({
  id: 'cizim-pdf', grup: 'donustur', ikon: '📐', ad: 'DWG / DXF\'ten PDF\'e', kisa: 'AutoCAD, SolidWorks çizimi',
  aciklama: 'AutoCAD ya da SolidWorks\'ten kaydedilmiş teknik çizimi (DWG, DXF) yazdırılabilir PDF yapar. Çizgiler vektörel kalır: yakınlaştırınca bozulmaz, yazılar seçilebilir.',
  girdi: ['cizim'], anahtar: 'dwg dxf autocad solidworks cizim teknik resim pdf cad plot yazdir proje mimari', dugme: 'PDF yap',
  secenekler: [
    { id: 'kagit', ad: 'Kâğıt', tur: 'secim', liste: true, v: 'A4', secenek: [['oto', 'Çizimdeki sayfa boyutu (varsa)'], ['A4', 'A4'], ['A3', 'A3'], ['A2', 'A2'], ['A1', 'A1'], ['A0', 'A0']] },
    { id: 'yon', ad: 'Yön', tur: 'secim', v: 'oto', secenek: [['oto', 'Otomatik'], ['yatay', 'Yatay'], ['dikey', 'Dikey']] },
    { id: 'renk', ad: 'Renk', tur: 'secim', v: 'sb', secenek: [['sb', 'Siyah-beyaz (baskı için)'], ['renkli', 'Renkli']] },
    { id: 'olcek', ad: 'Ölçek', tur: 'secim', liste: true, v: 'sigdir', secenek: [['sigdir', 'Kâğıda sığdır'], ['1', '1:1'], ['2', '1:2'], ['5', '1:5'], ['10', '1:10'], ['20', '1:20'], ['50', '1:50'], ['100', '1:100'], ['200', '1:200'], ['500', '1:500']] },
    { id: 'alan', ad: 'Hangi kısım?', tur: 'secim', v: 'oto', secenek: [['oto', 'Otomatik'], ['model', 'Model alanı'], ['duzen', 'Kâğıt düzenleri (her biri bir sayfa)']], not: 'Otomatik: dosyada hazır kâğıt düzeni (Layout) varsa onları, yoksa çizimin tamamını alır.' },
    { id: 'kenar', ad: 'Kenar boşluğu', tur: 'secim', v: 10, secenek: [[5, 'Dar'], [10, 'Normal'], [20, 'Geniş']] },
  ],
  ayarDegisti(a, c) { if (c.cizimOnizle) c.cizimOnizle(); },
  ozel(kutu, dosyalar, c) {
    if (!dosyalar.length) { kutu.hidden = true; return; }
    const d = dosyalar[0];
    const durum = el('p', 'not orta', '📐 Çizim okunuyor… (ilk seferde okuyucu iner, biraz sürebilir)');
    const sahne = el('div', 'cizim-onizleme');
    kutu.append(el('b', 'kart-baslik', '👀 Önizleme' + (dosyalar.length > 1 ? ' (ilk dosya)' : '')), sahne, durum);
    c.cizimler = c.cizimler || new Map();
    const oku = c.cizimler.get(d) || cizimOku(d);
    c.cizimler.set(d, oku);
    c.cizimOnizle = async () => {
      try {
        const db = await oku;
        const sayfalar = cizimSayfalari(db, ayar.alan);
        const s = cizimSahnesi(db, sayfalar[0]); s.birim = db.header && db.header.INSUNITS;
        const t = sahneOnizleme(s, ayar); t.className = 'cizim-tuval';
        sahne.replaceChildren(t);
        const nesne = s.ogeler.length;
        durum.textContent = `${sayfalar.length > 1 ? `${sayfalar.length} sayfa: ${sayfalar.map(x => x.ad).join(', ')} · ` : ''}${nesne} parça${s.uyari.length ? ' · ⚠️ ' + s.uyari.join(' ') : ''}`;
        if (!nesne) durum.textContent = 'Bu kısımda çizim bulunamadı. "Hangi kısım?" ayarını değiştirmeyi dene.';
      } catch (e) { sahne.replaceChildren(); durum.textContent = '⚠️ ' + e.message; }
    };
    c.cizimOnizle();
  },
  async tek(d, a, c) {
    await c.ilerle(0.05, 'Çizim okunuyor…');
    const db = await ((c.cizimler && c.cizimler.get(d)) || cizimOku(d));
    await c.ilerle(0.3, 'Sayfa hazırlanıyor…');
    const J = await jspdfHazir();
    const sayfalar = cizimSayfalari(db, a.alan);
    let doc = null, uyari = new Set();
    const sahneler = sayfalar.map(sf => { const s = cizimSahnesi(db, sf); s.birim = db.header && db.header.INSUNITS; return s; });
    if (!sahneler.some(s => s.ogeler.length)) throw new Error(`"${d.name}" içinde çizilecek bir şey bulunamadı. "Hangi kısım?" ayarını değiştirmeyi dene.`);
    const unicode = sahneler.some(s => s.ogeler.some(o => o.t === 'y' && WINANSI_DISI.test(o.m)));
    for (let i = 0; i < sayfalar.length; i++) {
      await c.ilerle(0.3 + 0.6 * i / sayfalar.length, sayfalar.length > 1 ? `Sayfa ${i + 1}/${sayfalar.length}: ${sayfalar[i].ad}` : 'Çiziliyor…');
      const s = sahneler[i];
      s.uyari.forEach(u => uyari.add(u));
      const y = yerlesim(s, a);
      if (!doc) doc = yeniPdf(J, y.W, y.H, unicode);
      else doc.addPage([Math.min(y.W, y.H), Math.max(y.W, y.H)], y.W > y.H ? 'landscape' : 'portrait');
      sahneyiCiz(s, y, pdfHedef(doc), a.renk === 'renkli');
    }
    const r = [{ ad: yeniAd(d.name, '', 'pdf'), blob: doc.output('blob'), bilgi: sayfalar.length + ' sayfa' }];
    if (uyari.size) r.not = [...uyari].join(' ');
    return r;
  },
});
