// =============================================================
// Türk Çakısı - ortak yardımcılar
// Tüm işlemler cihazda yapılır; dosyalar hiçbir sunucuya gönderilmez.
// =============================================================

// ---------- Araç kaydı ----------
const ARACLAR = [];
const GRUPLAR = [
  { id: 'pdf', ad: 'PDF araçları', ikon: '📄' },
  { id: 'donustur', ad: 'Dönüştürücüler', ikon: '🔄' },
  { id: 'resim', ad: 'Resim araçları', ikon: '🖼️' },
  { id: 'tarayici', ad: 'Belge tarayıcı', ikon: '📷' },
  { id: 'qr', ad: 'QR kod', ikon: '🔳' },
  { id: 'medya', ad: 'Ses ve video', ikon: '🎬' },
  { id: 'metin', ad: 'Metin araçları', ikon: '🔤' },
  { id: 'hesap', ad: 'Birim ve hesap', ikon: '🧮' },
];
/**
 * arac({ id, ad, grup, ikon, aciklama, girdi: ['pdf','resim',...], mod: 'toplu'|'birlestir'|'tek'|'yok',
 *        enAz, enCok, secenekler: [...], ozel(kutu, dosyalar, ctx), calistir(dosyalar, ayar, ctx) | tek(dosya, ayar, ctx),
 *        yakinda: true, anahtar: 'arama kelimeleri' })
 */
function arac(t) {
  ARACLAR.push(Object.assign({ mod: 'toplu', enAz: 1, enCok: 500, secenekler: [], girdi: [], anahtar: '' }, t));
}

// ---------- Dosya türleri ----------
const UZANTI = {
  pdf: ['pdf'],
  resim: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif', 'avif', 'tif', 'tiff', 'ico', 'svg'],
  word: ['doc', 'docx', 'odt', 'rtf'],
  excel: ['xls', 'xlsx', 'ods', 'csv'],
  sunum: ['ppt', 'pptx', 'odp'],
  ses: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'wma'],
  video: ['mp4', 'mov', 'webm', 'mkv', 'avi', '3gp', 'm4v'],
  metin: ['txt', 'md', 'json', 'xml', 'html', 'htm'],
};
const TUR_AD = { pdf: 'PDF', resim: 'Resim', word: 'Word', excel: 'Excel', sunum: 'Sunum', ses: 'Ses', video: 'Video', metin: 'Metin', diger: 'Dosya' };
const TUR_IKON = { pdf: '📕', resim: '🖼️', word: '📘', excel: '📗', sunum: '📙', ses: '🎵', video: '🎞️', metin: '📝', diger: '📦' };

function uzanti(ad) { const m = /\.([a-z0-9]+)$/i.exec(ad || ''); return m ? m[1].toLowerCase() : ''; }
function dosyaTuru(d) {
  const u = uzanti(d.name), t = d.type || '';
  for (const [k, l] of Object.entries(UZANTI)) if (l.includes(u)) return k;
  if (t === 'application/pdf') return 'pdf';
  if (t.startsWith('image/')) return 'resim';
  if (t.startsWith('audio/')) return 'ses';
  if (t.startsWith('video/')) return 'video';
  if (t.startsWith('text/')) return 'metin';
  return 'diger';
}
const anaAd = ad => (ad || 'dosya').replace(/\.[^.]+$/, '');
/** "tatil.jpg" + "kucuk" + "webp" → "tatil-kucuk.webp" */
function yeniAd(ad, ek, son) { return `${anaAd(ad)}${ek ? '-' + ek : ''}.${son || uzanti(ad) || 'bin'}`; }

function boyutYaz(b) {
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(b < 10240 ? 1 : 0).replace('.', ',') + ' KB';
  return (b / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';
}

// ---------- Kütüphaneleri gerektiğinde yükle ----------
const _yuklenen = {};
function scriptYukle(yol) {
  if (!_yuklenen[yol]) _yuklenen[yol] = new Promise((ok, hata) => {
    const s = document.createElement('script');
    s.src = yol; s.onload = ok; s.onerror = () => { delete _yuklenen[yol]; hata(new Error('Kütüphane yüklenemedi: ' + yol + ' (ilk kullanımda internet gerekir)')); };
    document.head.appendChild(s);
  });
  return _yuklenen[yol];
}
async function pdfLib() { await scriptYukle('lib/pdf-lib.min.js'); return window.PDFLib; }
async function jszip() { await scriptYukle('lib/jszip.min.js'); return window.JSZip; }
let _pdfjs = null;
async function pdfjs() {
  if (!_pdfjs) {
    _pdfjs = import(new URL('lib/pdfjs/pdf.min.mjs', document.baseURI).href).then(m => {
      m.GlobalWorkerOptions.workerSrc = new URL('lib/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      return m;
    });
  }
  return _pdfjs;
}

// ---------- PDF yardımcıları ----------
async function baytlar(d) { return new Uint8Array(await d.arrayBuffer()); }

/** pdf-lib belgesi (düzenlemek için) */
async function pdfDuzenle(d) {
  const { PDFDocument } = await pdfLib();
  try { return await PDFDocument.load(await baytlar(d), { ignoreEncryption: true }); }
  catch (e) { throw new Error(`"${d.name}" açılamadı. Dosya bozuk ya da şifreli olabilir.`); }
}
/** pdf.js belgesi (sayfaları çizmek, yazı okumak için) */
async function pdfOku(d, sifre) {
  const lib = await pdfjs();
  const kok = new URL('lib/pdfjs/', document.baseURI).href;
  try {
    return await lib.getDocument({ data: await baytlar(d), password: sifre, cMapUrl: kok + 'cmaps/', cMapPacked: true, standardFontDataUrl: kok + 'standard_fonts/', isEvalSupported: false }).promise;
  } catch (e) {
    if (e && e.name === 'PasswordException') throw new Error(`"${d.name}" şifreli. Önce şifresini kaldırman gerekir.`);
    throw new Error(`"${d.name}" okunamadı. Dosya bozuk olabilir.`);
  }
}
/** Sayfayı tuvale çiz. olcek 1 = 72 dpi */
async function sayfaCiz(belge, no, olcek, beyazZemin = true) {
  const s = await belge.getPage(no);
  const g = s.getViewport({ scale: olcek });
  const t = document.createElement('canvas');
  t.width = Math.max(1, Math.round(g.width)); t.height = Math.max(1, Math.round(g.height));
  const c = t.getContext('2d');
  if (beyazZemin) { c.fillStyle = '#fff'; c.fillRect(0, 0, t.width, t.height); }
  // intent 'print': pdf.js ekran kareleri (requestAnimationFrame) beklemesin; uygulama arka plandayken de çizsin
  await s.render({ canvasContext: c, viewport: g, intent: 'print' }).promise;
  s.cleanup();
  return t;
}
async function pdfBlob(belge) { return new Blob([await belge.save()], { type: 'application/pdf' }); }

/**
 * "1-3, 5, 8-" gibi yazıyı sayfa listelerine çevirir (1'den başlar).
 * Her virgül ayrı bir grup döndürür: [[1,2,3],[5],[8,9,10]]
 */
function araliklar(yazi, toplam) {
  const gruplar = [];
  for (const parca of String(yazi || '').split(/[,;]+/)) {
    const p = parca.trim();
    if (!p) continue;
    const m = /^(\d*)\s*[-–]\s*(\d*)$/.exec(p);
    let a, b;
    if (m) { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : toplam; }
    else if (/^\d+$/.test(p)) { a = b = +p; }
    else throw new Error(`"${p}" anlaşılamadı. Örnek: 1-3, 5, 8-10`);
    a = Math.max(1, a); b = Math.min(toplam, b);
    const g = [];
    if (a <= b) for (let i = a; i <= b; i++) g.push(i); else for (let i = a; i >= b; i--) g.push(i);
    if (!g.length) throw new Error(`"${p}" bu belgede yok (belge ${toplam} sayfa).`);
    gruplar.push(g);
  }
  if (!gruplar.length) throw new Error('Sayfa aralığını yaz. Örnek: 1-3, 5');
  return gruplar;
}

// ---------- Resim yardımcıları ----------
/** Her türlü resmi (HEIC dahil) çizilebilir hale getirir. EXIF yönünü uygular. */
async function resimAc(d) {
  try {
    return await createImageBitmap(d, { imageOrientation: 'from-image' });
  } catch (e) {
    const u = uzanti(d.name);
    if (u === 'heic' || u === 'heif' || /hei[cf]/.test(d.type)) {
      await scriptYukle('lib/heic2any.min.js');
      let j = await window.heic2any({ blob: d, toType: 'image/jpeg', quality: 0.95 });
      if (Array.isArray(j)) j = j[0];
      return await createImageBitmap(j);
    }
    // SVG gibi türler için <img> ile dene
    const url = URL.createObjectURL(d);
    try {
      const img = await new Promise((ok, hata) => { const i = new Image(); i.onload = () => ok(i); i.onerror = hata; i.src = url; });
      const w = img.naturalWidth || 1024, h = img.naturalHeight || 1024;
      const t = tuval(w, h); t.getContext('2d').drawImage(img, 0, 0, w, h);
      return await createImageBitmap(t);
    } catch { throw new Error(`"${d.name}" resim olarak açılamadı.`); }
    finally { URL.revokeObjectURL(url); }
  }
}
function tuval(w, h) { const t = document.createElement('canvas'); t.width = Math.max(1, Math.round(w)); t.height = Math.max(1, Math.round(h)); return t; }
function resimTuvale(r, w = r.width, h = r.height, zemin) {
  const t = tuval(w, h), c = t.getContext('2d');
  if (zemin) { c.fillStyle = zemin; c.fillRect(0, 0, t.width, t.height); }
  c.imageSmoothingQuality = 'high';
  c.drawImage(r, 0, 0, t.width, t.height);
  return t;
}
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain' };
function tuvalBlob(t, bicim = 'png', kalite = 0.9) {
  const tur = MIME[bicim] || 'image/png';
  return new Promise((ok, hata) => t.toBlob(b => b ? ok(b) : hata(new Error('Resim kaydedilemedi (çok büyük olabilir).')), tur, kalite));
}
/** Girdi biçimini koru (desteklenmiyorsa JPG/PNG seç) */
function ciktiBicimi(d, saydamOlabilir) {
  const u = uzanti(d.name);
  if (u === 'jpg' || u === 'jpeg') return 'jpg';
  if (u === 'png' || u === 'webp') return u;
  return saydamOlabilir ? 'png' : 'jpg';
}
/** Büyük resimlerde tarayıcı sınırını aşmamak için */
function sinirla(w, h, enCok = 16000, alan = 120e6) {
  let o = Math.min(1, enCok / Math.max(w, h), Math.sqrt(alan / (w * h)));
  return [Math.max(1, Math.round(w * o)), Math.max(1, Math.round(h * o))];
}

/** Yazıyı (Türkçe karakterli) şeffaf PNG tuvaline çizer: PDF'e resim olarak gömmek için */
function yaziTuvali(yazi, { boyut = 48, renk = '#000', kalin = true, olcek = 4 } = {}) {
  const font = `${kalin ? 'bold ' : ''}${boyut * olcek}px "Segoe UI", Roboto, Arial, sans-serif`;
  const o = tuval(10, 10).getContext('2d');
  o.font = font;
  const g = Math.ceil(o.measureText(yazi).width) + 4 * olcek, y = Math.ceil(boyut * olcek * 1.3);
  const t = tuval(g, y), c = t.getContext('2d');
  c.font = font; c.fillStyle = renk; c.textBaseline = 'middle';
  c.fillText(yazi, 2 * olcek, y / 2);
  return t;
}

// ---------- Küçük resim (önizleme) ----------
async function onizleme(d, kenar = 160) {
  const tur = dosyaTuru(d);
  try {
    if (tur === 'resim') {
      const r = await resimAc(d);
      const o = Math.min(1, kenar / Math.max(r.width, r.height));
      const t = resimTuvale(r, r.width * o, r.height * o); r.close && r.close();
      return t;
    }
    if (tur === 'pdf') {
      const b = await pdfOku(d);
      const s = await b.getPage(1), g = s.getViewport({ scale: 1 });
      const t = await sayfaCiz(b, 1, kenar / Math.max(g.width, g.height));
      b.destroy();
      return t;
    }
  } catch (e) { /* önizleme olmasa da olur */ }
  return null;
}

// ---------- Renk ----------
function hexRgb(h) { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
