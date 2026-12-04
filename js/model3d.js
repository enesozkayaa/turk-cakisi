// =============================================================
// Türk Çakısı - 3D model (STEP, IGES, STL) → görünüşlü PDF; SolidWorks önizleme resmi
// STEP/IGES okuma: occt-import-js (OpenCascade, LGPL-2.1). Çizim: kendi yazılımsal çizicimiz.
// =============================================================
let _occt = null;
function occtKutuphane() {
  if (!_occt) _occt = scriptYukle('lib/cad/occt-import-js.js').then(() => window.occtimportjs({ locateFile: f => libUrl('lib/cad/' + f) }))
    .catch(() => { _occt = null; throw new Error('3D model okuyucu yüklenemedi (ilk kullanımda internet gerekir).'); });
  return _occt;
}

/** STL (ikili ya da yazı) → parça listesi */
function stlOku(buf) {
  const v = new DataView(buf), n = buf.byteLength >= 84 ? v.getUint32(80, true) : 0;
  if (buf.byteLength === 84 + n * 50) {
    const p = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) p[i * 9 + k] = v.getFloat32(84 + i * 50 + 12 + k * 4, true);
    return [{ konum: p, uclar: null, renk: null }];
  }
  const y = new TextDecoder().decode(buf), p = [];
  const r = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g; let m;
  while ((m = r.exec(y))) p.push(+m[1], +m[2], +m[3]);
  if (!p.length) throw new Error('STL dosyası okunamadı.');
  return [{ konum: new Float32Array(p), uclar: null, renk: null }];
}

/** Modeli oku: STEP/IGES/BREP (OpenCascade) ya da STL */
async function modelOku(d) {
  const u = uzanti(d.name), buf = await d.arrayBuffer();
  if (u === 'stl') return stlOku(buf);
  const occt = await occtKutuphane();
  const ayar = { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.0015, angularDeflection: 0.35 };
  const bayt = new Uint8Array(buf);
  const r = u === 'iges' || u === 'igs' ? occt.ReadIgesFile(bayt, ayar) : u === 'brep' || u === 'brp' ? occt.ReadBrepFile(bayt, ayar) : occt.ReadStepFile(bayt, ayar);
  if (!r || !r.success || !r.meshes || !r.meshes.length) throw new Error(`"${d.name}" okunamadı ya da içinde katı model yok.`);
  return r.meshes.map(m => ({ konum: new Float32Array(m.attributes.position.array), uclar: m.index ? new Uint32Array(m.index.array) : null, renk: m.color || null }));
}

/** Üçgen listesi, yüz normalleri ve kenarlar (keskin + yumuşak) */
function modelHazirla(parcalar) {
  let ucgenSay = 0;
  parcalar.forEach(p => ucgenSay += (p.uclar ? p.uclar.length : p.konum.length / 3) / 3);
  const T = new Float32Array(ucgenSay * 9), R = new Uint8Array(ucgenSay * 3);
  let t = 0;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of parcalar) {
    const n = (p.uclar ? p.uclar.length : p.konum.length / 3) / 3;
    const renk = p.renk ? p.renk.map(c => Math.round(c * 255)) : [196, 204, 214];
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        const vi = p.uclar ? p.uclar[i * 3 + k] : i * 3 + k;
        for (let e = 0; e < 3; e++) { const x = p.konum[vi * 3 + e]; T[t * 9 + k * 3 + e] = x; if (x < min[e]) min[e] = x; if (x > max[e]) max[e] = x; }
      }
      R.set(renk, t * 3); t++;
    }
  }
  const boyut = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1, q = 1e5 / boyut;
  const nokta = new Map(), N = new Float32Array(ucgenSay * 3), kenar = new Map();
  const id = (x, y, z) => { const a = `${Math.round(x * q)},${Math.round(y * q)},${Math.round(z * q)}`; let v = nokta.get(a); if (v === undefined) { v = nokta.size; nokta.set(a, v); } return v; };
  for (let i = 0; i < ucgenSay; i++) {
    const o = i * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], bx = T[o + 3], by = T[o + 4], bz = T[o + 5], cx = T[o + 6], cy = T[o + 7], cz = T[o + 8];
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const l = Math.hypot(nx, ny, nz) || 1; N[i * 3] = nx / l; N[i * 3 + 1] = ny / l; N[i * 3 + 2] = nz / l;
    const v = [id(ax, ay, az), id(bx, by, bz), id(cx, cy, cz)];
    if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
    for (let k = 0; k < 3; k++) {
      const a = v[k], b = v[(k + 1) % 3], kk = a < b ? a + '_' + b : b + '_' + a, k2 = (k + 1) % 3;
      let e = kenar.get(kk);
      if (!e) { e = { a: [T[o + k * 3], T[o + k * 3 + 1], T[o + k * 3 + 2]], b: [T[o + k2 * 3], T[o + k2 * 3 + 1], T[o + k2 * 3 + 2]], f: [] }; kenar.set(kk, e); }
      e.f.push(i);
    }
  }
  // keskin kenar: tek yüzlü ya da yüzler arası açı > 25°; yumuşak kenarlar silüet için saklanır
  const keskin = [], yumusak = [], esik = Math.cos(25 * Math.PI / 180);
  for (const e of kenar.values()) {
    if (e.f.length !== 2) { keskin.push(e); continue; }
    const [i, j] = e.f, c = N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2];
    (c < esik ? keskin : yumusak).push(e);
  }
  return { T, R, N, n: ucgenSay, keskin, yumusak, min, max, boyut: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
}

const vNorm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const vCapraz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vNokta = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Görünüş yönleri: F = bakana doğru (göz yönü), U = yukarı, R = sağ */
function gorunusler(yukari) {
  const g = yukari === 'z' ? {
    on: { ad: 'Ön görünüş', F: [0, -1, 0], U: [0, 0, 1] }, ust: { ad: 'Üst görünüş', F: [0, 0, 1], U: [0, 1, 0] },
    sol: { ad: 'Sol yan görünüş', F: [-1, 0, 0], U: [0, 0, 1] }, iso: { ad: 'İzometrik', F: vNorm([1, -1, 1]), U: [0, 0, 1] },
  } : {
    on: { ad: 'Ön görünüş', F: [0, 0, 1], U: [0, 1, 0] }, ust: { ad: 'Üst görünüş', F: [0, 1, 0], U: [0, 0, -1] },
    sol: { ad: 'Sol yan görünüş', F: [-1, 0, 0], U: [0, 1, 0] }, iso: { ad: 'İzometrik', F: vNorm([1, 1, 1]), U: [0, 1, 0] },
  };
  for (const v of Object.values(g)) { const d = vNokta(v.U, v.F); v.U = vNorm(v.U.map((x, i) => x - d * v.F[i])); v.R = vCapraz(v.U, v.F); }
  return g;
}
function gorunusKutu(m, g) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < m.T.length; i += 3) {
    const p = [m.T[i], m.T[i + 1], m.T[i + 2]], x = vNokta(p, g.R), y = vNokta(p, g.U);
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { w: x1 - x0 || 1, h: y1 - y0 || 1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

/** Görünüşü tuvale çiz: z-tamponlu üçgen doldurma + gizli kısımları gizlenmiş kenar çizgileri */
async function gorunusCiz(m, g, W, H, olcek, { golgeli = true, kalinlik = 1.6 } = {}) {
  const kutu = gorunusKutu(m, g);
  const t = tuval(W, H), c = t.getContext('2d'), img = c.createImageData(W, H), d = img.data;
  const z = new Float32Array(W * H).fill(-Infinity);
  d.fill(255);
  const P = (x, y, zz) => { const p = [x, y, zz]; return [W / 2 + (vNokta(p, g.R) - kutu.cx) * olcek, H / 2 - (vNokta(p, g.U) - kutu.cy) * olcek, vNokta(p, g.F)]; };
  const isik = vNorm(g.F.map((f, i) => f + 0.45 * g.U[i] - 0.3 * g.R[i]));
  const T = m.T;
  for (let i = 0; i < m.n; i++) {
    if (i % 20000 === 0) await nefes();
    const o = i * 9, a = P(T[o], T[o + 1], T[o + 2]), b = P(T[o + 3], T[o + 4], T[o + 5]), cc = P(T[o + 6], T[o + 7], T[o + 8]);
    const alan = (b[0] - a[0]) * (cc[1] - a[1]) - (b[1] - a[1]) * (cc[0] - a[0]);
    if (Math.abs(alan) < 1e-9) continue;
    let r = 255, gg = 255, bb = 255;
    if (golgeli) {
      const k = 0.42 + 0.58 * Math.abs(m.N[i * 3] * isik[0] + m.N[i * 3 + 1] * isik[1] + m.N[i * 3 + 2] * isik[2]);
      r = m.R[i * 3] * k; gg = m.R[i * 3 + 1] * k; bb = m.R[i * 3 + 2] * k;
    }
    const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], cc[0]))), maxX = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], cc[0])));
    const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], cc[1]))), maxY = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], cc[1])));
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((b[0] - px) * (cc[1] - py) - (b[1] - py) * (cc[0] - px)) / alan, w1 = ((cc[0] - px) * (a[1] - py) - (cc[1] - py) * (a[0] - px)) / alan, w2 = 1 - w0 - w1;
      if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
      const zz = w0 * a[2] + w1 * b[2] + w2 * cc[2], j = y * W + x;
      if (zz > z[j]) { z[j] = zz; d[j * 4] = r; d[j * 4 + 1] = gg; d[j * 4 + 2] = bb; }
    }
  }
  // kenarlar: keskin kenarlar + silüet (komşu yüzlerden biri bize, biri arkaya bakıyorsa)
  const pay = Math.max(...m.boyut) * 0.004 * 1, onYuz = i => m.N[i * 3] * g.F[0] + m.N[i * 3 + 1] * g.F[1] + m.N[i * 3 + 2] * g.F[2] > 0;
  const kenarlar = m.keskin.concat(m.yumusak.filter(e => onYuz(e.f[0]) !== onYuz(e.f[1])));
  const yr = kalinlik / 2;
  for (let s = 0; s < kenarlar.length; s++) {
    if (s % 20000 === 0) await nefes();
    const e = kenarlar[s], a = P(...e.a), b = P(...e.b);
    const adim = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2));
    for (let k = 0; k <= adim; k++) {
      const f = k / adim, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, zz = a[2] + (b[2] - a[2]) * f;
      for (let yy = Math.max(0, Math.round(y - yr)); yy <= Math.min(H - 1, Math.round(y + yr)); yy++)
        for (let xx = Math.max(0, Math.round(x - yr)); xx <= Math.min(W - 1, Math.round(x + yr)); xx++) {
          const j = yy * W + xx;
          if (zz >= z[j] - pay) d[j * 4] = d[j * 4 + 1] = d[j * 4 + 2] = 20;
        }
    }
  }
  c.putImageData(img, 0, 0);
  return t;
}

const sayiMm = x => x.toLocaleString('tr-TR', { maximumFractionDigits: x < 10 ? 2 : 1 });
/** Teknik resim sayfası: 4 görünüş + başlık kutusu (yatay kâğıt) */
async function modelSayfasi(m, a, ad, ilerle) {
  const [kW, kH] = KAGIT[a.kagit] || KAGIT.A4;
  const dpmm = +a.netlik / 25.4, W = Math.round(kW * dpmm), H = Math.round(kH * dpmm);
  const t = tuval(W, H), c = t.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  const k = 10 * dpmm, baslikH = 22 * dpmm, yaziH = 6 * dpmm, ic = 6 * dpmm;
  c.strokeStyle = '#000'; c.lineWidth = 0.5 * dpmm; c.strokeRect(k, k, W - 2 * k, H - 2 * k);
  const alanW = (W - 2 * k) / 2, alanH = (H - 2 * k - baslikH) / 2;
  const vw = Math.round(alanW - 2 * ic), vh = Math.round(alanH - 2 * ic - yaziH);
  const g = gorunusler(a.yukari);
  const kutular = Object.fromEntries(Object.entries(g).map(([k2, v]) => [k2, gorunusKutu(m, v)]));
  // dik görünüşler aynı ölçekte (1. açı izdüşüm yerleşimi: ön sol üstte, sol yan sağında, üst altında)
  const olcekDik = Math.min(...['on', 'sol', 'ust'].map(k2 => Math.min(vw / kutular[k2].w, vh / kutular[k2].h)));
  const olcekIso = Math.min(vw / kutular.iso.w, vh / kutular.iso.h);
  const sira = [['on', 0, 0], ['sol', 1, 0], ['ust', 0, 1], ['iso', 1, 1]];
  for (let i = 0; i < sira.length; i++) {
    const [an, sx, sy] = sira[i];
    await ilerle(0.2 + 0.7 * i / 4, g[an].ad + ' çiziliyor…');
    const v = await gorunusCiz(m, g[an], vw, vh, an === 'iso' ? olcekIso : olcekDik,
      { golgeli: a.stil === 'golgeli' || an === 'iso', kalinlik: Math.max(1, 0.25 * dpmm) });
    const x = k + sx * alanW + ic, y = k + sy * alanH + ic;
    c.drawImage(v, x, y);
    c.fillStyle = '#000'; c.font = `bold ${3.2 * dpmm}px "Segoe UI", Arial, sans-serif`; c.textAlign = 'center';
    c.fillText(g[an].ad, k + sx * alanW + alanW / 2, y + vh + 4.5 * dpmm);
  }
  c.lineWidth = 0.25 * dpmm; c.strokeStyle = '#999';
  c.beginPath(); c.moveTo(k + alanW, k); c.lineTo(k + alanW, k + 2 * alanH); c.moveTo(k, k + alanH); c.lineTo(W - k, k + alanH); c.stroke();
  // başlık kutusu
  const by = H - k - baslikH;
  c.strokeStyle = '#000'; c.lineWidth = 0.5 * dpmm; c.beginPath(); c.moveTo(k, by); c.lineTo(W - k, by); c.stroke();
  const o = olcekDik / dpmm, olcekMetin = o >= 1 ? `${Math.round(o * 10) / 10}:1` : `1:${Math.round(10 / o) / 10}`;
  const z = a.yukari === 'z', b = m.boyut;
  const satirlar = [
    ['Dosya', ad], ['Boyutlar (en × boy × derinlik)', `${sayiMm(b[0])} × ${sayiMm(b[z ? 2 : 1])} × ${sayiMm(b[z ? 1 : 2])} mm`],
    ['Ölçek (dik görünüşler)', olcekMetin + ' (yaklaşık)'], ['Tarih', new Date().toLocaleDateString('tr-TR')],
  ];
  c.textAlign = 'left';
  satirlar.forEach(([e, v], i) => {
    const x = k + 4 * dpmm + (i % 2) * (W - 2 * k) / 2, y = by + (i < 2 ? 9 : 18.5) * dpmm;
    c.fillStyle = '#666'; c.font = `${2.6 * dpmm}px "Segoe UI", Arial, sans-serif`; c.fillText(e, x, y - 3.6 * dpmm);
    c.fillStyle = '#000'; c.font = `bold ${3.4 * dpmm}px "Segoe UI", Arial, sans-serif`; c.fillText(String(v).slice(0, 60), x, y);
  });
  c.fillStyle = '#999'; c.font = `${2.2 * dpmm}px "Segoe UI", Arial, sans-serif`; c.textAlign = 'right';
  c.fillText('Türk Çakısı · 1. açı izdüşüm', W - k - 2 * dpmm, H - k - 2 * dpmm);
  return { t, kW, kH };
}

arac({
  id: 'model-pdf', grup: 'donustur', ikon: '🧊', ad: '3D modelden PDF\'e', kisa: 'STEP, IGES, STL görünüşleri',
  aciklama: 'SolidWorks ve diğer CAD programlarından kaydedilen 3D model dosyasını (STEP, IGES, STL) ön, üst, yan ve izometrik görünüşleriyle teknik resim sayfası yapar. Dış boyutlar da yazılır.',
  girdi: ['model3d'], anahtar: 'step stp iges igs stl 3d model solidworks cad pdf gorunus teknik resim izometrik parca', dugme: 'PDF yap',
  secenekler: [
    { id: 'kagit', ad: 'Kâğıt', tur: 'secim', v: 'A4', secenek: [['A4', 'A4'], ['A3', 'A3'], ['A2', 'A2']] },
    { id: 'stil', ad: 'Görünüm', tur: 'secim', v: 'teknik', secenek: [['teknik', 'Teknik (çizgi)'], ['golgeli', 'Hepsi gölgeli']] },
    { id: 'yukari', ad: 'Modelin yukarı ekseni', tur: 'secim', v: 'y', secenek: [['y', 'Y (SolidWorks)'], ['z', 'Z (diğer programlar)']], not: 'Görünüşler yan yatık çıkarsa bunu değiştir.' },
    { id: 'netlik', ad: 'Netlik', tur: 'secim', v: 200, secenek: [[150, 'Normal'], [200, 'İyi'], [300, 'Baskı']] },
    { id: 'cikti', ad: 'Sonuç', tur: 'secim', v: 'pdf', secenek: [['pdf', 'PDF'], ['png', 'PNG resim']] },
  ],
  async tek(d, a, c) {
    await c.ilerle(0.02, uzanti(d.name) === 'stl' ? 'Model okunuyor…' : 'Model okunuyor (ilk seferde okuyucu iner, biraz sürebilir)…');
    const m = modelHazirla(await modelOku(d));
    if (!m.n) throw new Error('Modelde yüzey bulunamadı.');
    const { t, kW, kH } = await modelSayfasi(m, a, d.name, c.ilerle);
    await c.ilerle(0.95, 'Kaydediliyor…');
    const bilgi = `${sayiMm(m.boyut[0])} × ${sayiMm(m.boyut[1])} × ${sayiMm(m.boyut[2])} mm`;
    const png = await tuvalBlob(t, 'png');
    if (a.cikti === 'png') return [{ ad: yeniAd(d.name, '', 'png'), blob: png, bilgi }];
    const { PDFDocument } = await pdfLib(), p = await PDFDocument.create();
    const img = await p.embedPng(new Uint8Array(await png.arrayBuffer()));
    p.addPage([kW * MM, kH * MM]).drawImage(img, { x: 0, y: 0, width: kW * MM, height: kH * MM });
    return [{ ad: yeniAd(d.name, '', 'pdf'), blob: await pdfBlob(p), bilgi }];
  },
});

// ---------- SolidWorks dosyasının önizleme resmi ----------
let _cadOn = null;
const cadOnizlemeKutuphane = () => _cadOn || (_cadOn = import(libUrl('lib/cad/cad-preview.mjs')).catch(e => { _cadOn = null; throw e; }));
arac({
  id: 'sw-onizleme', grup: 'donustur', ikon: '⚙️', ad: 'SolidWorks dosyasından PDF', kisa: 'SLDPRT, SLDASM, SLDDRW önizlemesi',
  aciklama: 'SolidWorks dosyasının (parça, montaj, teknik resim) içine kaydettiği önizleme resmini PDF ya da PNG yapar; SolidWorks gerekmez. Bu küçük bir önizlemedir. Net ve ölçekli çizim için SolidWorks\'te "Farklı Kaydet" ile teknik resmi DWG/DXF, modeli STEP olarak kaydedip diğer araçları kullan.',
  girdi: ['solidworks'], anahtar: 'solidworks sldprt sldasm slddrw onizleme resim pdf parca montaj teknik resim thumbnail', dugme: 'Önizlemeyi çıkar',
  secenekler: [
    { id: 'cikti', ad: 'Sonuç', tur: 'secim', v: 'pdf', secenek: [['pdf', 'PDF (A4)'], ['png', 'PNG resim']] },
  ],
  async tek(d, a, c) {
    await c.ilerle(0.1, 'Önizleme aranıyor…');
    const K = await cadOnizlemeKutuphane();
    let on = null;
    try { on = await K.extractPreview(new Uint8Array(await d.arrayBuffer()), { filename: d.name }); } catch { on = null; }
    if (!on || !on.data) throw new Error(`"${d.name}" içinde önizleme resmi bulunamadı. Dosyayı SolidWorks'te DWG/DXF (teknik resim) ya da STEP (3D model) olarak kaydedip diğer araçlarla PDF yapabilirsin.`);
    const tur = { png: 'image/png', jpeg: 'image/jpeg', jpg: 'image/jpeg', bmp: 'image/bmp', gif: 'image/gif' }[on.format] || 'image/png';
    const r = await resimAc(new File([on.data], 'onizleme.' + (on.format || 'png'), { type: tur }));
    const t = resimTuvale(r, r.width, r.height, '#fff');
    const png = await tuvalBlob(t, 'png'), bilgi = `önizleme ${t.width}×${t.height}`;
    const not = 'Bu, SolidWorks\'ün dosyaya kaydettiği küçük önizleme resmidir. Net çizim için dosyayı DWG/DXF ya da STEP olarak kaydedip "DWG/DXF\'ten PDF\'e" ya da "3D modelden PDF\'e" aracını kullan.';
    let sonuc;
    if (a.cikti === 'png') sonuc = [{ ad: yeniAd(d.name, 'onizleme', 'png'), blob: png, bilgi }];
    else {
      const { PDFDocument } = await pdfLib(), p = await PDFDocument.create();
      const img = await p.embedPng(new Uint8Array(await png.arrayBuffer()));
      const [pw, ph] = t.width >= t.height ? [A4[1], A4[0]] : A4;
      const s = p.addPage([pw, ph]), b = 15 * MM;
      const o = Math.min((pw - 2 * b) / t.width, (ph - 2 * b - 30) / t.height, 4);
      s.drawImage(img, { x: (pw - t.width * o) / 2, y: (ph - t.height * o) / 2 + 10, width: t.width * o, height: t.height * o });
      const yz = yaziTuvali(d.name, { boyut: 12, renk: '#333', kalin: true });
      const yimg = await p.embedPng(new Uint8Array(await (await tuvalBlob(yz, 'png')).arrayBuffer()));
      const yo = Math.min(1 / 4, (pw - 2 * b) / yz.width);
      s.drawImage(yimg, { x: (pw - yz.width * yo) / 2, y: b, width: yz.width * yo, height: yz.height * yo });
      sonuc = [{ ad: yeniAd(d.name, '', 'pdf'), blob: await pdfBlob(p), bilgi }];
    }
    sonuc.not = not;
    return sonuc;
  },
});
