// =============================================================
// Türk Çakısı - metin araçları (yazdıkça çalışır, "Başlat" düğmesi yok)
// =============================================================
const trBuyuk = s => s.toLocaleUpperCase('tr-TR');
const trKucuk = s => s.toLocaleLowerCase('tr-TR');

/** Yazı alanı + dosyadan al + kopyala/temizle düğmeleri */
function metinAlani(kutu, c, { anahtar = 'metin', yer = 'Yazını buraya yapıştır ya da yaz…', satir = 9, baslik } = {}) {
  if (baslik) kutu.append(el('b', 'kart-baslik', baslik));
  const t = el('textarea', 'metin-alani'); t.rows = satir; t.placeholder = yer; t.spellcheck = false;
  t.value = c[anahtar] || '';
  const ust = el('div', 'satir-dugmeler');
  const dosya = el('label', 'kucuk-dugme', '📂 Dosyadan al');
  const g = el('input'); g.type = 'file'; g.accept = '.txt,.md,.csv,.json,.html,.xml,text/*'; g.hidden = true;
  g.onchange = async () => { const f = g.files[0]; g.value = ''; if (!f) return; if (f.size > 20e6) { bildir('Dosya çok büyük.'); return; } t.value = await f.text(); t.dispatchEvent(new Event('input')); };
  dosya.append(g);
  const yapistir = el('button', 'kucuk-dugme', '📥 Yapıştır'); yapistir.type = 'button';
  yapistir.onclick = async () => { try { t.value = await navigator.clipboard.readText(); t.dispatchEvent(new Event('input')); } catch { bildir('Yapıştırma izni yok; uzun basıp "Yapıştır"ı seç.'); t.focus(); } };
  const kopya = el('button', 'kucuk-dugme', '📋 Kopyala'); kopya.type = 'button'; kopya.onclick = () => t.value ? panoya(t.value) : bildir('Kopyalanacak yazı yok.');
  const sil = el('button', 'kucuk-dugme', '🗑️ Temizle'); sil.type = 'button'; sil.onclick = () => { t.value = ''; t.dispatchEvent(new Event('input')); t.focus(); };
  ust.append(dosya, yapistir, kopya, sil);
  t.addEventListener('input', () => { c[anahtar] = t.value; });
  kutu.append(t, ust);
  return t;
}
function kutucuklar(liste) {
  const iz = el('div', 'sayac-izgara');
  liste.forEach(([ad, deger, alt]) => { const k = el('div', 'sayac'); k.append(el('b', null, deger), el('span', null, ad)); if (alt) k.append(el('small', null, alt)); iz.append(k); });
  return iz;
}
const sayiTr = (x, b = 0) => Number(x).toLocaleString('tr-TR', { maximumFractionDigits: b });

// ---------- Kelime / karakter say ----------
const DOLGU = new Set('ve veya ile bir bu şu o da de mi mı mu mü ki için gibi çok daha en ama ne her olan olarak sonra kadar diye ben sen biz siz onlar the a an of to in and is'.split(' '));
arac({
  id: 'metin-say', grup: 'metin', ikon: '🔢', ad: 'Kelime / karakter say', kisa: 'Ödev, makale sınırı',
  aciklama: 'Yazdıkça kelime, karakter, cümle, paragraf sayısını ve okuma süresini gösterir.',
  girdi: [], mod: 'yok', dugmeYok: true, anahtar: 'kelime karakter harf say sayac odev makale sinir tweet okuma suresi',
  ozel(kutu, d, c) {
    const t = metinAlani(kutu, c);
    const sonuc = el('div');
    kutu.append(sonuc);
    const hesapla = () => {
      const y = t.value, kelimeler = y.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-.]*/gu) || [];
      const cumle = y.trim() ? (y.match(/[^.!?…]+([.!?…]+|$)/g) || []).filter(s => /[\p{L}\p{N}]/u.test(s)).length : 0;
      const paragraf = y.split(/\n\s*\n/).filter(p => p.trim()).length;
      const k = kelimeler.length;
      const dk = n => n < 1 ? Math.max(1, Math.round(n * 60)) + ' sn' : Math.round(n) + ' dk';
      sonuc.replaceChildren(kutucuklar([
        ['kelime', sayiTr(k)], ['karakter', sayiTr([...y].length), 'boşluklar dahil'], ['karakter', sayiTr([...y.replace(/\s/g, '')].length), 'boşluksuz'],
        ['cümle', sayiTr(cumle)], ['paragraf', sayiTr(paragraf)], ['satır', sayiTr(y ? y.split('\n').length : 0)],
        ['okuma süresi', k ? dk(k / 200) : '0'], ['konuşma süresi', k ? dk(k / 130) : '0', 'sunum, hutbe'],
      ]));
      if (k >= 20) {
        const say = new Map();
        kelimeler.forEach(w => { w = trKucuk(w).replace(/[.'’\-]+$/, ''); if (w.length > 2 && !DOLGU.has(w) && !/^\d+$/.test(w)) say.set(w, (say.get(w) || 0) + 1); });
        const en = [...say].filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 10);
        if (en.length) {
          const p = el('div', 'en-cok');
          p.append(el('b', null, '🔁 En çok tekrar eden kelimeler: '));
          en.forEach(([w, n]) => p.append(el('span', 'cip', `${w} ×${n}`)));
          sonuc.append(p);
        }
      }
    };
    t.addEventListener('input', hesapla);
    hesapla();
  },
});

// ---------- Büyük / küçük harf ----------
function cumleDuzeni(s) {
  s = trKucuk(s);
  return s.replace(/(^\s*|[.!?…]\s+|\n\s*)(\p{L})/gu, (m, a, h) => a + trBuyuk(h));
}
function basHarf(s) { return trKucuk(s).replace(/(^|[\s\-("'“‘/])(\p{L})/gu, (m, a, h) => a + trBuyuk(h)); }
const ASCII = { ç: 'c', Ç: 'C', ğ: 'g', Ğ: 'G', ı: 'i', İ: 'I', ö: 'o', Ö: 'O', ş: 's', Ş: 'S', ü: 'u', Ü: 'U', â: 'a', Â: 'A', î: 'i', Î: 'I', û: 'u', Û: 'U' };
const asciiYap = s => s.replace(/[çÇğĞıİöÖşŞüÜâÂîÎûÛ]/g, h => ASCII[h]);
arac({
  id: 'metin-harf', grup: 'metin', ikon: '🔠', ad: 'Büyük-küçük harf', kisa: 'Türkçe İ/ı doğru',
  aciklama: 'Yazıyı BÜYÜK, küçük, Baş Harfleri Büyük ya da cümle düzenine çevirir. Türkçe i/İ ve ı/I harflerini doğru çevirir.',
  girdi: [], mod: 'yok', dugmeYok: true, anahtar: 'buyuk kucuk harf cevir uppercase lowercase bas harf cumle ascii turkce karakter kaldir',
  ozel(kutu, d, c) {
    const t = metinAlani(kutu, c);
    const iz = el('div', 'donustur-dugmeler');
    let geri = null;
    const geriD = el('button', 'kucuk-dugme', '↩️ Geri al'); geriD.type = 'button'; geriD.disabled = true;
    [['BÜYÜK HARF', trBuyuk], ['küçük harf', trKucuk], ['Baş Harfleri Büyük', basHarf], ['Cümle düzeni.', cumleDuzeni], ['Türkçe harfleri kaldır (ç→c)', asciiYap], ['tERS çEVİR', s => [...s].map(h => trBuyuk(h) === h ? trKucuk(h) : trBuyuk(h)).join('')]]
      .forEach(([ad, f]) => {
        const b = el('button', 'ikinci', ad); b.type = 'button';
        b.onclick = () => { if (!t.value) { bildir('Önce yazı yaz ya da yapıştır.'); return; } geri = t.value; t.value = f(t.value); c.metin = t.value; geriD.disabled = false; };
        iz.append(b);
      });
    geriD.onclick = () => { if (geri == null) return; t.value = geri; c.metin = geri; geri = null; geriD.disabled = true; };
    kutu.append(el('b', 'kart-baslik ara-baslik', 'Neye çevrilsin?'), iz, geriD);
  },
});

// ---------- Türkçe karakter düzelt ----------
let _deasc = null;
async function deasciify(s) {
  await scriptYukle('lib/deasciifier.js');
  if (!_deasc) _deasc = new Deasciifier();
  return _deasc.deasciify(s);
}
arac({
  id: 'metin-turkce', grup: 'metin', ikon: '🇹🇷', ad: 'Türkçe karakter düzelt', kisa: 'sicak → sıcak',
  aciklama: 'Türkçe harfler olmadan yazılmış yazıyı (ör. "Cok guzel bir gun") doğru harflerle yazar: "Çok güzel bir gün". Düzeltilen harfler işaretlenir.',
  girdi: [], mod: 'yok', dugmeYok: true, anahtar: 'turkce karakter duzelt deasciify ascii ç ğ ı ö ş ü klavye',
  ozel(kutu, d, c) {
    const t = metinAlani(kutu, c, { yer: 'Ornek: Bugun hava cok guzel, disari cikalim mi?' });
    const sonuc = el('div', 'metin-sonuc'), alt = el('div', 'satir-dugmeler');
    const kopya = el('button', 'ana-dugme kucuk', '📋 Düzeltilmiş yazıyı kopyala'); kopya.type = 'button';
    const yerine = el('button', 'kucuk-dugme', '⬆️ Yukarıya yaz'); yerine.type = 'button';
    alt.append(kopya, yerine);
    kutu.append(el('b', 'kart-baslik ara-baslik', '✅ Düzeltilmiş hali'), sonuc, alt);
    let son = '';
    const isle = async () => {
      const y = t.value;
      if (!y.trim()) { sonuc.replaceChildren(el('span', 'not', 'Yazdığın anda burada düzeltilmiş hali görünür.')); son = ''; return; }
      const z = await deasciify(y);
      if (y !== t.value) return; // bu arada yazı değişti
      son = z;
      sonuc.replaceChildren();
      let parca = '', degisen = 0;
      for (let i = 0; i < z.length; i++) {
        if (z[i] !== y[i]) { if (parca) sonuc.append(parca); parca = ''; sonuc.append(el('mark', null, z[i])); degisen++; }
        else parca += z[i];
      }
      if (parca) sonuc.append(parca);
      sonuc.title = degisen + ' harf düzeltildi';
    };
    let z = null;
    t.addEventListener('input', () => { clearTimeout(z); z = setTimeout(isle, 250); });
    kopya.onclick = () => son ? panoya(son) : bildir('Önce yazı gir.');
    yerine.onclick = () => { if (son) { t.value = son; c.metin = son; isle(); } };
    isle();
  },
});

// ---------- İki metni karşılaştır ----------
function farkBul(a, b) {
  // ortak baş ve sonu ayır
  let bas = 0; while (bas < a.length && bas < b.length && a[bas] === b[bas]) bas++;
  let son = 0; while (son < a.length - bas && son < b.length - bas && a[a.length - 1 - son] === b[b.length - 1 - son]) son++;
  const A = a.slice(bas, a.length - son), B = b.slice(bas, b.length - son), n = A.length, m = B.length;
  const sonuc = a.slice(0, bas).map(x => [0, x]);
  if (n * m > 6e6) return null;
  const L = new Uint16Array((n + 1) * (m + 1)), W = m + 1;
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    L[i * W + j] = A[i] === B[j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { sonuc.push([0, A[i]]); i++; j++; }
    else if (L[(i + 1) * W + j] >= L[i * W + j + 1]) sonuc.push([-1, A[i++]]);
    else sonuc.push([1, B[j++]]);
  }
  while (i < n) sonuc.push([-1, A[i++]]);
  while (j < m) sonuc.push([1, B[j++]]);
  a.slice(a.length - son).forEach(x => sonuc.push([0, x]));
  return sonuc;
}
arac({
  id: 'metin-fark', grup: 'metin', ikon: '⚖️', ad: 'İki metni karşılaştır', kisa: 'Farkları göster',
  aciklama: 'İki yazı arasındaki farkları gösterir: silinenler kırmızı, eklenenler yeşil. Sözleşme ya da ödev sürümlerini karşılaştırmak için.',
  girdi: [], mod: 'yok', dugmeYok: true, anahtar: 'karsilastir fark diff iki metin degisiklik surum',
  ozel(kutu, d, c) {
    const ikili = el('div', 'iki-sutun');
    const s1 = el('div'), s2 = el('div');
    const t1 = metinAlani(s1, c, { anahtar: 'eski', baslik: '1️⃣ Eski hali', satir: 8 }), t2 = metinAlani(s2, c, { anahtar: 'yeni', baslik: '2️⃣ Yeni hali', satir: 8 });
    ikili.append(s1, s2);
    const tur = el('div', 'segment');
    c.farkTur = c.farkTur || 'kelime';
    const turlar = [['kelime', 'Kelime kelime'], ['satir', 'Satır satır'], ['harf', 'Harf harf']];
    const ozet = el('p', 'not'), sonuc = el('div', 'metin-sonuc fark');
    turlar.forEach(([k, ad]) => { const b = el('button', 'seg' + (c.farkTur === k ? ' secili' : ''), ad); b.type = 'button'; b.onclick = () => { c.farkTur = k; tur.querySelectorAll('.seg').forEach(x => x.classList.toggle('secili', x === b)); isle(); }; tur.append(b); });
    kutu.append(ikili, el('b', 'kart-baslik ara-baslik', '🔎 Farklar'), tur, ozet, sonuc);
    const parcala = s => c.farkTur === 'satir' ? s.split(/(?<=\n)/) : c.farkTur === 'harf' ? [...s] : s.split(/(\s+)/).filter(x => x !== '');
    const isle = () => {
      if (!t1.value && !t2.value) { ozet.textContent = 'İki yazıyı da gir, farklar burada görünsün.'; sonuc.replaceChildren(); return; }
      const f = farkBul(parcala(t1.value), parcala(t2.value));
      if (!f) { ozet.textContent = 'Yazılar bu yöntem için çok uzun. "Satır satır"ı seç.'; sonuc.replaceChildren(); return; }
      let sil = 0, ekle = 0;
      sonuc.replaceChildren(...f.map(([t, x]) => {
        if (!t) return document.createTextNode(x);
        if (/\S/.test(x)) t < 0 ? sil++ : ekle++;
        return el(t < 0 ? 'del' : 'ins', null, x);
      }));
      const birim = { kelime: 'kelime', satir: 'satır', harf: 'harf' }[c.farkTur];
      ozet.textContent = !sil && !ekle ? '✅ İki yazı aynı.' : `🟥 ${sil} ${birim} silinmiş · 🟩 ${ekle} ${birim} eklenmiş`;
    };
    let z = null;
    [t1, t2].forEach(t => t.addEventListener('input', () => { clearTimeout(z); z = setTimeout(isle, 200); }));
    isle();
  },
});
