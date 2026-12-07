// =============================================================
// Türk Çakısı - WhatsApp sticker yapıcı
// Fotoğraf → (isteğe bağlı) yapay zekâyla kişiyi ayır → şekil, kenar, yazı → 512×512 WebP/PNG.
// Hepsi cihazda çalışır. Yazı tipleri lib/yazi (SIL Open Font License).
// =============================================================

const STK = 512, STK_PAY = 16; // WhatsApp: 512×512, kenarda 16 px boşluk
const STK_FONTLAR = [
  { id: 'luckiestguy', aile: 'Luckiest Guy', ad: 'Tombul' },
  { id: 'anton', aile: 'Anton', ad: 'Manşet' },
  { id: 'bangers', aile: 'Bangers', ad: 'Çizgi roman' },
  { id: 'baloo2', aile: 'Baloo 2', ad: 'Yuvarlak' },
  { id: 'lobster', aile: 'Lobster', ad: 'Süslü' },
  { id: 'pacifico', aile: 'Pacifico', ad: 'El yazısı' },
  { id: 'caveat', aile: 'Caveat', ad: 'Kalem' },
  { id: 'klasik', aile: null, ad: 'Klasik' },
];
const STK_ARALIK = {
  temel: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
  ek: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF',
};
let _stkFont = null;
function stickerFontlari() {
  if (!_stkFont) _stkFont = Promise.all(STK_FONTLAR.filter(f => f.aile).flatMap(f => [['', 'temel'], ['-ext', 'ek']].map(([ek, a]) => {
    const yuz = new FontFace('TC ' + f.aile, `url(${new URL(`lib/yazi/${f.id}${ek}.woff2`, document.baseURI).href})`, { unicodeRange: STK_ARALIK[a] });
    document.fonts.add(yuz);
    return yuz.load().catch(() => null);
  })));
  return _stkFont;
}
function stkFont(id, px) {
  const f = STK_FONTLAR.find(x => x.id === id) || STK_FONTLAR[0];
  return f.aile ? `${px}px "TC ${f.aile}", sans-serif` : `900 ${px}px "Arial Black", "Segoe UI", Roboto, sans-serif`;
}

// ---------- Şekiller ----------
const STK_SEKILLER = [['serbest', '✂️ Serbest'], ['daire', '⚪ Daire'], ['kare', '⬜ Kare'], ['kalp', '❤️ Kalp'], ['yildiz', '⭐ Yıldız'], ['balon', '💬 Balon']];
function stkYol(sekil, S, pay) {
  const p = new Path2D(), m = S / 2, r = S / 2 - pay;
  if (sekil === 'daire') p.arc(m, m, r, 0, Math.PI * 2);
  else if (sekil === 'kare') p.roundRect(pay, pay, S - 2 * pay, S - 2 * pay, r * 0.22);
  else if (sekil === 'kalp') {
    // klasik kalp eğrisi, kutuya sığdırılmış
    const n = 120;
    for (let i = 0; i <= n; i++) {
      const t = i / n * Math.PI * 2;
      const x = 16 * Math.sin(t) ** 3, y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      const X = m + x / 17 * r, Y = m + (y + 2) / 17 * r;
      i ? p.lineTo(X, Y) : p.moveTo(X, Y);
    }
    p.closePath();
  } else if (sekil === 'yildiz') {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.52 : r;
      const X = m + Math.cos(a) * rr, Y = m + 0.06 * r + Math.sin(a) * rr;
      i ? p.lineTo(X, Y) : p.moveTo(X, Y);
    }
    p.closePath();
  } else if (sekil === 'balon') {
    const g = S - 2 * pay, y = g * 0.8;
    p.roundRect(pay, pay, g, y, g * 0.2);
    p.moveTo(pay + g * 0.22, pay + y - 2); p.lineTo(pay + g * 0.12, S - pay); p.lineTo(pay + g * 0.42, pay + y - 2); p.closePath();
  }
  return p;
}

// ---------- Çizim ----------
/** Saydam katmanın çevresine kalın kenar (klasik sticker beyaz çerçevesi) */
function stkKenar(katman, kalin, renk) {
  const S = katman.width, o = tuval(S, S), g = o.getContext('2d');
  const halka = [1, 0.66, 0.33];
  for (const h of halka) {
    const r = kalin * h, n = Math.max(12, Math.round(r * 2.2));
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; g.drawImage(katman, Math.cos(a) * r, Math.sin(a) * r); }
  }
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = renk; g.fillRect(0, 0, S, S);
  return o;
}
function stkResimKutusu(st, S) {
  const k = S / STK, r = st.resim, sinir = S - 2 * (STK_PAY + st.kenar) * k;
  const kapla = st.sekil !== 'serbest' && !st.kesik;
  const o = (kapla ? Math.max : Math.min)(sinir / r.width, sinir / r.height) * st.olcek;
  const w = r.width * o, h = r.height * o;
  return { x: S / 2 + st.ix * k - w / 2, y: S / 2 + st.iy * k - h / 2, w, h };
}
function stickerCiz(st, S = STK) {
  const k = S / STK, t = tuval(S, S), g = t.getContext('2d');
  g.imageSmoothingQuality = 'high';
  if (st.resim) {
    const R = tuval(S, S), rg = R.getContext('2d'), b = stkResimKutusu(st, S);
    rg.imageSmoothingQuality = 'high';
    rg.drawImage(st.resim, b.x, b.y, b.w, b.h);
    if (st.sekil === 'serbest') {
      if (st.kenar > 0) g.drawImage(stkKenar(R, st.kenar * k, st.kenarRenk), 0, 0);
      g.drawImage(R, 0, 0);
    } else {
      const pay = (STK_PAY + st.kenar / 2) * k, yol = stkYol(st.sekil, S, pay);
      g.save(); g.clip(yol);
      if (st.zeminRenkli) { g.fillStyle = st.zeminRenk; g.fill(yol); }
      g.drawImage(R, 0, 0);
      g.restore();
      if (st.kenar > 0) { g.lineWidth = st.kenar * k; g.lineJoin = 'round'; g.strokeStyle = st.kenarRenk; g.stroke(yol); }
    }
  }
  st.yazilar.forEach(y => yaziCiz(g, y, k));
  return t;
}
function yaziSatirlari(y) { return String(y.metin || '').split('\n'); }
function yaziOlc(y, k = 1) {
  const g = yaziOlc.g || (yaziOlc.g = tuval(4, 4).getContext('2d'));
  // Sticker'dan taşmasın: çok uzun yazıyı sığacak kadar küçült
  let px = y.boyut * k;
  g.font = stkFont(y.font, px);
  const s = yaziSatirlari(y), olc = () => Math.max(1, ...s.map(x => g.measureText(x).width));
  let w = olc();
  const sinir = (STK - 2 * STK_PAY) * k - y.kenarK * 2 * k;
  if (w > sinir) { px *= sinir / w; g.font = stkFont(y.font, px); w = olc(); }
  const sh = px * 1.12;
  return { w: w + y.kenarK * 2 * k, h: s.length * sh + y.kenarK * 2 * k, sh, s, px };
}
function yaziCiz(g, y, k) {
  if (!String(y.metin || '').trim()) return;
  const o = yaziOlc(y, k);
  g.save();
  g.translate(y.x * k, y.y * k); g.rotate(y.aci * Math.PI / 180);
  g.font = stkFont(y.font, o.px);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.miterLimit = 2;
  o.s.forEach((satir, i) => {
    const yy = (i - (o.s.length - 1) / 2) * o.sh;
    if (y.kenarK > 0) { g.lineWidth = y.kenarK * 2 * k; g.strokeStyle = y.kenarRenk; g.strokeText(satir, 0, yy); }
    g.fillStyle = y.renk; g.fillText(satir, 0, yy);
  });
  g.restore();
}
function yaziBul(st, x, y) {
  for (let i = st.yazilar.length - 1; i >= 0; i--) {
    const z = st.yazilar[i], o = yaziOlc(z), a = -z.aci * Math.PI / 180;
    const dx = x - z.x, dy = y - z.y, lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(lx) <= o.w / 2 + 10 && Math.abs(ly) <= o.h / 2 + 10) return i;
  }
  return -1;
}

/** Yapay zekâ maskesiyle kişiyi/nesneyi kes, boşlukları kırp */
async function stkKes(kaynak, tur, durum) {
  const W = kaynak.width, H = kaynak.height;
  const mask = await arkaPlanMaskesi(kaynak, tur, (o, y) => { durum(y || 'Ayrılıyor…', o); return new Promise(r => setTimeout(r, 0)); });
  durum('Kenarlar düzeltiliyor…', 0.92);
  const t = kopyaTuval(kaynak), g = t.getContext('2d'), v = g.getImageData(0, 0, W, H), p = v.data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let i = 0; i < W * H; i++) {
    let a = mask[i];
    a = a < 30 ? 0 : a > 225 ? 255 : (a - 30) * 255 / 195; // saçak/sis kalmasın
    p[i * 4 + 3] = Math.min(p[i * 4 + 3], a);
    if (a > 110) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0 || (x1 - x0) * (y1 - y0) < W * H * 0.004) throw new Error('Fotoğrafta ayrılacak bir ' + (tur === 'kisi' ? 'kişi' : 'nesne') + ' bulunamadı.' + (tur === 'kisi' ? ' "Nesneyi ayır"ı dene.' : ''));
  g.putImageData(v, 0, 0);
  const p_ = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02);
  x0 = Math.max(0, x0 - p_); y0 = Math.max(0, y0 - p_); x1 = Math.min(W - 1, x1 + p_); y1 = Math.min(H - 1, y1 + p_);
  const k = tuval(x1 - x0 + 1, y1 - y0 + 1);
  k.getContext('2d').drawImage(t, x0, y0, k.width, k.height, 0, 0, k.width, k.height);
  return k;
}

// ---------- Araç ----------
arac({
  id: 'sticker', grup: 'resim', ikon: '😎', ad: 'WhatsApp sticker yap', kisa: 'Fotoğraftan çıkartma, yazılı',
  aciklama: 'Fotoğrafından WhatsApp çıkartması (sticker) yapar: istersen yapay zekâ kişiyi arka plandan ayırır, şekil ve beyaz kenar seçersin, istediğin yazı tipiyle yazı eklersin. Sonuç 512×512, WhatsApp\'ın istediği ölçüde.',
  girdi: ['resim'], mod: 'tek', enCok: 1, dugme: '✅ Sticker\'ı hazırla',
  anahtar: 'sticker stiker cikartma çıkartma whatsapp telegram yazi ekle kisi kes arka plan sil emoji komik caps meme',
  dosyaNotu: 'Bir fotoğraf seç (yüzü/kişiyi net görünen fotoğraflar en iyi sonucu verir)',
  ozel(kutu, dosyalar, c) {
    if (!dosyalar.length) { kutu.hidden = true; return; }
    const d = dosyalar[0];
    // Aynı fotoğrafa dönüldüyse tasarımı koru
    if (!c.stk || c.stkDosya !== d) {
      c.stkDosya = d;
      c.stk = { kaynak: null, kesik: null, resim: null, mod: 'yok', sekil: 'serbest', kenar: 10, kenarRenk: '#ffffff', zeminRenkli: true, zeminRenk: '#ffffff', olcek: 1, ix: 0, iy: 0, yazilar: [], secili: -1 };
    }
    const st = c.stk;
    stickerFontlari().then(() => yenile());

    kutu.append(el('b', 'kart-baslik', '🎨 Sticker\'ını tasarla'));
    const ekran = tuval(STK, STK); ekran.className = 'stk-tuval';
    const sahne = el('div', 'stk-sahne'); sahne.append(ekran);
    kutu.append(sahne, el('p', 'not stk-ipucu', 'Resmi parmağınla/fareyle kaydır, iki parmakla büyüt. Yazıya dokunup sürükleyerek yerini değiştir.'));

    const bolum = (baslik) => { const b = el('div', 'stk-bolum'); b.append(el('b', null, baslik)); kutu.append(b); return b; };
    const segment = (liste, deger, sec) => {
      const s = el('div', 'stk-secenek');
      liste.forEach(([id, ad]) => {
        const b = el('button', 'kucuk-dugme' + (deger() === id ? ' secili' : ''), ad); b.type = 'button';
        b.onclick = e => { e.preventDefault(); sec(id); s.querySelectorAll('button').forEach(x => x.classList.toggle('secili', x === b)); };
        s.append(b);
      });
      return s;
    };
    const kaydirici = (ad, min, max, deger, deg, birim = '') => {
      const l = el('label', 'stk-kaydir'), r = el('input'), o = el('output', null, deger() + birim);
      r.type = 'range'; r.min = min; r.max = max; r.step = 1; r.value = deger();
      r.oninput = () => { deg(+r.value); o.textContent = r.value + birim; };
      l.append(el('span', null, ad), r, o);
      l.ayarla = v => { r.value = v; o.textContent = v + birim; };
      return l;
    };
    const renkSec = (ad, deger, deg) => {
      const l = el('label', 'stk-renk'), r = el('input'); r.type = 'color'; r.value = deger();
      r.oninput = () => deg(r.value);
      l.append(r, el('span', null, ad));
      l.ayarla = v => { r.value = v; };
      return l;
    };

    // 1) Arka plan
    const b1 = bolum('1 · Arka plan');
    const durum = el('div', 'stk-durum');
    const arkaSec = segment([['yok', '🖼️ Olduğu gibi'], ['kisi', '🧍 Sadece kişi'], ['hepsi', '📦 Nesneyi ayır']], () => st.mod, async id => {
      if (id === 'yok') { st.mod = 'yok'; st.resim = st.kaynak; st.kesik = null; ortala(); return; }
      if (!st.kaynak || st.isliyor) return;
      st.isliyor = true; arkaSec.classList.add('kapali');
      try {
        const yaz = (y, o) => { durum.hidden = false; durum.textContent = '⏳ ' + y + (o ? ` (%${Math.round(o * 100)})` : ''); };
        yaz(id === 'kisi' ? 'Kişi ayrılıyor… (ilk seferde yapay zekâ modeli iner)' : 'Nesne ayrılıyor… (ilk seferde ~176 MB model iner)');
        st.kesik = await stkKes(st.kaynak, id, yaz);
        st.mod = id; st.resim = st.kesik;
        if (st.sekil !== 'serbest') st.zeminRenkli = true;
        durum.hidden = true;
        ortala();
      } catch (e) {
        durum.hidden = false; durum.textContent = '⚠️ ' + (aiHata(e, 'Arka plan silme').message);
        arkaSec.querySelectorAll('button').forEach((x, i) => x.classList.toggle('secili', i === ['yok', 'kisi', 'hepsi'].indexOf(st.mod)));
      } finally { st.isliyor = false; arkaSec.classList.remove('kapali'); }
    });
    durum.hidden = true;
    b1.append(arkaSec, durum);

    // 2) Şekil
    const b2 = bolum('2 · Şekil ve kenar');
    const zeminSatir = el('div', 'stk-satir');
    b2.append(segment(STK_SEKILLER, () => st.sekil, id => { st.sekil = id; zeminSatir.hidden = id === 'serbest'; yenile(); }));
    const kenarK = kaydirici('Kenar kalınlığı', 0, 30, () => st.kenar, v => { st.kenar = v; yenile(); }, ' px');
    const satir1 = el('div', 'stk-satir');
    satir1.append(renkSec('Kenar rengi', () => st.kenarRenk, v => { st.kenarRenk = v; yenile(); }));
    const zeminOnay = el('label', 'stk-onay'), zo = el('input'); zo.type = 'checkbox'; zo.checked = st.zeminRenkli;
    zo.onchange = () => { st.zeminRenkli = zo.checked; yenile(); };
    zeminOnay.append(zo, el('span', null, 'Şeklin içi renkli'));
    zeminSatir.append(zeminOnay, renkSec('İç renk', () => st.zeminRenk, v => { st.zeminRenk = v; st.zeminRenkli = zo.checked = true; yenile(); }));
    zeminSatir.hidden = st.sekil === 'serbest';
    const buyukluk = kaydirici('Resmin büyüklüğü', 30, 300, () => Math.round(st.olcek * 100), v => { st.olcek = v / 100; yenile(); }, '%');
    const ortaDugme = el('button', 'kucuk-dugme', '🎯 Ortala'); ortaDugme.type = 'button';
    ortaDugme.onclick = e => { e.preventDefault(); ortala(); };
    const satir2 = el('div', 'stk-satir'); satir2.append(ortaDugme);
    b2.append(kenarK, satir1, zeminSatir, buyukluk, satir2);

    // 3) Yazı
    const b3 = bolum('3 · Yazı');
    const yaziListe = el('div', 'stk-secenek');
    const ekle = el('button', 'kucuk-dugme', '➕ Yazı ekle'); ekle.type = 'button';
    const duzen = el('div', 'stk-yazi-duzen');
    b3.append(el('div', 'stk-satir'), duzen);
    b3.children[1].append(ekle, yaziListe);
    ekle.onclick = e => {
      e.preventDefault();
      const onceki = st.yazilar[st.secili];
      const ust = st.yazilar.some(y => y.y > 300);
      st.yazilar.push(Object.assign({ metin: 'Yazı', font: 'luckiestguy', boyut: 72, renk: '#ffffff', kenarRenk: '#000000', kenarK: 7, aci: 0 },
        onceki ? { font: onceki.font, renk: onceki.renk, kenarRenk: onceki.kenarRenk, kenarK: onceki.kenarK } : {},
        { x: 256, y: ust ? 80 : 440 }));
      st.secili = st.yazilar.length - 1;
      yaziPaneli(true); yenile();
    };
    function yaziPaneli(odakla) {
      yaziListe.replaceChildren(...st.yazilar.map((y, i) => {
        const b = el('button', 'kucuk-dugme' + (i === st.secili ? ' secili' : ''), '✏️ ' + (String(y.metin).split('\n')[0].slice(0, 12) || 'Yazı'));
        b.type = 'button'; b.onclick = e => { e.preventDefault(); st.secili = i; yaziPaneli(); yenile(); };
        return b;
      }));
      duzen.replaceChildren();
      const y = st.yazilar[st.secili];
      if (!y) { duzen.append(el('p', 'not', 'Sticker\'a yazı koymak için "Yazı ekle"ye bas.')); return; }
      const alan = el('textarea', 'metin-alani stk-metin'); alan.rows = 2; alan.value = y.metin; alan.placeholder = 'Yazını buraya yaz (alt satır için Enter)';
      alan.oninput = () => { y.metin = alan.value; yaziListe.children[st.secili].textContent = '✏️ ' + (alan.value.split('\n')[0].slice(0, 12) || 'Yazı'); yenile(); };
      const fontlar = el('div', 'stk-fontlar');
      STK_FONTLAR.forEach(f => {
        const b = el('button', 'stk-font' + (y.font === f.id ? ' secili' : ''));
        b.type = 'button'; b.style.font = stkFont(f.id, 20);
        b.append(document.createTextNode('Ağ Şü'), el('small', null, f.ad));
        b.onclick = e => { e.preventDefault(); y.font = f.id; fontlar.querySelectorAll('button').forEach(x => x.classList.toggle('secili', x === b)); yenile(); };
        fontlar.append(b);
      });
      const renkler = el('div', 'stk-satir');
      renkler.append(renkSec('Yazı rengi', () => y.renk, v => { y.renk = v; yenile(); }), renkSec('Kenar rengi', () => y.kenarRenk, v => { y.kenarRenk = v; yenile(); }));
      const hizli = el('div', 'stk-hizli');
      [['#ffffff', '#000000'], ['#000000', '#ffffff'], ['#ffd400', '#000000'], ['#e30a17', '#ffffff'], ['#ffffff', '#e30a17'], ['#00c853', '#ffffff'], ['#2979ff', '#ffffff'], ['#ff4fa3', '#ffffff']].forEach(([r, k]) => {
        const b = el('button', 'stk-renk-hazir'); b.type = 'button'; b.title = 'Hazır renk';
        b.style.background = r; b.style.boxShadow = `inset 0 0 0 3px ${k}`;
        b.onclick = e => { e.preventDefault(); y.renk = r; y.kenarRenk = k; yaziPaneli(); yenile(); };
        hizli.append(b);
      });
      const sil = el('button', 'kucuk-dugme', '🗑️ Bu yazıyı sil'); sil.type = 'button';
      sil.onclick = e => { e.preventDefault(); st.yazilar.splice(st.secili, 1); st.secili = st.yazilar.length - 1; yaziPaneli(); yenile(); };
      const ortaY = el('button', 'kucuk-dugme', '↔️ Yatayda ortala'); ortaY.type = 'button';
      ortaY.onclick = e => { e.preventDefault(); y.x = 256; yenile(); };
      const alt = el('div', 'stk-satir'); alt.append(ortaY, sil);
      duzen.append(alan, el('span', 'stk-etiket', 'Yazı tipi'), fontlar,
        kaydirici('Yazı boyutu', 16, 200, () => y.boyut, v => { y.boyut = v; yenile(); }, ' px'),
        renkler, hizli,
        kaydirici('Yazı kenarı', 0, 20, () => y.kenarK, v => { y.kenarK = v; yenile(); }, ' px'),
        kaydirici('Eğim', -45, 45, () => y.aci, v => { y.aci = v; yenile(); }, '°'),
        alt);
      if (odakla) { alan.focus(); alan.select(); }
    }

    // WhatsApp'a ekleme anlatımı
    const nasil = el('details', 'stk-nasil');
    nasil.innerHTML = `<summary>📲 Sticker WhatsApp'a nasıl eklenir?</summary>
      <ol>
        <li>Tasarım bitince aşağıdaki <b>✅ Sticker'ı hazırla</b> düğmesine bas, sonra <b>⬇️ İndir</b> ile <b>PNG</b> dosyasını telefona kaydet.</li>
        <li>WhatsApp'ta bir sohbet aç → yazı kutusundaki <b>😊</b> → alttan <b>Çıkartmalar</b> sekmesi.</li>
        <li><b>➕ Oluştur</b> (Çıkartma oluştur) → kaydettiğin resmi seç → WhatsApp kendi düzenleyicisini açar, bir şey değiştirmeden <b>Gönder</b>'e bas.</li>
        <li>Gönderdiğin sticker'a basılı tut → <b>⭐ Favorilere ekle</b>. Artık hep çıkartma listende durur.</li>
      </ol>
      <p class="not">Bilgisayarda WhatsApp Web/masaüstünde de aynı yol var: 😊 → Çıkartmalar → Oluştur. "📤 Paylaş" ile WhatsApp'a gönderirsen normal fotoğraf olarak gider; sticker için yukarıdaki yolu kullan.</p>`;
    kutu.append(nasil);

    // ----- Ekran ve dokunma -----
    function ortala() { st.olcek = 1; st.ix = 0; st.iy = 0; buyukluk.ayarla(100); yenile(); }
    let bekliyor = false;
    function yenile() {
      if (bekliyor) return; bekliyor = true;
      requestAnimationFrame(() => {
        bekliyor = false;
        const t = stickerCiz(st), g = ekran.getContext('2d');
        g.clearRect(0, 0, STK, STK); g.drawImage(t, 0, 0);
        const y = st.yazilar[st.secili];
        if (y && String(y.metin).trim()) {
          const o = yaziOlc(y);
          g.save(); g.translate(y.x, y.y); g.rotate(y.aci * Math.PI / 180);
          g.strokeStyle = '#e30a17'; g.lineWidth = 2; g.setLineDash([7, 5]);
          g.strokeRect(-o.w / 2 - 6, -o.h / 2 - 6, o.w + 12, o.h + 12); g.restore();
        }
      });
    }
    c.stkYenile = yenile;
    const nokta = e => { const r = ekran.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * STK, (e.clientY - r.top) / r.height * STK]; };
    const parmaklar = new Map();
    let surukle = null, sikistir = null;
    ekran.addEventListener('pointerdown', e => {
      e.preventDefault(); ekran.setPointerCapture(e.pointerId);
      parmaklar.set(e.pointerId, nokta(e));
      if (parmaklar.size === 2) {
        const [a, b] = [...parmaklar.values()];
        sikistir = { u: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, o: st.olcek }; surukle = null; return;
      }
      const [x, y] = nokta(e), i = yaziBul(st, x, y);
      if (i >= 0) {
        if (i !== st.secili) { st.secili = i; yaziPaneli(); }
        surukle = { tur: 'yazi', z: st.yazilar[i], bx: x, by: y, ox: st.yazilar[i].x, oy: st.yazilar[i].y };
      } else surukle = { tur: 'resim', bx: x, by: y, ox: st.ix, oy: st.iy };
      yenile();
    });
    ekran.addEventListener('pointermove', e => {
      if (!parmaklar.has(e.pointerId)) return;
      parmaklar.set(e.pointerId, nokta(e));
      if (sikistir && parmaklar.size === 2) {
        const [a, b] = [...parmaklar.values()];
        st.olcek = Math.max(0.3, Math.min(3, sikistir.o * Math.hypot(a[0] - b[0], a[1] - b[1]) / sikistir.u));
        buyukluk.ayarla(Math.round(st.olcek * 100)); yenile(); return;
      }
      if (!surukle) return;
      const [x, y] = nokta(e), dx = x - surukle.bx, dy = y - surukle.by;
      if (surukle.tur === 'yazi') { surukle.z.x = Math.max(0, Math.min(STK, surukle.ox + dx)); surukle.z.y = Math.max(0, Math.min(STK, surukle.oy + dy)); }
      else { st.ix = surukle.ox + dx; st.iy = surukle.oy + dy; }
      yenile();
    });
    const birak = e => { parmaklar.delete(e.pointerId); if (parmaklar.size < 2) sikistir = null; if (!parmaklar.size) surukle = null; };
    ekran.addEventListener('pointerup', birak);
    ekran.addEventListener('pointercancel', birak);
    ekran.addEventListener('wheel', e => {
      e.preventDefault();
      st.olcek = Math.max(0.3, Math.min(3, st.olcek * (e.deltaY < 0 ? 1.08 : 1 / 1.08)));
      buyukluk.ayarla(Math.round(st.olcek * 100)); yenile();
    }, { passive: false });

    yaziPaneli();
    if (st.kaynak) yenile();
    else resimAc(d).then(r => {
      const o = Math.min(1, 1600 / Math.max(r.width, r.height));
      st.kaynak = resimTuvale(r, r.width * o, r.height * o); r.close && r.close();
      if (!st.resim) st.resim = st.kaynak;
      yenile();
    }).catch(e => { durum.hidden = false; durum.textContent = '⚠️ ' + e.message; });
  },
  async calistir(dosyalar, a, c) {
    const st = c.stk;
    if (!st || !st.resim) throw new Error('Fotoğraf daha açılmadı, bir saniye bekle.');
    await stickerFontlari();
    await c.ilerle(0.3, 'Sticker çiziliyor…');
    const t = stickerCiz(st), ad = anaAd(dosyalar[0].name) + '-sticker';
    const png = await tuvalBlob(t, 'png');
    const cikti = [{ ad: ad + '.png', blob: png, bilgi: '512×512 · WhatsApp\'ta "Oluştur" için bunu kullan' }];
    // WebP: WhatsApp çıkartma paketleri 100 KB altı ister
    await c.ilerle(0.6, 'WebP sıkıştırılıyor…');
    let webp = null;
    for (const q of [0.92, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3]) {
      const b = await tuvalBlob(t, 'webp', q).catch(() => null);
      if (!b || b.type !== 'image/webp') { webp = null; break; } // tarayıcı WebP yazamıyor (eski iPhone)
      webp = b; if (b.size <= 100 * 1024) break;
    }
    if (webp) cikti.push({ ad: ad + '.webp', blob: webp, bilgi: '512×512 WebP · sticker paketi uygulamaları için' });
    cikti.not = 'WhatsApp\'a eklemek için: PNG\'yi indir → WhatsApp\'ta 😊 → Çıkartmalar → ➕ Oluştur → resmi seç → Gönder → sticker\'a basılı tut → ⭐ Favorilere ekle.';
    return cikti;
  },
});
