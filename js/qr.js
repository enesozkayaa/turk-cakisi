// =============================================================
// Türk Çakısı - QR kod oluştur / oku
// =============================================================
async function qrKutuphane() {
  await scriptYukle('lib/qrcode.js');
  window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];
  return window.qrcode;
}
async function jsqr() { await scriptYukle('lib/jsQR.js'); return window.jsQR; }

const wifiKac = s => String(s || '').replace(/([\\;,:"])/g, '\\$1');
const vcKac = s => String(s || '').replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');

/** Ayarlardan QR'a yazılacak metni üretir */
function qrIcerik(a) {
  switch (a.tur) {
    case 'link': { const u = a.link.trim(); return !u ? '' : /^[a-z]+:/i.test(u) ? u : 'https://' + u; }
    case 'wifi': return a.wifiAd.trim() ? `WIFI:T:${a.wifiGuvenlik === 'yok' ? 'nopass' : a.wifiGuvenlik};S:${wifiKac(a.wifiAd)};${a.wifiGuvenlik === 'yok' ? '' : `P:${wifiKac(a.wifiSifre)};`}${a.wifiGizli ? 'H:true;' : ''};` : '';
    case 'kisi': {
      if (!a.kisiAd.trim() && !a.kisiTel.trim()) return '';
      const p = a.kisiAd.trim().split(/\s+/), soyad = p.length > 1 ? p.pop() : '';
      return ['BEGIN:VCARD', 'VERSION:3.0', `N:${vcKac(soyad)};${vcKac(p.join(' '))};;;`, `FN:${vcKac(a.kisiAd.trim())}`,
        a.kisiTel.trim() && `TEL;TYPE=CELL:${a.kisiTel.trim()}`, a.kisiEposta.trim() && `EMAIL:${a.kisiEposta.trim()}`,
        a.kisiKurum.trim() && `ORG:${vcKac(a.kisiKurum.trim())}`, 'END:VCARD'].filter(Boolean).join('\n');
    }
    case 'tel': return a.tel.trim() ? 'tel:' + a.tel.replace(/[^\d+]/g, '') : '';
    case 'eposta': return a.eposta.trim() ? `mailto:${a.eposta.trim()}${a.konu.trim() ? '?subject=' + encodeURIComponent(a.konu.trim()) : ''}` : '';
    default: return a.metin;
  }
}

/** QR modüllerini tuvale ya da SVG'ye çizer */
async function qrUret(yazi, duzeltme = 'M') {
  const Q = await qrKutuphane();
  const q = Q(0, duzeltme);
  q.addData(yazi, 'Byte');
  try { q.make(); } catch (e) { throw new Error('Yazı QR koda sığmayacak kadar uzun. Kısalt.'); }
  return q;
}
function qrTuval(q, boyut, on, arka) {
  const n = q.getModuleCount(), bosluk = 4, toplam = n + bosluk * 2, h = boyut / toplam;
  const t = tuval(boyut, boyut), c = t.getContext('2d');
  c.fillStyle = arka; c.fillRect(0, 0, boyut, boyut);
  c.fillStyle = on;
  for (let r = 0; r < n; r++) for (let s = 0; s < n; s++) if (q.isDark(r, s)) c.fillRect(Math.floor((s + bosluk) * h), Math.floor((r + bosluk) * h), Math.ceil(h), Math.ceil(h));
  return t;
}
function qrSvg(q, on, arka) {
  const n = q.getModuleCount(), b = 4, t = n + b * 2;
  let yol = '';
  for (let r = 0; r < n; r++) for (let s = 0; s < n; s++) if (q.isDark(r, s)) yol += `M${s + b} ${r + b}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t} ${t}" shape-rendering="crispEdges"><rect width="${t}" height="${t}" fill="${arka}"/><path fill="${on}" d="${yol}"/></svg>`;
}

arac({
  id: 'qr-yap', grup: 'qr', ikon: '🔳', ad: 'QR kod oluştur', kisa: 'Link, Wi-Fi, kartvizit',
  aciklama: 'Link, Wi-Fi şifresi, kartvizit, telefon ya da düz yazı için QR kod yapar. Telefon kamerasıyla okutulunca açılır.',
  girdi: [], mod: 'yok', anahtar: 'qr kod karekod olustur yap link wifi kartvizit vcard', dugme: '⬇️ QR kodu kaydet',
  secenekler: [
    { id: 'tur', ad: 'Ne için?', tur: 'secim', liste: true, v: 'link', secenek: [['link', '🔗 Web adresi (link)'], ['wifi', '📶 Wi-Fi (şifresiz bağlansın)'], ['kisi', '👤 Kartvizit (rehbere kaydet)'], ['tel', '📞 Telefon numarası'], ['eposta', '✉️ E-posta'], ['metin', '📝 Düz yazı']] },
    { id: 'link', ad: 'Adres', tur: 'yazi', v: '', yer: 'ornek.com', goster: a => a.tur === 'link' },
    { id: 'wifiAd', ad: 'Wi-Fi adı', tur: 'yazi', v: '', yer: 'EvWifi', goster: a => a.tur === 'wifi' },
    { id: 'wifiSifre', ad: 'Wi-Fi şifresi', tur: 'sifre', v: '', kaydetme: true, goster: a => a.tur === 'wifi' && a.wifiGuvenlik !== 'yok' },
    { id: 'wifiGuvenlik', ad: 'Güvenlik', tur: 'secim', v: 'WPA', secenek: [['WPA', 'WPA/WPA2'], ['WEP', 'WEP'], ['yok', 'Şifresiz']], goster: a => a.tur === 'wifi' },
    { id: 'wifiGizli', ad: 'Gizli ağ', tur: 'onay', v: false, goster: a => a.tur === 'wifi' },
    { id: 'kisiAd', ad: 'Ad soyad', tur: 'yazi', v: '', goster: a => a.tur === 'kisi' },
    { id: 'kisiTel', ad: 'Telefon', tur: 'yazi', v: '', yer: '+90 5xx xxx xx xx', goster: a => a.tur === 'kisi' },
    { id: 'kisiEposta', ad: 'E-posta', tur: 'yazi', v: '', goster: a => a.tur === 'kisi' },
    { id: 'kisiKurum', ad: 'Şirket / kurum', tur: 'yazi', v: '', goster: a => a.tur === 'kisi' },
    { id: 'tel', ad: 'Telefon numarası', tur: 'yazi', v: '', yer: '+90 5xx xxx xx xx', goster: a => a.tur === 'tel' },
    { id: 'eposta', ad: 'E-posta adresi', tur: 'yazi', v: '', goster: a => a.tur === 'eposta' },
    { id: 'konu', ad: 'Konu (isteğe bağlı)', tur: 'yazi', v: '', goster: a => a.tur === 'eposta' },
    { id: 'metin', ad: 'Yazı', tur: 'yazi', v: '', goster: a => a.tur === 'metin' },
    { id: 'on', ad: 'Kod rengi', tur: 'renk', v: '#000000' },
    { id: 'arka', ad: 'Zemin rengi', tur: 'renk', v: '#ffffff' },
    { id: 'boyut', ad: 'Boyut', tur: 'secim', v: 1024, secenek: [[512, 'Küçük'], [1024, 'Orta'], [2048, 'Büyük (baskı)']] },
    { id: 'bicim', ad: 'Dosya', tur: 'secim', v: 'png', secenek: [['png', 'PNG resim'], ['svg', 'SVG (sonsuz net)']] },
  ],
  ayarDegisti(a, c) { if (c.qrCiz) c.qrCiz(); },
  ozel(kutu, d, c) {
    const onizleme = el('div', 'qr-onizleme');
    const durum = el('p', 'not orta');
    kutu.append(el('b', 'kart-baslik', '👀 Önizleme'), onizleme, durum);
    let sira = 0;
    c.qrCiz = async () => {
      const benim = ++sira, a = ayar, yazi = qrIcerik(a);
      if (!yazi) { onizleme.replaceChildren(el('span', 'qr-bos', '🔳')); durum.textContent = 'Aşağıdaki bilgileri doldur, QR kod burada belirsin.'; return; }
      try {
        const q = await qrUret(yazi);
        if (benim !== sira) return;
        const t = qrTuval(q, 512, a.on, a.arka); t.className = 'qr-resim';
        onizleme.replaceChildren(t);
        durum.textContent = koyuluk(a.on) > koyuluk(a.arka) - 0.3 ? '⚠️ Kod rengi zeminden koyu olmalı, yoksa bazı telefonlar okuyamaz.' : 'Telefon kamerasıyla okutup deneyebilirsin.';
      } catch (e) { onizleme.replaceChildren(el('span', 'qr-bos', '⚠️')); durum.textContent = e.message; }
    };
    c.qrCiz();
  },
  async calistir(d, a) {
    const yazi = qrIcerik(a);
    if (!yazi) throw new Error('QR koda yazılacak bilgiyi doldur.');
    const q = await qrUret(yazi);
    const ad = 'qr-' + (a.tur === 'wifi' ? 'wifi' : a.tur === 'kisi' ? 'kartvizit' : a.tur);
    if (a.bicim === 'svg') return [{ ad: ad + '.svg', blob: new Blob([qrSvg(q, a.on, a.arka)], { type: 'image/svg+xml' }), bilgi: 'SVG' }];
    return [{ ad: ad + '.png', blob: await tuvalBlob(qrTuval(q, +a.boyut, a.on, a.arka), 'png'), bilgi: `${a.boyut}×${a.boyut}` }];
  },
});
const koyuluk = h => { const [r, g, b] = hexRgb(h); return (r * 0.299 + g * 0.587 + b * 0.114) / 255; };

// ---------- QR oku ----------
/** Okunan QR yazısını anlaşılır hale getirir */
function qrAnlam(y) {
  if (/^WIFI:/i.test(y)) {
    const al = k => { const m = new RegExp('[:;]' + k + ':((?:\\\\.|[^;])*)', 'i').exec(y); return m ? m[1].replace(/\\(.)/g, '$1') : ''; };
    return { tur: '📶 Wi-Fi', satirlar: [['Ağ adı', al('S')], ['Şifre', al('P') || '(şifresiz)']], kopya: al('P') };
  }
  if (/^BEGIN:VCARD/i.test(y)) {
    const al = k => { const m = new RegExp('^' + k + '[^:]*:(.*)$', 'im').exec(y); return m ? m[1].replace(/\\(.)/g, '$1').trim() : ''; };
    return { tur: '👤 Kartvizit', satirlar: [['Ad', al('FN')], ['Telefon', al('TEL')], ['E-posta', al('EMAIL')], ['Kurum', al('ORG')]].filter(x => x[1]), indir: new Blob([y], { type: 'text/vcard' }) };
  }
  if (/^https?:\/\//i.test(y)) return { tur: '🔗 Web adresi', link: y };
  if (/^tel:/i.test(y)) return { tur: '📞 Telefon', satirlar: [['Numara', y.slice(4)]], link: y };
  if (/^mailto:/i.test(y)) return { tur: '✉️ E-posta', satirlar: [['Adres', decodeURIComponent(y.slice(7).split('?')[0])]], link: y };
  return { tur: '📝 Yazı' };
}

function qrSonucKarti(yazi, kaynak) {
  const m = qrAnlam(yazi), k = el('div', 'qr-sonuc');
  k.append(el('small', 'not', `${m.tur} · ${kaynak}`));
  if (m.satirlar) m.satirlar.forEach(([a, b]) => { const s = el('div', 'qr-satir'); s.append(el('span', null, a), el('b', null, b)); k.append(s); });
  else k.append(el('pre', 'qr-yazi', yazi));
  const d = el('div', 'satir-dugmeler');
  const kopya = el('button', 'kucuk-dugme', m.kopya ? '📋 Şifreyi kopyala' : '📋 Kopyala');
  kopya.onclick = () => panoya(m.kopya || yazi);
  d.append(kopya);
  if (m.link) {
    const ac = el('a', 'kucuk-dugme', m.tur.startsWith('🔗') ? '🔗 Aç' : '↗️ Aç');
    ac.href = m.link; ac.target = '_blank'; ac.rel = 'noopener noreferrer';
    d.append(ac);
  }
  if (m.indir) { const i = el('button', 'kucuk-dugme', '💾 Rehbere ekle (.vcf)'); i.onclick = () => indirBlob(m.indir, 'kartvizit.vcf'); d.append(i); }
  k.append(d);
  if (m.link && m.tur.startsWith('🔗')) k.append(el('small', 'not', 'Açmadan önce adresi kontrol et: tanımadığın sitelere bilgi girme.'));
  return k;
}

/** Resimde QR ara (farklı boyutlarda dener) */
async function resimdeQr(r) {
  const J = await jsqr();
  for (const kenar of [1200, 800, 1800, 500]) {
    const o = Math.min(1, kenar / Math.max(r.width, r.height));
    const t = resimTuvale(r, r.width * o, r.height * o, '#fff');
    const v = t.getContext('2d').getImageData(0, 0, t.width, t.height);
    const s = J(v.data, v.width, v.height, { inversionAttempts: 'attemptBoth' });
    if (s && s.data) return s.data;
    if (o === 1) break;
  }
  return null;
}

arac({
  id: 'qr-oku', grup: 'qr', ikon: '📲', ad: 'QR kod oku', kisa: 'Kamerayla ya da resimden',
  aciklama: 'Kamerayı QR koda tut ya da QR kodun ekran görüntüsünü/fotoğrafını seç. Link, Wi-Fi şifresi, kartvizit ne varsa gösterir.',
  girdi: ['resim'], enAz: 0, dugmeYok: true, anahtar: 'qr kod karekod oku tara kamera wifi sifre link',
  dosyaNotu: 'QR kodun fotoğrafı ya da ekran görüntüsü',
  ozel(kutu, dosyalar, c) {
    const kamDugme = el('button', 'ana-dugme kamera-dugme', '📷 Kamerayla oku');
    kamDugme.type = 'button';
    const sahne = el('div', 'qr-kamera'); sahne.hidden = true;
    const video = el('video'); video.playsInline = true; video.muted = true;
    sahne.append(video, el('i', 'qr-nisan'));
    const sonuclar = el('div', 'qr-sonuclar');
    kutu.append(kamDugme, sahne, sonuclar);
    const kapat = () => {
      if (c.akis) c.akis.getTracks().forEach(t => t.stop());
      c.akis = null; cancelAnimationFrame(c.dongu); sahne.hidden = true; kamDugme.textContent = '📷 Kamerayla oku';
    };
    c.kapat = kapat;
    kamDugme.onclick = async () => {
      if (c.akis) return kapat();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { bildir('Bu tarayıcı kameraya izin vermiyor. QR kodun fotoğrafını seç.'); return; }
      try {
        c.akis = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
      } catch (e) { bildir('Kamera açılamadı. İzin vermen gerekiyor; ya da QR kodun fotoğrafını seç.', 4000); return; }
      const J = await jsqr();
      video.srcObject = c.akis; await video.play().catch(() => { });
      sahne.hidden = false; kamDugme.textContent = '⏹️ Kamerayı kapat';
      const t = tuval(10, 10), g = t.getContext('2d', { willReadFrequently: true });
      let son = 0;
      const bak = zaman => {
        if (!c.akis) return;
        c.dongu = requestAnimationFrame(bak);
        if (zaman - son < 120 || !video.videoWidth) return;
        son = zaman;
        const o = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
        t.width = video.videoWidth * o; t.height = video.videoHeight * o;
        g.drawImage(video, 0, 0, t.width, t.height);
        const v = g.getImageData(0, 0, t.width, t.height);
        const s = J(v.data, v.width, v.height, { inversionAttempts: 'dontInvert' });
        if (s && s.data) {
          kapat();
          if (navigator.vibrate) navigator.vibrate(80);
          sonuclar.prepend(qrSonucKarti(s.data, 'kamera'));
        }
      };
      c.dongu = requestAnimationFrame(bak);
    };
    // seçilen resimler
    dosyalar.forEach(d => {
      const yer = el('div', 'qr-sonuc'); yer.append(el('small', 'not', '🔍 ' + d.name + ' okunuyor…'));
      sonuclar.append(yer);
      resimAc(d).then(resimdeQr).then(y => {
        yer.replaceWith(y ? qrSonucKarti(y, d.name) : Object.assign(el('div', 'qr-sonuc'), { textContent: `❌ ${d.name}: QR kod bulunamadı. Kod net ve tamamı görünüyor mu?` }));
      }).catch(e => { yer.textContent = '❌ ' + e.message; });
    });
    if (!dosyalar.length) sonuclar.append(el('p', 'not orta', 'Ya da yukarıdan QR kodun fotoğrafını / ekran görüntüsünü seç.'));
  },
});

function panoya(y) {
  (navigator.clipboard ? navigator.clipboard.writeText(y) : Promise.reject()).then(() => bildir('📋 Kopyalandı')).catch(() => {
    const a = el('textarea'); a.value = y; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); bildir('📋 Kopyalandı');
  });
}
