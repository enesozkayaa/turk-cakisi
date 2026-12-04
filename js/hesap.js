// =============================================================
// Türk Çakısı - birim ve hesap araçları (yazdıkça hesaplar)
// =============================================================
/** "1.250,5" ya da "1250.5" → 1250.5 */
function sayiOku(y) {
  y = String(y ?? '').trim().replace(/\s/g, '');
  if (!y) return NaN;
  if (/,/.test(y)) y = y.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(y)) y = y.replace(/\./g, '');
  return Number(y);
}
const paraYaz = x => isFinite(x) ? x.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '–';
function sonucYaz(x) {
  if (!isFinite(x)) return '–';
  const m = Math.abs(x);
  if (m !== 0 && (m < 1e-6 || m >= 1e15)) return x.toExponential(4).replace('.', ',');
  return m >= 1 ? x.toLocaleString('tr-TR', { maximumFractionDigits: Math.max(0, Math.min(4, 5 - Math.floor(Math.log10(m)))) }) : x.toLocaleString('tr-TR', { maximumSignificantDigits: 6 });
}
function girisKutusu(ad, deger, yer) {
  const l = el('label', 'hesap-giris');
  l.append(el('span', null, ad));
  const i = el('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = deger ?? ''; i.placeholder = yer || '';
  l.append(i);
  return [l, i];
}
function secimKutusu(liste, deger) {
  const s = el('select');
  liste.forEach(([d, ad]) => { const o = el('option', null, ad); o.value = d; s.append(o); });
  if (deger != null) s.value = deger;
  return s;
}

// ---------- Birim dönüştürücü ----------
const BIRIMLER = {
  uzunluk: { ad: '📏 Uzunluk', b: [['mm', 'milimetre', 1e-3], ['cm', 'santimetre', 1e-2], ['m', 'metre', 1], ['km', 'kilometre', 1e3], ['in', 'inç', 0.0254], ['ft', 'ayak (feet)', 0.3048], ['yd', 'yarda', 0.9144], ['mi', 'mil', 1609.344], ['nmi', 'deniz mili', 1852], ['arsin', 'arşın', 0.68]] },
  agirlik: { ad: '⚖️ Ağırlık', b: [['mg', 'miligram', 1e-6], ['g', 'gram', 1e-3], ['kg', 'kilogram', 1], ['t', 'ton', 1e3], ['oz', 'ons (oz)', 0.028349523125], ['lb', 'libre (pound)', 0.45359237], ['ct', 'karat', 2e-4], ['okka', 'okka', 1.2829]] },
  alan: { ad: '🗺️ Alan', b: [['cm2', 'cm²', 1e-4], ['m2', 'm²', 1], ['donum', 'dönüm', 1000], ['ha', 'hektar', 1e4], ['km2', 'km²', 1e6], ['ft2', 'ft²', 0.09290304], ['acre', 'akre (acre)', 4046.8564224]] },
  hacim: { ad: '🧪 Hacim', b: [['ml', 'mililitre', 1e-3], ['l', 'litre', 1], ['m3', 'm³', 1e3], ['gal', 'galon (ABD)', 3.785411784], ['varil', 'varil (petrol)', 158.987294928], ['bardak', 'su bardağı (200 ml)', 0.2], ['ykasik', 'yemek kaşığı (15 ml)', 0.015], ['ckasik', 'çay kaşığı (5 ml)', 0.005]] },
  sicaklik: { ad: '🌡️ Sıcaklık', b: [['c', 'Celsius (°C)'], ['f', 'Fahrenheit (°F)'], ['k', 'Kelvin (K)']] },
  hiz: { ad: '🚗 Hız', b: [['kmh', 'km/saat', 1 / 3.6], ['ms', 'm/saniye', 1], ['mph', 'mil/saat', 0.44704], ['kn', 'knot (deniz)', 0.514444]] },
  veri: { ad: '💾 Dosya boyutu', b: [['bit', 'bit', 1 / 8], ['B', 'bayt', 1], ['KB', 'KB', 1024], ['MB', 'MB', 1024 ** 2], ['GB', 'GB', 1024 ** 3], ['TB', 'TB', 1024 ** 4]] },
  zaman: { ad: '⏱️ Zaman', b: [['sn', 'saniye', 1], ['dk', 'dakika', 60], ['sa', 'saat', 3600], ['gun', 'gün', 86400], ['hafta', 'hafta', 604800], ['ay', 'ay (30 gün)', 2592000], ['yil', 'yıl (365 gün)', 31536000]] },
  doviz: { ad: '💱 Döviz ve altın', b: [['TRY', '₺ Türk lirası'], ['USD', '$ ABD doları'], ['EUR', '€ Euro'], ['GBP', '£ İngiliz sterlini'], ['CHF', 'İsviçre frangı'], ['SAR', 'Suudi riyali'], ['AED', 'BAE dirhemi'], ['JPY', 'Japon yeni'], ['RUB', 'Rus rublesi'], ['AZN', 'Azerbaycan manatı'],
    ['GRA', '🟡 Gram altın'], ['CEYREKALTIN', '🟡 Çeyrek altın'], ['YARIMALTIN', '🟡 Yarım altın'], ['TAMALTIN', '🟡 Tam altın'], ['CUMHURIYETALTINI', '🟡 Cumhuriyet altını'], ['YIA', '🟡 22 ayar (gram)'], ['14AYARALTIN', '🟡 14 ayar (gram)'], ['GUMUS', '⚪ Gram gümüş']] },
};
let _kur = null;
async function kurlar() {
  if (_kur && Date.now() - _kur.alindi < 10 * 60e3) return _kur;
  try {
    const c = await fetch('https://finans.truncgil.com/v4/today.json', { cache: 'no-cache' });
    if (!c.ok) throw 0;
    const j = await c.json(), f = { TRY: 1 };
    Object.entries(j).forEach(([k, v]) => { if (v && typeof v === 'object' && (v.Selling || v.Buying) > 0) f[k] = v.Selling || v.Buying; });
    _kur = { f, zaman: j.Update_Date, alindi: Date.now() };
    try { localStorage.setItem('tc-kur', JSON.stringify(_kur)); } catch { }
  } catch {
    try { const k = JSON.parse(localStorage.getItem('tc-kur')); if (k) _kur = Object.assign(k, { eski: true }); } catch { }
  }
  return _kur;
}
function birimCevir(kat, deger, k1, k2, kur) {
  if (kat === 'sicaklik') {
    const c = k1 === 'c' ? deger : k1 === 'f' ? (deger - 32) * 5 / 9 : deger - 273.15;
    return k2 === 'c' ? c : k2 === 'f' ? c * 9 / 5 + 32 : c + 273.15;
  }
  if (kat === 'doviz') return kur && kur.f[k1] && kur.f[k2] ? deger * kur.f[k1] / kur.f[k2] : NaN;
  const l = BIRIMLER[kat].b, a = l.find(x => x[0] === k1), b = l.find(x => x[0] === k2);
  return deger * a[2] / b[2];
}
arac({
  id: 'birim', grup: 'hesap', ikon: '📏', ad: 'Birim dönüştürücü', kisa: 'Uzunluk, ağırlık, döviz…',
  aciklama: 'Uzunluk, ağırlık, alan (dönüm), hacim, sıcaklık, hız, dosya boyutu, zaman; ayrıca güncel döviz ve altın kurları.',
  girdi: [], mod: 'yok', dugmeYok: true, anahtar: 'birim donustur cevir metre kilo inc feet donum dolar euro altin kur doviz sicaklik',
  ozel(kutu, d, c) {
    let kayit = {}; try { kayit = JSON.parse(localStorage.getItem('tc-birim')) || {}; } catch { }
    const kat = secimKutusu(Object.entries(BIRIMLER).map(([k, v]) => [k, v.ad]), kayit.kat || 'uzunluk');
    const [gl, giris] = girisKutusu('Değer', kayit.deger ?? '1');
    const s1 = el('select'), s2 = el('select'), takas = el('button', 'kucuk-dugme takas', '⇅'); takas.type = 'button'; takas.title = 'Yer değiştir';
    const buyuk = el('div', 'hesap-sonuc'), tablo = el('div', 'birim-tablo'), kurNot = el('p', 'not');
    const sat = el('div', 'birim-satir'); sat.append(s1, takas, s2);
    kutu.append(kat, gl, sat, buyuk, kurNot, tablo);
    let kur = null;
    const doldur = (ilk) => {
      const l = BIRIMLER[kat.value].b;
      [s1, s2].forEach(s => s.replaceChildren(...l.map(([k, ad]) => { const o = el('option', null, ad); o.value = k; return o; })));
      const varsa = (s, v, yedek) => s.value = l.some(x => x[0] === v) ? v : yedek;
      varsa(s1, ilk && kayit.k1, l[kat.value === 'doviz' ? 1 : Math.min(2, l.length - 1)][0]);
      varsa(s2, ilk && kayit.k2, l[0][0]);
      if (s1.value === s2.value) s2.value = l[1][0];
    };
    const hesapla = async () => {
      const k = kat.value, v = sayiOku(giris.value);
      try { localStorage.setItem('tc-birim', JSON.stringify({ kat: k, deger: giris.value, k1: s1.value, k2: s2.value })); } catch { }
      kurNot.textContent = '';
      if (k === 'doviz') {
        if (!kur) { buyuk.textContent = 'Kurlar alınıyor…'; kur = await kurlar(); }
        if (!kur) { buyuk.textContent = '⚠️ Kurlar alınamadı. İnternet bağlantını kontrol et.'; tablo.replaceChildren(); return; }
        kurNot.textContent = `${kur.eski ? '⚠️ İnternet yok, son alınan kurlar: ' : 'Kurlar: '}${kur.zaman || ''} (finans.truncgil.com, satış fiyatı). Yaklaşık değerdir; kuyumcu ve banka fiyatı farklı olabilir.`;
      }
      if (!isFinite(v)) { buyuk.textContent = 'Bir sayı yaz.'; tablo.replaceChildren(); return; }
      const ad = x => BIRIMLER[k].b.find(b => b[0] === x)[1];
      const r = birimCevir(k, v, s1.value, s2.value, kur);
      buyuk.replaceChildren(el('small', null, `${sonucYaz(v)} ${ad(s1.value)} =`), el('b', null, `${k === 'doviz' ? paraYaz(r) : sonucYaz(r)} ${ad(s2.value)}`));
      tablo.replaceChildren(...BIRIMLER[k].b.filter(b => b[0] !== s1.value).map(([b, adi]) => {
        const s = el('div'); s.append(el('span', null, adi), el('b', null, k === 'doviz' ? paraYaz(birimCevir(k, v, s1.value, b, kur)) : sonucYaz(birimCevir(k, v, s1.value, b, kur))));
        s.onclick = () => { s2.value = b; hesapla(); };
        return s;
      }));
    };
    kat.onchange = () => { doldur(); hesapla(); };
    [s1, s2].forEach(s => s.onchange = hesapla);
    giris.oninput = hesapla;
    takas.onclick = () => { [s1.value, s2.value] = [s2.value, s1.value]; hesapla(); };
    doldur(true); hesapla();
  },
});

// ---------- KDV ve yüzde ----------
arac({
  id: 'kdv', grup: 'hesap', ikon: '🧾', ad: 'KDV ve yüzde hesabı', kisa: 'KDV dahil/hariç',
  aciklama: 'KDV dahil fiyattan KDV\'yi ayırır ya da KDV hariç fiyata KDV ekler. Altında yüzde, indirim ve zam hesapları var.',
  girdi: [], mod: 'yok', dugmeYok: true, anahtar: 'kdv vergi yuzde hesap indirim zam artis dahil haric fatura oran',
  ozel(kutu, d, c) {
    let k = {}; try { k = JSON.parse(localStorage.getItem('tc-kdv')) || {}; } catch { }
    const [tl, tutar] = girisKutusu('Tutar (₺)', k.tutar ?? '', '1000');
    const yon = el('div', 'segment'), oran = el('div', 'segment');
    c.yon = k.yon || 'haric'; c.oran = k.oran ?? 20;
    const seg = (kap, liste, alan, f) => liste.forEach(([v, ad]) => { const b = el('button', 'seg' + (c[alan] === v ? ' secili' : ''), ad); b.type = 'button'; b.onclick = () => { c[alan] = v; kap.querySelectorAll('.seg').forEach(x => x.classList.toggle('secili', x === b)); f(); }; kap.append(b); });
    const [ol, ozelOran] = girisKutusu('Oran (%)', k.ozel ?? '', 'ör. 18');
    const sonuc = el('div', 'kdv-sonuc');
    kutu.append(el('b', 'kart-baslik', '🧾 KDV'), tl, el('span', 'ayar-ad', 'Yazdığım tutar'), yon, el('span', 'ayar-ad', 'KDV oranı'), oran, ol, sonuc);
    const hesapla = () => {
      ol.hidden = c.oran !== 'diger';
      const t = sayiOku(tutar.value), o = c.oran === 'diger' ? sayiOku(ozelOran.value) : c.oran;
      try { localStorage.setItem('tc-kdv', JSON.stringify({ tutar: tutar.value, yon: c.yon, oran: c.oran, ozel: ozelOran.value })); } catch { }
      if (!isFinite(t) || !isFinite(o)) { sonuc.replaceChildren(el('p', 'not', 'Tutarı yaz.')); return; }
      const matrah = c.yon === 'haric' ? t : t / (1 + o / 100), kdv = matrah * o / 100, toplam = matrah + kdv;
      const sat = (a, b, s) => { const x = el('div', s); x.append(el('span', null, a), el('b', null, paraYaz(b) + ' ₺')); return x; };
      sonuc.replaceChildren(sat('KDV hariç tutar', matrah), sat(`KDV (%${sonucYaz(o)})`, kdv), sat('KDV dahil toplam', toplam, 'toplam'));
    };
    seg(yon, [['haric', 'KDV hariç → KDV ekle'], ['dahil', 'KDV dahil → KDV\'yi ayır']], 'yon', hesapla);
    seg(oran, [[1, '%1'], [10, '%10'], [20, '%20'], ['diger', 'Diğer']], 'oran', hesapla);
    tutar.oninput = ozelOran.oninput = hesapla;
    hesapla();

    // yüzde hesapları
    kutu.append(el('b', 'kart-baslik ara-baslik', '➗ Yüzde hesapları'));
    const yuzde = (soru, a, b, f) => {
      const k2 = el('div', 'yuzde-satir');
      const i1 = el('input'), i2 = el('input'), s = el('b', 'yuzde-sonuc', '–');
      [i1, i2].forEach((i, n) => { i.inputMode = 'decimal'; i.placeholder = n ? b : a; i.oninput = () => { const x = sayiOku(i1.value), y = sayiOku(i2.value); s.textContent = isFinite(x) && isFinite(y) ? f(x, y) : '–'; }; });
      const p = soru.split('{}');
      k2.append(p[0], i1, p[1], i2, p[2] || '', el('span', null, ' = '), s);
      kutu.append(k2);
    };
    yuzde('{} sayısının %{}\'i', '200', '15', (x, y) => sonucYaz(x * y / 100));
    yuzde('{}, {} sayısının yüzde kaçı?', '30', '200', (x, y) => '%' + sonucYaz(x / y * 100));
    yuzde('{} iken {} oldu: değişim', '100', '125', (x, y) => { const r = (y - x) / x * 100; return (r > 0 ? '▲ %' : r < 0 ? '▼ %' : '%') + sonucYaz(Math.abs(r)); });
    yuzde('{} ₺ fiyata %{} indirim', '500', '20', (x, y) => paraYaz(x * (1 - y / 100)) + ' ₺');
    yuzde('{} ₺ fiyata %{} zam', '500', '20', (x, y) => paraYaz(x * (1 + y / 100)) + ' ₺');
  },
});

// ---------- Tarih ve yaş ----------
const GUN = 86400000;
const tarihOku = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) : NaN; };
const tarihGiris = v => new Date(v).toISOString().slice(0, 10);
const tarihYaz = t => new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long', timeZone: 'UTC' });
function hicriYaz(t) {
  try { return new Intl.DateTimeFormat('tr-TR-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(t)).replace(/ AH$| H$/, '').replace(/^Hicr[iî]\s*/i, '').replace(/^0/, '') + ' (hicrî)'; } catch { return ''; }
}
/** İki tarih arası yıl / ay / gün */
function yilAyGun(a, b) {
  if (b < a) [a, b] = [b, a];
  const x = new Date(a), y = new Date(b);
  let yil = y.getUTCFullYear() - x.getUTCFullYear(), ay = y.getUTCMonth() - x.getUTCMonth(), gun = y.getUTCDate() - x.getUTCDate();
  if (gun < 0) { ay--; gun += new Date(Date.UTC(y.getUTCFullYear(), y.getUTCMonth(), 0)).getUTCDate(); }
  if (ay < 0) { yil--; ay += 12; }
  return [yil, ay, gun];
}
const yagYaz = ([y, a, g]) => [y && y + ' yıl', a && a + ' ay', (g || (!y && !a)) && g + ' gün'].filter(Boolean).join(' ');
function isGunu(a, b) {
  if (b < a) [a, b] = [b, a];
  let n = 0;
  for (let t = a; t < b; t += GUN) { const g = new Date(t).getUTCDay(); if (g !== 0 && g !== 6) n++; }
  return n;
}
arac({
  id: 'tarih', grup: 'hesap', ikon: '📅', ad: 'Tarih ve yaş hesabı', kisa: 'İki tarih arası gün',
  aciklama: 'İki tarih arasında kaç gün var, kaç yaşındasın, bir tarihe gün ekleyince hangi güne denk gelir. Hicrî tarihi de gösterir.',
  girdi: [], mod: 'yok', dugmeYok: true, anahtar: 'tarih gun hesap yas dogum gunu iki tarih arasi is gunu hicri ekle cikar',
  ozel(kutu, d, c) {
    const bugun = Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
    const tarihKutusu = (ad, v) => { const l = el('label', 'hesap-giris'); const i = el('input'); i.type = 'date'; i.value = tarihGiris(v); l.append(el('span', null, ad), i); return [l, i]; };
    const bolum = baslik => { const s = el('section', 'tarih-bolum'); s.append(el('b', 'kart-baslik', baslik)); kutu.append(s); return s; };
    const sonucKutu = () => el('div', 'tarih-sonuc');

    // 1) iki tarih arası
    const b1 = bolum('📆 İki tarih arası');
    const [l1, t1] = tarihKutusu('Başlangıç', bugun), [l2, t2] = tarihKutusu('Bitiş', bugun + 30 * GUN);
    const ikili = el('div', 'iki-sutun'); ikili.append(l1, l2);
    const r1 = sonucKutu(); b1.append(ikili, r1);
    const h1 = () => {
      const a = tarihOku(t1.value), b = tarihOku(t2.value);
      if (!isFinite(a) || !isFinite(b)) { r1.textContent = 'İki tarihi de seç.'; return; }
      const g = Math.round(Math.abs(b - a) / GUN);
      r1.replaceChildren(el('b', null, `${sayiTr(g)} gün`), el('span', null, `${yagYaz(yilAyGun(a, b))} · ${sayiTr(g / 7, 1)} hafta · ${sayiTr(isGunu(a, b))} iş günü (hafta içi)`), el('small', null, b < a ? 'Bitiş tarihi başlangıçtan önce.' : ''));
    };
    t1.oninput = t2.oninput = h1; h1();

    // 2) yaş
    const b2 = bolum('🎂 Yaş hesabı');
    const [l3, t3] = tarihKutusu('Doğum tarihi', bugun - Math.round(30 * 365.25) * GUN);
    const r2 = sonucKutu(); b2.append(l3, r2);
    const h2 = () => {
      const a = tarihOku(t3.value);
      if (!isFinite(a)) { r2.textContent = 'Doğum tarihini seç.'; return; }
      if (a > bugun) { r2.textContent = 'Bu tarih henüz gelmedi.'; return; }
      const x = new Date(a), yil = new Date(bugun).getUTCFullYear();
      let sonraki = Date.UTC(yil, x.getUTCMonth(), x.getUTCDate()); if (sonraki < bugun) sonraki = Date.UTC(yil + 1, x.getUTCMonth(), x.getUTCDate());
      const kalan = Math.round((sonraki - bugun) / GUN);
      r2.replaceChildren(el('b', null, yagYaz(yilAyGun(a, bugun))), el('span', null, `Toplam ${sayiTr(Math.round((bugun - a) / GUN))} gün yaşadın · ${new Date(a).getUTCFullYear()} doğumlu, ${new Date(a).toLocaleDateString('tr-TR', { weekday: 'long', timeZone: 'UTC' })} günü doğmuşsun`),
        el('span', null, kalan ? `🎉 Doğum gününe ${kalan} gün var` : '🎉 Bugün doğum günün! İyi ki doğdun.'), el('small', null, 'Doğum günün hicrî: ' + hicriYaz(a)));
    };
    t3.oninput = h2; h2();

    // 3) gün ekle / çıkar
    const b3 = bolum('➕ Tarihe gün ekle / çıkar');
    const [l4, t4] = tarihKutusu('Tarih', bugun);
    const [l5, gun] = girisKutusu('Kaç gün? (çıkarmak için eksi yaz: -40)', '40');
    const ikili2 = el('div', 'iki-sutun'); ikili2.append(l4, l5);
    const r3 = sonucKutu(); b3.append(ikili2, r3);
    const h3 = () => {
      const a = tarihOku(t4.value), n = Math.round(sayiOku(gun.value));
      if (!isFinite(a) || !isFinite(n)) { r3.textContent = 'Tarihi ve gün sayısını yaz.'; return; }
      const t = a + n * GUN;
      r3.replaceChildren(el('b', null, tarihYaz(t)), el('small', null, hicriYaz(t)));
    };
    t4.oninput = gun.oninput = h3; h3();

    // bugün
    kutu.append(el('p', 'not orta', `Bugün: ${tarihYaz(bugun)} · ${hicriYaz(bugun)}`));
  },
});
