// =============================================================
// Türk Çakısı - resim araçları
// =============================================================

/** Tuvali dosyanın biçiminde kaydedip sonuç nesnesi döndürür */
async function resimSonuc(t, d, ek, bicim, kalite = 0.92, bilgi) {
  bicim = bicim || ciktiBicimi(d, true);
  return { ad: yeniAd(d.name, ek, bicim), blob: await tuvalBlob(t, bicim, kalite), bilgi: bilgi || `${t.width}×${t.height}` };
}

// ---------- Boyutlandır ----------
arac({
  id: 'resim-boyut', grup: 'resim', ikon: '📐', ad: 'Resmi boyutlandır', kisa: 'Piksel ölçüsünü değiştir',
  aciklama: 'Resimlerin genişliğini/yüksekliğini değiştirir. Toplu seçersen hepsine aynı ayar uygulanır.',
  girdi: ['resim'], anahtar: 'boyut boyutlandir buyut kucult olcu piksel resize',
  secenekler: [
    { id: 'yontem', ad: 'Nasıl?', tur: 'secim', v: 'kenar', secenek: [['kenar', 'En uzun kenar'], ['yuzde', 'Yüzde'], ['tam', 'Tam ölçü']] },
    { id: 'kenar', ad: 'En uzun kenar', tur: 'sayi', v: 1920, min: 16, birim: 'px', goster: a => a.yontem === 'kenar' },
    { id: 'yuzde', ad: 'Ölçek', tur: 'kaydir', v: 50, min: 5, max: 300, birim: '%', goster: a => a.yontem === 'yuzde' },
    { id: 'en', ad: 'Genişlik', tur: 'sayi', v: 800, min: 1, birim: 'px', goster: a => a.yontem === 'tam' },
    { id: 'boy', ad: 'Yükseklik', tur: 'sayi', v: 600, min: 1, birim: 'px', goster: a => a.yontem === 'tam' },
    { id: 'oran', ad: 'Oranı koru (resim bozulmasın)', tur: 'onay', v: true, goster: a => a.yontem === 'tam' },
  ],
  async tek(d, a) {
    const r = await resimAc(d);
    let w, h;
    if (a.yontem === 'yuzde') { w = r.width * a.yuzde / 100; h = r.height * a.yuzde / 100; }
    else if (a.yontem === 'kenar') { const o = (+a.kenar || 1920) / Math.max(r.width, r.height); w = r.width * o; h = r.height * o; }
    else if (a.oran) { const o = Math.min((+a.en || r.width) / r.width, (+a.boy || r.height) / r.height); w = r.width * o; h = r.height * o; }
    else { w = +a.en || r.width; h = +a.boy || r.height; }
    [w, h] = sinirla(w, h);
    const t = resimTuvale(r, w, h, ciktiBicimi(d, true) === 'jpg' ? '#fff' : null);
    return [await resimSonuc(t, d, `${t.width}x${t.height}`)];
  },
});

// ---------- Sıkıştır ----------
arac({
  id: 'resim-sikistir', grup: 'resim', ikon: '🗜️', ad: 'Resmi sıkıştır', kisa: 'KB/MB olarak küçült',
  aciklama: 'Fotoğrafların dosya boyutunu küçültür (WhatsApp, e-posta, başvuru formları için). İstersen hedef boyut yaz.',
  girdi: ['resim'], anahtar: 'sikistir kucult kb mb boyut azalt compress', boyutKarsilastir: true, dugme: 'Sıkıştır',
  secenekler: [
    { id: 'hedefVar', ad: 'Hedef boyut belirle', tur: 'onay', v: false },
    { id: 'hedef', ad: 'En fazla', tur: 'sayi', v: 500, min: 10, birim: 'KB', goster: a => a.hedefVar },
    { id: 'kalite', ad: 'Kalite', tur: 'kaydir', v: 75, min: 20, max: 95, birim: '%', goster: a => !a.hedefVar },
    { id: 'kenar', ad: 'En uzun kenar en fazla', tur: 'secim', liste: true, v: 2560, secenek: [[0, 'Olduğu gibi'], [4000, '4000 px'], [2560, '2560 px'], [1920, '1920 px (Full HD)'], [1280, '1280 px'], [800, '800 px']] },
    { id: 'bicim', ad: 'Biçim', tur: 'secim', v: 'jpg', secenek: [['jpg', 'JPG'], ['webp', 'WEBP (daha küçük)']] },
  ],
  async tek(d, a, c) {
    const r = await resimAc(d);
    let w = r.width, h = r.height;
    if (+a.kenar && Math.max(w, h) > a.kenar) { const o = a.kenar / Math.max(w, h); w *= o; h *= o; }
    [w, h] = sinirla(w, h);
    const t = resimTuvale(r, w, h, '#fff');
    let blob, kalite;
    if (a.hedefVar) {
      const hedef = (+a.hedef || 500) * 1024;
      let alt = 0.05, ust = 0.95;
      blob = await tuvalBlob(t, a.bicim, ust); kalite = ust;
      if (blob.size > hedef) {
        for (let i = 0; i < 8; i++) {
          await c.ilerle(i / 8, 'Hedef boyut aranıyor…');
          const k = (alt + ust) / 2, b = await tuvalBlob(t, a.bicim, k);
          if (b.size > hedef) ust = k; else { alt = k; blob = b; kalite = k; }
        }
        if (blob.size > hedef) { blob = await tuvalBlob(t, a.bicim, 0.05); kalite = 0.05; }
      }
    } else { kalite = a.kalite / 100; blob = await tuvalBlob(t, a.bicim, kalite); }
    if (blob.size >= d.size && t.width === r.width) return [{ ad: d.name, blob: d, bilgi: 'zaten küçük, aslı bırakıldı' }];
    const s = { ad: yeniAd(d.name, 'kucuk', a.bicim), blob, bilgi: `${t.width}×${t.height} · kalite %${Math.round(kalite * 100)} · önce ${boyutYaz(d.size)}` };
    if (a.hedefVar && blob.size > (+a.hedef || 500) * 1024) s.bilgi += ' · hedefe inemedi, en küçük hali bu (ölçüyü küçültmeyi dene)';
    return [s];
  },
});

// ---------- Kırp ----------
const KIRP_ORAN = { serbest: 0, '1:1': 1, '4:3': 4 / 3, '3:4': 3 / 4, '16:9': 16 / 9, '9:16': 9 / 16, 'vesikalik': 35 / 45 };
arac({
  id: 'resim-kirp', grup: 'resim', ikon: '✂️', ad: 'Resmi kırp', kisa: 'İstemediğin kenarları kes',
  aciklama: 'Çerçeveyi sürükleyerek resmin istediğin kısmını al. Toplu seçersen aynı bölge hepsine uygulanır.',
  girdi: ['resim'], anahtar: 'kirp kes crop cerceve vesikalik',
  secenekler: [
    { id: 'oran', ad: 'Oran', tur: 'secim', liste: true, v: 'serbest', secenek: [['serbest', 'Serbest'], ['1:1', 'Kare 1:1'], ['4:3', '4:3'], ['3:4', '3:4'], ['16:9', '16:9 (yatay)'], ['9:16', '9:16 (dikey, hikâye)'], ['vesikalik', 'Vesikalık 35×45 mm']] },
  ],
  ayarDegisti(a, c) { if (c.oranUygula) c.oranUygula(); },
  ozel(kutu, dosyalar, c) {
    if (!dosyalar.length) { kutu.hidden = true; return; }
    kutu.append(el('b', 'kart-baslik', '✂️ Bölgeyi seç'), el('p', 'not', dosyalar.length > 1 ? 'İlk resim gösteriliyor; aynı bölge hepsine uygulanır.' : 'Çerçeveyi ve köşelerini sürükle.'));
    const sahne = el('div', 'kirp-sahne');
    const t = tuval(10, 10);
    const cerceve = el('div', 'kirp-cerceve');
    ['sol-ust', 'sag-ust', 'sol-alt', 'sag-alt'].forEach(k => { const t = el('i', 'tutamak ' + k); t.dataset.k = k; cerceve.append(t); });
    sahne.append(t, cerceve);
    kutu.append(sahne);
    c.kirp = c.kirp || { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
    let resimOran = 1;
    const ciz = () => { const k = c.kirp; Object.assign(cerceve.style, { left: k.x * 100 + '%', top: k.y * 100 + '%', width: k.w * 100 + '%', height: k.h * 100 + '%' }); };
    c.oranUygula = () => {
      const o = KIRP_ORAN[ayar.oran] || 0, k = c.kirp;
      if (!o) return ciz();
      // göreli oran = o / resimOran
      const g = o / resimOran;
      let w = k.w, h = w / g;
      if (h > 1) { h = 1; w = h * g; }
      if (k.y + h > 1) k.y = 1 - h;
      if (k.x + w > 1) k.x = 1 - w;
      k.w = w; k.h = h; ciz();
    };
    resimAc(dosyalar[0]).then(r => {
      const o = Math.min(1, 1000 / Math.max(r.width, r.height));
      t.width = r.width * o; t.height = r.height * o;
      t.getContext('2d').drawImage(r, 0, 0, t.width, t.height);
      resimOran = r.width / r.height;
      c.oranUygula();
    });
    let s = null;
    cerceve.addEventListener('pointerdown', e => { e.preventDefault(); cerceve.setPointerCapture(e.pointerId); s = { k: e.target.dataset.k || 'tasi', x: e.clientX, y: e.clientY, ilk: { ...c.kirp } }; });
    cerceve.addEventListener('pointermove', e => {
      if (!s) return;
      const r = sahne.getBoundingClientRect(), dx = (e.clientX - s.x) / r.width, dy = (e.clientY - s.y) / r.height, i = s.ilk, k = c.kirp;
      const sinir = (v, a, b) => Math.max(a, Math.min(b, v));
      if (s.k === 'tasi') { k.x = sinir(i.x + dx, 0, 1 - i.w); k.y = sinir(i.y + dy, 0, 1 - i.h); }
      else {
        let x0 = i.x, y0 = i.y, x1 = i.x + i.w, y1 = i.y + i.h;
        if (s.k.includes('sol')) x0 = sinir(x0 + dx, 0, x1 - 0.03); else x1 = sinir(x1 + dx, x0 + 0.03, 1);
        if (s.k.includes('ust')) y0 = sinir(y0 + dy, 0, y1 - 0.03); else y1 = sinir(y1 + dy, y0 + 0.03, 1);
        const o = (KIRP_ORAN[ayar.oran] || 0) / resimOran;
        if (o) { // oranı koru: genişliğe göre yüksekliği ayarla
          const w = x1 - x0; let h = w / o;
          if (s.k.includes('ust')) { y0 = y1 - h; if (y0 < 0) { y0 = 0; h = y1; const w2 = h * o; if (s.k.includes('sol')) x0 = x1 - w2; else x1 = x0 + w2; } }
          else { y1 = y0 + h; if (y1 > 1) { y1 = 1; h = 1 - y0; const w2 = h * o; if (s.k.includes('sol')) x0 = x1 - w2; else x1 = x0 + w2; } }
        }
        Object.assign(k, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      }
      ciz();
    });
    cerceve.addEventListener('pointerup', () => s = null);
    ciz();
  },
  async tek(d, a, c) {
    const r = await resimAc(d), k = c.kirp || { x: 0, y: 0, w: 1, h: 1 };
    const sx = Math.round(k.x * r.width), sy = Math.round(k.y * r.height), sw = Math.max(1, Math.round(k.w * r.width)), sh = Math.max(1, Math.round(k.h * r.height));
    const t = tuval(sw, sh);
    t.getContext('2d').drawImage(r, sx, sy, sw, sh, 0, 0, sw, sh);
    return [await resimSonuc(t, d, 'kirpik')];
  },
});

// ---------- Döndür / çevir ----------
arac({
  id: 'resim-dondur', grup: 'resim', ikon: '🔃', ad: 'Resmi döndür / çevir', kisa: 'Yan duran fotoğrafı düzelt',
  aciklama: 'Resimleri 90° döndürür ya da ayna gibi çevirir.',
  girdi: ['resim'], anahtar: 'dondur cevir ayna rotate flip',
  secenekler: [{ id: 'islem', ad: 'İşlem', tur: 'secim', liste: true, v: 90, secenek: [[90, '↻ Sağa 90°'], [270, '↺ Sola 90°'], [180, '180°'], ['yatay', '↔ Yatay çevir (ayna)'], ['dikey', '↕ Dikey çevir']] }],
  async tek(d, a) {
    const r = await resimAc(d), i = a.islem, yan = i === 90 || i === 270;
    const t = tuval(yan ? r.height : r.width, yan ? r.width : r.height), g = t.getContext('2d');
    g.translate(t.width / 2, t.height / 2);
    if (typeof i === 'number') g.rotate(i * Math.PI / 180);
    else if (i === 'yatay') g.scale(-1, 1); else g.scale(1, -1);
    g.drawImage(r, -r.width / 2, -r.height / 2);
    return [await resimSonuc(t, d, 'donmus')];
  },
});

// ---------- Filigran ----------
arac({
  id: 'resim-filigran', grup: 'resim', ikon: '💧', ad: 'Resme filigran ekle', kisa: 'Fotoğrafa adını/yazı bas',
  aciklama: 'Fotoğraflarına yarı saydam yazı ekler (ör. adın, "sadece başvuru içindir").',
  girdi: ['resim'], anahtar: 'filigran watermark yazi damga isim',
  secenekler: [
    { id: 'yazi', ad: 'Yazı', tur: 'yazi', v: '© Türk Çakısı' },
    { id: 'yer', ad: 'Yer', tur: 'secim', liste: true, v: 'sag-alt', secenek: [['sag-alt', 'Sağ alt köşe'], ['sol-alt', 'Sol alt köşe'], ['orta', 'Ortada büyük'], ['doseli', 'Döşeli (her yere)']] },
    { id: 'boyut', ad: 'Büyüklük', tur: 'kaydir', v: 30, min: 5, max: 100, birim: '%' },
    { id: 'saydam', ad: 'Görünürlük', tur: 'kaydir', v: 45, min: 5, max: 100, birim: '%' },
    { id: 'renk', ad: 'Renk', tur: 'renk', v: '#ffffff' },
    { id: 'golge', ad: 'Gölge (her zeminde okunsun)', tur: 'onay', v: true },
  ],
  async tek(d, a) {
    if (!String(a.yazi || '').trim()) throw new Error('Filigran yazısını yaz.');
    const r = await resimAc(d);
    const t = resimTuvale(r), g = t.getContext('2d');
    const kisa = Math.min(t.width, t.height);
    g.globalAlpha = a.saydam / 100; g.fillStyle = a.renk; g.textBaseline = 'middle';
    if (a.golge) { g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = kisa / 200; g.shadowOffsetX = g.shadowOffsetY = kisa / 400; }
    const yaz = (px, x, y, aci = 0, hiz = 'left') => {
      g.save(); g.font = `bold ${px}px "Segoe UI", Roboto, Arial, sans-serif`; g.textAlign = hiz;
      g.translate(x, y); g.rotate(aci); g.fillText(a.yazi, 0, 0); g.restore();
    };
    const olc = px => { g.font = `bold ${px}px "Segoe UI", Roboto, Arial, sans-serif`; return g.measureText(a.yazi).width; };
    if (a.yer === 'orta') {
      const hedef = Math.hypot(t.width, t.height) * a.boyut / 100 * 1.2;
      const px = 100 * hedef / olc(100);
      yaz(px, t.width / 2, t.height / 2, -Math.atan2(t.height, t.width), 'center');
    } else if (a.yer === 'doseli') {
      const px = kisa * a.boyut / 100 * 0.15 + 8, w = olc(px);
      for (let y = 0, s = 0; y < t.height + px * 4; y += px * 4, s++) for (let x = (s % 2) * w * 0.8 - w; x < t.width + w; x += w * 1.6) yaz(px, x, y, -Math.PI / 8);
    } else {
      const px = kisa * a.boyut / 100 * 0.2 + 6, m = kisa * 0.03;
      yaz(px, a.yer === 'sag-alt' ? t.width - m : m, t.height - m - px * 0.5, 0, a.yer === 'sag-alt' ? 'right' : 'left');
    }
    return [await resimSonuc(t, d, 'filigranli')];
  },
});

// ---------- Renk ayarı / filtre ----------
arac({
  id: 'resim-renk', grup: 'resim', ikon: '🎨', ad: 'Parlaklık ve renk', kisa: 'Aydınlat, siyah-beyaz yap',
  aciklama: 'Fotoğrafın parlaklık, kontrast ve renk doygunluğunu ayarlar; siyah-beyaz ya da eski fotoğraf (sepya) yapar.',
  girdi: ['resim'], anahtar: 'parlaklik kontrast renk siyah beyaz gri sepya filtre aydinlat',
  secenekler: [
    { id: 'parlak', ad: 'Parlaklık', tur: 'kaydir', v: 100, min: 30, max: 200, birim: '%' },
    { id: 'kontrast', ad: 'Kontrast', tur: 'kaydir', v: 100, min: 30, max: 200, birim: '%' },
    { id: 'doygun', ad: 'Renk canlılığı', tur: 'kaydir', v: 100, min: 0, max: 250, birim: '%' },
    { id: 'efekt', ad: 'Efekt', tur: 'secim', v: 'yok', secenek: [['yok', 'Yok'], ['gri', 'Siyah-beyaz'], ['sepya', 'Sepya']] },
  ],
  async tek(d, a) {
    const r = await resimAc(d), t = tuval(r.width, r.height), g = t.getContext('2d');
    g.filter = `brightness(${a.parlak}%) contrast(${a.kontrast}%) saturate(${a.doygun}%)${a.efekt === 'gri' ? ' grayscale(1)' : a.efekt === 'sepya' ? ' sepia(0.85)' : ''}`;
    g.drawImage(r, 0, 0);
    return [await resimSonuc(t, d, 'duzenli')];
  },
});

// ---------- Silme fırçası ----------
/** Maskelenmiş pikselleri çevreden içeri doğru doldurur (basit "inpainting") */
function boslukDoldur(veri, w, h, maske) {
  const p = veri.data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < maske.length; i++) if (maske[i]) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return;
  const bilinen = new Uint8Array(w * h);
  for (let i = 0; i < bilinen.length; i++) bilinen[i] = maske[i] ? 0 : 1;
  // sınırdaki pikselleri sırayla doldur (dıştan içe katman katman)
  let sinir = [];
  const R = 3;
  const kenarMi = i => { const x = i % w, y = (i / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h && bilinen[ny * w + nx]) return true; } return false; };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w + x; if (maske[i] && kenarMi(i)) sinir.push(i); }
  const sirada = new Uint8Array(w * h);
  sinir.forEach(i => sirada[i] = 1);
  while (sinir.length) {
    const doldurulan = [];
    for (const i of sinir) {
      const x = i % w, y = (i / w) | 0;
      let r = 0, g = 0, b = 0, top = 0;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (!bilinen[j]) continue;
        const a = 1 / (dx * dx + dy * dy + 0.5);
        r += p[j * 4] * a; g += p[j * 4 + 1] * a; b += p[j * 4 + 2] * a; top += a;
      }
      if (top) { p[i * 4] = r / top; p[i * 4 + 1] = g / top; p[i * 4 + 2] = b / top; p[i * 4 + 3] = 255; doldurulan.push(i); }
    }
    doldurulan.forEach(i => bilinen[i] = 1);
    const yeni = [];
    for (const i of doldurulan) {
      const x = i % w, y = (i / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (!bilinen[j] && !sirada[j]) { sirada[j] = 1; yeni.push(j); }
      }
    }
    if (!doldurulan.length) break;
    sinir = yeni;
  }
  // çizgi izlerini azaltmak için doldurulan bölgeyi biraz yumuşat
  for (let tur = 0; tur < 2; tur++) {
    const kopya = new Uint8ClampedArray(p);
    for (let y = Math.max(1, y0); y <= Math.min(h - 2, y1); y++) for (let x = Math.max(1, x0); x <= Math.min(w - 2, x1); x++) {
      const i = y * w + x;
      if (!maske[i]) continue;
      for (let k = 0; k < 3; k++) {
        let s = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += kopya[((y + dy) * w + x + dx) * 4 + k];
        p[i * 4 + k] = s / 9;
      }
    }
  }
}

arac({
  id: 'resim-sil', grup: 'resim', ikon: '🪄', ad: 'Silme fırçası', kisa: 'Tarih damgası, yazı, leke sil',
  aciklama: 'Fotoğrafındaki istemediğin küçük şeylerin (tarih damgası, yazı, leke, kablo) üzerini boya; çevresine uyacak şekilde silinir. Kendi fotoğrafların içindir.',
  girdi: ['resim'], mod: 'tek', enCok: 1, anahtar: 'sil silgi filigran kaldir yazi sil leke damga tarih obje', dugme: 'Kaydet',
  ozel(kutu, dosyalar, c) {
    if (!dosyalar.length) { kutu.hidden = true; return; }
    kutu.append(el('b', 'kart-baslik', '🪄 Silinecek yerleri boya'), el('p', 'not', 'Parmağınla/fareyle üstünü boya, sonra "Boyadığımı sil"e bas. Büyük alanlarda parça parça silmek daha iyi sonuç verir.'));
    const sahne = el('div', 'firca-sahne');
    const ekran = tuval(10, 10); ekran.className = 'firca-tuval';
    sahne.append(ekran);
    const fircaBoy = el('input'); fircaBoy.type = 'range'; fircaBoy.min = 4; fircaBoy.max = 120; fircaBoy.value = 24;
    const dg = el('div', 'satir-dugmeler');
    const sil = el('button', 'ana-dugme kucuk', '✨ Boyadığımı sil'), geri = el('button', 'kucuk-dugme', '↩ Geri al'), temizle = el('button', 'kucuk-dugme', '🧽 Boyayı temizle');
    dg.append(sil, geri, temizle);
    kutu.append(sahne, el('span', 'not', 'Fırça büyüklüğü'), fircaBoy, dg);
    let maske = null, gecmis = [], olcek = 1;
    const ciz = () => {
      if (!c.calisma) return;
      const g = ekran.getContext('2d');
      g.drawImage(c.calisma, 0, 0, ekran.width, ekran.height);
      g.drawImage(maske, 0, 0);
    };
    resimAc(dosyalar[0]).then(r => {
      c.calisma = resimTuvale(r);
      olcek = Math.min(1, 1200 / Math.max(r.width, r.height));
      ekran.width = Math.round(r.width * olcek); ekran.height = Math.round(r.height * olcek);
      maske = tuval(ekran.width, ekran.height);
      ciz();
    });
    let boyuyor = false, son = null;
    const nokta = e => { const r = ekran.getBoundingClientRect(); return [(e.clientX - r.left) * ekran.width / r.width, (e.clientY - r.top) * ekran.height / r.height]; };
    const boya = (a, b) => { const m = maske.getContext('2d'); m.strokeStyle = 'rgba(227,10,23,.55)'; m.lineCap = 'round'; m.lineJoin = 'round'; m.lineWidth = +fircaBoy.value * ekran.width / ekran.getBoundingClientRect().width; m.beginPath(); m.moveTo(...a); m.lineTo(...b); m.stroke(); ciz(); };
    ekran.addEventListener('pointerdown', e => { if (!maske) return; e.preventDefault(); ekran.setPointerCapture(e.pointerId); boyuyor = true; son = nokta(e); boya(son, son); });
    ekran.addEventListener('pointermove', e => { if (!boyuyor) return; const p = nokta(e); boya(son, p); son = p; });
    ekran.addEventListener('pointerup', () => boyuyor = false);
    temizle.onclick = e => { e.preventDefault(); maske.getContext('2d').clearRect(0, 0, maske.width, maske.height); ciz(); };
    geri.onclick = e => { e.preventDefault(); if (gecmis.length) { c.calisma = gecmis.pop(); ciz(); } else bildir('Geri alınacak bir şey yok'); };
    sil.onclick = async e => {
      e.preventDefault();
      // maskeyi tam boyuta büyüt
      const W = c.calisma.width, H = c.calisma.height;
      const mb = tuval(W, H), mg = mb.getContext('2d');
      mg.drawImage(maske, 0, 0, W, H);
      const md = mg.getImageData(0, 0, W, H).data, m = new Uint8Array(W * H);
      let var_ = false;
      for (let i = 0; i < m.length; i++) if (md[i * 4 + 3] > 20) { m[i] = 1; var_ = true; }
      if (!var_) { bildir('Önce silinecek yeri boya'); return; }
      sil.disabled = true; sil.textContent = '⏳ Siliniyor…';
      await bekle(30);
      // kenarları biraz genişlet (iz kalmasın)
      const gen = Math.max(1, Math.round(2 / olcek)), m2 = new Uint8Array(m);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) for (let dy = -gen; dy <= gen; dy++) for (let dx = -gen; dx <= gen; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H) m2[ny * W + nx] = 1; }
      gecmis.push(kopyaTuval(c.calisma)); if (gecmis.length > 4) gecmis.shift();
      const g = c.calisma.getContext('2d'), v = g.getImageData(0, 0, W, H);
      boslukDoldur(v, W, H, m2);
      g.putImageData(v, 0, 0);
      maske.getContext('2d').clearRect(0, 0, maske.width, maske.height);
      sil.disabled = false; sil.textContent = '✨ Boyadığımı sil';
      ciz();
    };
  },
  async calistir(dosyalar, a, c) {
    if (!c.calisma) throw new Error('Resim daha yükleniyor.');
    return [await resimSonuc(c.calisma, dosyalar[0], 'temiz')];
  },
});

// ---------- Bulanıklaştır / pikselleştir ----------
arac({
  id: 'resim-bulanik', grup: 'resim', ikon: '🫥', ad: 'Bulanıklaştır / gizle', kisa: 'Yüz, plaka, adres gizle',
  aciklama: 'Fotoğraftaki yüz, plaka, telefon numarası gibi yerlerin üstünü çerçeveyle seç; bulanıklaşır ya da pikselleşir.',
  girdi: ['resim'], mod: 'tek', enCok: 1, anahtar: 'bulanik piksel gizle sansur yuz plaka blur mozaik',
  secenekler: [
    { id: 'yontem', ad: 'Yöntem', tur: 'secim', v: 'piksel', secenek: [['piksel', 'Pikselleştir'], ['bulanik', 'Bulanık'], ['siyah', 'Siyah bant']] },
    { id: 'guc', ad: 'Güç', tur: 'kaydir', v: 60, min: 10, max: 100, birim: '%', goster: a => a.yontem !== 'siyah' },
  ],
  ayarDegisti(a, c) { c.yenile && c.yenile(); },
  ozel(kutu, dosyalar, c) {
    if (!dosyalar.length) { kutu.hidden = true; return; }
    kutu.append(el('b', 'kart-baslik', '🫥 Gizlenecek yerleri seç'), el('p', 'not', 'Gizlemek istediğin yerin üstünde parmağını/fareyi sürükleyerek çerçeve çiz. İstediğin kadar çerçeve çizebilirsin.'));
    const ekran = tuval(10, 10); ekran.className = 'firca-tuval';
    const sahne = el('div', 'firca-sahne'); sahne.append(ekran);
    const dg = el('div', 'satir-dugmeler');
    const geri = el('button', 'kucuk-dugme', '↩ Son çerçeveyi sil'), temizle = el('button', 'kucuk-dugme', '🧽 Hepsini sil');
    dg.append(geri, temizle);
    kutu.append(sahne, dg);
    c.kutular = [];
    let kaynak = null, cizilen = null;
    c.yenile = () => {
      if (!kaynak) return;
      const t = bulanikUygula(kaynak, c.kutular.concat(cizilen ? [cizilen] : []), ayar);
      ekran.getContext('2d').drawImage(t, 0, 0);
      const g = ekran.getContext('2d');
      g.strokeStyle = '#e30a17'; g.lineWidth = 2; g.setLineDash([6, 4]);
      c.kutular.concat(cizilen ? [cizilen] : []).forEach(k => g.strokeRect(k.x * ekran.width, k.y * ekran.height, k.w * ekran.width, k.h * ekran.height));
    };
    resimAc(dosyalar[0]).then(r => {
      const o = Math.min(1, 1200 / Math.max(r.width, r.height));
      kaynak = resimTuvale(r, r.width * o, r.height * o);
      ekran.width = kaynak.width; ekran.height = kaynak.height;
      c.yenile();
    });
    const nokta = e => { const r = ekran.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
    let bas = null;
    ekran.addEventListener('pointerdown', e => { e.preventDefault(); ekran.setPointerCapture(e.pointerId); bas = nokta(e); });
    ekran.addEventListener('pointermove', e => { if (!bas) return; const p = nokta(e); cizilen = { x: Math.min(bas[0], p[0]), y: Math.min(bas[1], p[1]), w: Math.abs(p[0] - bas[0]), h: Math.abs(p[1] - bas[1]) }; c.yenile(); });
    ekran.addEventListener('pointerup', () => { if (cizilen && cizilen.w > 0.005 && cizilen.h > 0.005) c.kutular.push(cizilen); cizilen = null; bas = null; c.yenile(); });
    geri.onclick = e => { e.preventDefault(); c.kutular.pop(); c.yenile(); };
    temizle.onclick = e => { e.preventDefault(); c.kutular = []; c.yenile(); };
  },
  async calistir(dosyalar, a, c) {
    if (!c.kutular || !c.kutular.length) throw new Error('Önce gizlenecek yerin üstüne çerçeve çiz.');
    const r = await resimAc(dosyalar[0]);
    return [await resimSonuc(bulanikUygula(resimTuvale(r), c.kutular, a), dosyalar[0], 'gizli')];
  },
});
function bulanikUygula(kaynak, kutular, a) {
  const t = kopyaTuval(kaynak), g = t.getContext('2d'), W = t.width, H = t.height;
  for (const k of kutular) {
    const x = Math.round(k.x * W), y = Math.round(k.y * H), w = Math.max(1, Math.round(k.w * W)), h = Math.max(1, Math.round(k.h * H));
    if (a.yontem === 'siyah') { g.fillStyle = '#000'; g.fillRect(x, y, w, h); continue; }
    const guc = a.guc / 100, kisa = Math.min(W, H);
    if (a.yontem === 'piksel') {
      const blok = Math.max(2, Math.round(kisa * 0.04 * guc));
      const k2 = tuval(Math.max(1, Math.ceil(w / blok)), Math.max(1, Math.ceil(h / blok)));
      k2.getContext('2d').drawImage(t, x, y, w, h, 0, 0, k2.width, k2.height);
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.imageSmoothingEnabled = false; g.drawImage(k2, 0, 0, k2.width, k2.height, x, y, k2.width * blok, k2.height * blok); g.restore();
    } else {
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      g.filter = `blur(${Math.max(2, kisa * 0.03 * guc)}px)`;
      g.drawImage(kaynak, 0, 0, W, H); g.drawImage(t, 0, 0); g.restore();
    }
  }
  return t;
}

// ---------- Arka planı sil ----------
arac({
  id: 'resim-arkaplan', grup: 'resim', ikon: '🫧', ad: 'Düz arka planı sil', kisa: 'Beyaz/düz zemini saydam yap',
  aciklama: 'Logo, imza, ürün fotoğrafı gibi düz renkli (ör. beyaz) zeminli resimlerde zemini saydam yapar. Karışık arka planlarda iyi sonuç vermez.',
  girdi: ['resim'], anahtar: 'arka plan sil seffaf transparan zemin dekupe beyaz png logo',
  secenekler: [
    { id: 'tolerans', ad: 'Hassasiyet', tur: 'kaydir', v: 35, min: 5, max: 120, not: 'Zemin tam silinmiyorsa artır; nesneden de yiyorsa azalt.' },
    { id: 'yumusak', ad: 'Kenarları yumuşat', tur: 'onay', v: true },
  ],
  async tek(d, a) {
    const r = await resimAc(d), t = resimTuvale(r), g = t.getContext('2d'), W = t.width, H = t.height;
    const v = g.getImageData(0, 0, W, H), p = v.data;
    // köşelerden zemin rengi
    const tohumlar = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1], [W >> 1, 0], [W >> 1, H - 1], [0, H >> 1], [W - 1, H >> 1]].map(([x, y]) => { const i = (y * W + x) * 4; return [p[i], p[i + 1], p[i + 2]]; });
    const tol = a.tolerans, tol2 = tol * 1.6;
    const uzak = i => { let m = 1e9; for (const s of tohumlar) { const d = Math.hypot(p[i] - s[0], p[i + 1] - s[1], p[i + 2] - s[2]); if (d < m) m = d; } return m; };
    const goruldu = new Uint8Array(W * H), kuyruk = new Int32Array(W * H);
    let bas = 0, son = 0;
    const ekle = j => { if (!goruldu[j]) { goruldu[j] = 1; if (uzak(j * 4) <= tol2) kuyruk[son++] = j; } };
    for (let x = 0; x < W; x++) { ekle(x); ekle((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { ekle(y * W); ekle(y * W + W - 1); }
    while (bas < son) {
      const j = kuyruk[bas++], i = j * 4, du = uzak(i);
      if (du <= tol) p[i + 3] = 0;
      else { p[i + 3] = a.yumusak ? Math.round(255 * (du - tol) / (tol2 - tol)) : 255; continue; }
      const x = j % W, y = (j / W) | 0;
      if (x > 0) ekle(j - 1); if (x < W - 1) ekle(j + 1); if (y > 0) ekle(j - W); if (y < H - 1) ekle(j + W);
    }
    g.putImageData(v, 0, 0);
    return [await resimSonuc(t, d, 'seffaf', 'png')];
  },
});

// ---------- Fotoğraf bilgilerini (konum) sil ----------
function exifYonu(b) {
  // JPEG içindeki EXIF Orientation (0x0112) değeri
  if (b[0] !== 0xFF || b[1] !== 0xD8) return 1;
  let i = 2;
  while (i + 4 < b.length && b[i] === 0xFF) {
    const m = b[i + 1], u = (b[i + 2] << 8) | b[i + 3];
    if (m === 0xE1 && b[i + 4] === 0x45 && b[i + 5] === 0x78) {
      const t = i + 10, le = b[t] === 0x49;
      const o16 = k => le ? b[k] | (b[k + 1] << 8) : (b[k] << 8) | b[k + 1];
      const o32 = k => le ? (b[k] | (b[k + 1] << 8) | (b[k + 2] << 16) | (b[k + 3] << 24)) >>> 0 : ((b[k] << 24) | (b[k + 1] << 16) | (b[k + 2] << 8) | b[k + 3]) >>> 0;
      const ifd = t + o32(t + 4), n = o16(ifd);
      for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (o16(e) === 0x0112) return o16(e + 8); }
      return 1;
    }
    if (m === 0xDA) break;
    i += 2 + u;
  }
  return 1;
}
arac({
  id: 'resim-exif', grup: 'resim', ikon: '🕵️', ad: 'Konum bilgisini sil', kisa: 'Fotoğraftaki gizli bilgileri temizle',
  aciklama: 'Fotoğrafların içinde saklanan konum (GPS), telefon modeli, tarih gibi bilgileri siler. Paylaşmadan önce gizliliğin için.',
  girdi: ['resim'], anahtar: 'exif konum gps meta bilgi gizlilik sil temizle',
  async tek(d) {
    const b = await baytlar(d), u = uzanti(d.name);
    if ((u === 'jpg' || u === 'jpeg') && b[0] === 0xFF && b[1] === 0xD8) {
      if (exifYonu(b) !== 1) { // yön bilgisi silinince resim yan dönmesin diye yeniden kaydet
        const r = await resimAc(d);
        return [{ ad: yeniAd(d.name, 'temiz', 'jpg'), blob: await tuvalBlob(resimTuvale(r), 'jpg', 0.95), bilgi: 'bilgiler silindi' }];
      }
      const parcalar = [b.subarray(0, 2)];
      let i = 2, silinen = 0;
      while (i + 4 <= b.length && b[i] === 0xFF) {
        const m = b[i + 1];
        if (m === 0xDA) { parcalar.push(b.subarray(i)); i = b.length; break; }
        const uz = (b[i + 2] << 8) | b[i + 3];
        const sil = m === 0xE1 || m === 0xED || m === 0xFE || (m >= 0xE3 && m <= 0xEF);
        if (sil) silinen++; else parcalar.push(b.subarray(i, i + 2 + uz));
        i += 2 + uz;
      }
      if (i < b.length) parcalar.push(b.subarray(i));
      return [{ ad: yeniAd(d.name, 'temiz', 'jpg'), blob: new Blob(parcalar, { type: 'image/jpeg' }), bilgi: silinen ? 'bilgiler silindi (kalite aynı)' : 'zaten bilgi yoktu' }];
    }
    if (u === 'png' && b[1] === 0x50) {
      const parcalar = [b.subarray(0, 8)];
      let i = 8, silinen = 0;
      while (i + 8 <= b.length) {
        const uz = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
        const tur = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
        const son = i + 12 + uz;
        if (['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME'].includes(tur)) silinen++; else parcalar.push(b.subarray(i, son));
        i = son;
      }
      return [{ ad: yeniAd(d.name, 'temiz', 'png'), blob: new Blob(parcalar, { type: 'image/png' }), bilgi: silinen ? 'bilgiler silindi (kalite aynı)' : 'zaten bilgi yoktu' }];
    }
    const r = await resimAc(d);
    const bicim = ciktiBicimi(d, true);
    return [{ ad: yeniAd(d.name, 'temiz', bicim), blob: await tuvalBlob(resimTuvale(r, r.width, r.height, bicim === 'jpg' ? '#fff' : null), bicim, 0.95), bilgi: 'bilgiler silindi' }];
  },
});
