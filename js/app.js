// =============================================================
// Türk Çakısı - ekranlar ve akış
// =============================================================
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const el = (etiket, sinif, yazi) => { const e = document.createElement(etiket); if (sinif) e.className = sinif; if (yazi != null) e.textContent = yazi; return e; };
const bekle = ms => new Promise(r => setTimeout(r, ms));

let secilen = [];       // ana sayfada seçilen dosyalar
let aktif = null;       // açık araç
let aracDosyalari = []; // [{id, dosya}]
let ayar = {};          // açık aracın ayarları
let ctx = {};           // araçla paylaşılan durum (özel ekranlar için)
let sonuclar = [];
let calisiyor = false;
let _id = 0;

function bildir(yazi, sure = 2600) {
  const b = $('#bildiri');
  b.textContent = yazi; b.hidden = false;
  clearTimeout(bildir.z); bildir.z = setTimeout(() => b.hidden = true, sure);
}

// Türkçe arama için sadeleştir
const sade = s => String(s || '').toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, h => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' })[h]);

// =============================================================
// ANA SAYFA
// =============================================================
function aracKarti(a) {
  const b = el('button', 'arac-kart' + (a.yakinda ? ' yakinda' : ''));
  b.append(el('span', 'arac-ikon', a.ikon), el('b', null, a.ad));
  if (a.kisa) b.append(el('small', null, a.kisa));
  if (a.yakinda) b.append(el('em', 'rozet-yakinda', 'Yakında'));
  b.onclick = () => {
    if (a.yakinda) { bildir(`"${a.ad}" bir sonraki güncellemede geliyor.`); return; }
    aracAc(a, secilen.filter(d => a.girdi.includes(dosyaTuru(d))));
  };
  return b;
}

function gruplariCiz() {
  const ara = sade($('#ara').value.trim());
  const kap = $('#gruplar');
  kap.replaceChildren();
  let bulunan = 0;
  for (const g of GRUPLAR) {
    const liste = ARACLAR.filter(a => a.grup === g.id && (!ara || sade(`${a.ad} ${a.kisa || ''} ${a.aciklama} ${a.anahtar}`).includes(ara)));
    if (!liste.length) continue;
    bulunan += liste.length;
    const s = el('section', 'grup');
    const h = el('h2', null, `${g.ikon} ${g.ad}`);
    if (liste.every(a => a.yakinda)) h.append(el('em', 'rozet-yakinda', 'Yakında'));
    const iz = el('div', 'arac-izgara');
    liste.forEach(a => iz.append(aracKarti(a)));
    s.append(h, iz);
    kap.append(s);
  }
  if (!bulunan) kap.append(el('p', 'not orta', 'Bu aramaya uyan araç yok. Başka bir kelime dene.'));
}
$('#ara').addEventListener('input', gruplariCiz);

function secimYap(dosyalar) {
  secilen = [...dosyalar].filter(d => d && d.size >= 0);
  const kutu = $('#secimKutu');
  if (!secilen.length) { kutu.hidden = true; return; }
  kutu.hidden = false;
  const turler = [...new Set(secilen.map(dosyaTuru))];
  $('#secimBaslik').textContent = secilen.length === 1 ? `${TUR_IKON[turler[0]]} 1 ${TUR_AD[turler[0]]} dosyası` : `📚 ${secilen.length} dosya (${turler.map(t => TUR_AD[t]).join(', ')})`;
  const ul = $('#secimListe');
  ul.replaceChildren(...secilen.slice(0, 12).map(d => el('li', null, `${TUR_IKON[dosyaTuru(d)]} ${d.name} · ${boyutYaz(d.size)}`)));
  if (secilen.length > 12) ul.append(el('li', null, `+${secilen.length - 12} dosya daha`));
  // bu dosyalarla yapılabilecekler
  const uygun = ARACLAR.filter(a => a.girdi.length && turler.every(t => a.girdi.includes(t)) && secilen.length <= a.enCok);
  uygun.sort((x, y) => (x.yakinda - y.yakinda) || ((secilen.length > 1 && y.mod === 'birlestir') - (secilen.length > 1 && x.mod === 'birlestir')));
  const iz = $('#uygunAraclar');
  iz.replaceChildren(...uygun.map(aracKarti));
  if (!uygun.length) iz.append(el('p', 'not', turler.includes('diger') ? 'Bu dosya türü için henüz araç yok.' : 'Bu dosyaların hepsine birden uygulanabilecek araç yok. Aynı türden dosyaları seçmeyi dene.'));
  kutu.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('#dosyaSec').addEventListener('change', e => { secimYap(e.target.files); e.target.value = ''; });
$('#secimTemizle').onclick = () => secimYap([]);
birakmaAlani($('#birak'), secimYap);

function birakmaAlani(alan, f) {
  alan.addEventListener('dragover', e => { e.preventDefault(); alan.classList.add('ustunde'); });
  alan.addEventListener('dragleave', () => alan.classList.remove('ustunde'));
  // stopPropagation: aşağıdaki sayfa geneli bırakma da çalışıp dosyayı ikinci kez eklemesin
  alan.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); alan.classList.remove('ustunde'); if (e.dataTransfer.files.length) f(e.dataTransfer.files); });
}
// Sayfanın herhangi bir yerine bırakılan dosya
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => {
  e.preventDefault();
  if (!e.dataTransfer.files.length) return;
  if (!$('#e-arac').hidden && aktif) dosyaEkle(e.dataTransfer.files); else secimYap(e.dataTransfer.files);
});

// ---------- Geçmiş ----------
async function gecmisCiz() {
  let liste = [];
  try { liste = await Depo.gecmis(); } catch (e) { /* özel pencere vb. */ }
  $('#gecmisKutu').hidden = !liste.length;
  const ul = $('#gecmisListe');
  ul.replaceChildren(...liste.map(k => {
    const li = el('li');
    const bilgi = el('div', 'sonuc-bilgi');
    const ad = k.dosyalar.length === 1 ? k.dosyalar[0].ad : `${k.dosyalar.length} dosya`;
    bilgi.append(el('b', null, ad), el('small', null, `${k.aracAd} · ${new Date(k.zaman).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${boyutYaz(k.dosyalar.reduce((t, d) => t + d.blob.size, 0))}`));
    const d = el('div', 'sonuc-dugmeler-kucuk');
    const indir = el('button', 'kucuk-dugme', '⬇️');
    indir.title = 'İndir';
    indir.onclick = () => k.dosyalar.length === 1 ? indirBlob(k.dosyalar[0].blob, k.dosyalar[0].ad) : zipIndir(k.dosyalar, `turk-cakisi-${k.aracAd}`);
    const kullan = el('button', 'kucuk-dugme', '🧰');
    kullan.title = 'Başka işlem yap';
    kullan.onclick = () => { secimYap(k.dosyalar.map(x => new File([x.blob], x.ad, { type: x.blob.type }))); };
    const sil = el('button', 'kucuk-dugme', '🗑️');
    sil.title = 'Sil';
    sil.onclick = async () => { await Depo.gecmisSil(k.id); gecmisCiz(); };
    d.append(indir, kullan, sil);
    li.append(el('span', 'sonuc-ikon', TUR_IKON[dosyaTuru({ name: k.dosyalar[0].ad, type: k.dosyalar[0].blob.type })]), bilgi, d);
    return li;
  }));
}
$('#gecmisSil').onclick = async () => { if (confirm('Son işlemler listesi silinsin mi?')) { await Depo.gecmisSil(); gecmisCiz(); } };

// =============================================================
// ARAÇ EKRANI
// =============================================================
function anaSayfa() {
  $('#e-arac').hidden = true; $('#e-ana').hidden = false;
  if (ctx.kapat) ctx.kapat(); // açık kamera vb.
  aktif = null; ctx = {};
  gecmisCiz();
}
$('#geri').onclick = () => { if (location.hash) history.back(); else anaSayfa(); };
window.addEventListener('popstate', () => { if (!location.hash) anaSayfa(); else { const a = ARACLAR.find(x => '#' + x.id === location.hash); if (a && a !== aktif) aracAc(a, [], true); } });

function aracAc(a, dosyalar = [], gecmistenGeldi) {
  if (ctx.kapat) ctx.kapat();
  aktif = a; ctx = {}; sonuclar = [];
  if (!gecmistenGeldi) history.pushState(null, '', '#' + a.id);
  $('#e-ana').hidden = true; $('#e-arac').hidden = false;
  window.scrollTo(0, 0);
  $('#aracIkon').textContent = a.ikon;
  $('#aracAd').textContent = a.ad;
  $('#aracAciklama').textContent = a.aciklama;
  $('#sonucKart').hidden = true; $('#aracUyari').hidden = true; $('#ilerleme').hidden = true;
  $('#calistir').textContent = a.dugme || 'Başlat';
  $('#calistir').hidden = !!a.dugmeYok;
  $('#dosyaKart').hidden = a.mod === 'yok';
  $('#aracDosyaEkle').multiple = a.enCok > 1;
  $('#aracDosyaEkle').accept = kabul(a);
  $('#aracBosNot').textContent = a.dosyaNotu || `${a.girdi.map(t => TUR_AD[t]).join(' / ')}${a.enCok > 1 ? (a.mod === 'birlestir' ? ' · birden çok dosya seç, sırayı sonra ayarlarsın' : ' · birden çok dosya seçebilirsin') : ''}`;
  aracDosyalari = [];
  ayarlariKur(a);
  dosyaEkle(dosyalar, true);
}
function kabul(a) {
  const l = [];
  a.girdi.forEach(t => { (UZANTI[t] || []).forEach(u => l.push('.' + u)); if (t === 'resim') l.push('image/*'); if (t === 'pdf') l.push('application/pdf'); });
  return l.join(',');
}
$('#aracDosyaEkle').addEventListener('change', e => { dosyaEkle(e.target.files); e.target.value = ''; });
$('#aracBos').querySelector('input') || $('#aracBos').prepend(Object.assign(document.createElement('input'), { type: 'file', hidden: true, multiple: true, onchange: e => { dosyaEkle(e.target.files); e.target.value = ''; } }));
birakmaAlani($('#aracBos'), f => dosyaEkle(f));

function dosyaEkle(liste, sessiz) {
  const a = aktif;
  if (!a) return;
  let red = 0;
  for (const d of liste) {
    if (!a.girdi.includes(dosyaTuru(d))) { red++; continue; }
    if (a.enCok === 1) aracDosyalari = [];
    if (aracDosyalari.length >= a.enCok) { red++; continue; }
    aracDosyalari.push({ id: ++_id, dosya: d });
  }
  if (red && !sessiz) bildir(`${red} dosya bu araca uygun değil, eklenmedi.`);
  $('#aracBos').querySelector('input').accept = kabul(a);
  $('#aracBos').querySelector('input').multiple = a.enCok > 1;
  dosyalariCiz();
}

function dosyalariCiz() {
  const a = aktif, ul = $('#aracDosyalar');
  ul.replaceChildren();
  $('#aracBos').hidden = aracDosyalari.length > 0;
  $('#dosyaBaslik').textContent = aracDosyalari.length ? `Dosyalar (${aracDosyalari.length})` : 'Dosyalar';
  aracDosyalari.forEach((k, i) => {
    const li = el('li');
    const kucuk = el('span', 'dosya-kucuk', TUR_IKON[dosyaTuru(k.dosya)]);
    if (!k.onizleme) k.onizleme = onizleme(k.dosya, 96);
    k.onizleme.then(t => { if (t) { kucuk.textContent = ''; kucuk.append(kopyaTuval(t)); } });
    const bilgi = el('div', 'dosya-bilgi');
    bilgi.append(el('b', null, k.dosya.name), el('small', null, boyutYaz(k.dosya.size)));
    const d = el('div', 'dosya-dugmeler');
    if (a.mod === 'birlestir' && aracDosyalari.length > 1) {
      const yukari = el('button', 'kucuk-dugme', '↑'); yukari.disabled = i === 0;
      yukari.onclick = () => { [aracDosyalari[i - 1], aracDosyalari[i]] = [aracDosyalari[i], aracDosyalari[i - 1]]; dosyalariCiz(); };
      const asagi = el('button', 'kucuk-dugme', '↓'); asagi.disabled = i === aracDosyalari.length - 1;
      asagi.onclick = () => { [aracDosyalari[i + 1], aracDosyalari[i]] = [aracDosyalari[i], aracDosyalari[i + 1]]; dosyalariCiz(); };
      d.append(yukari, asagi);
    }
    const sil = el('button', 'kucuk-dugme', '✕');
    sil.setAttribute('aria-label', 'Çıkar');
    sil.onclick = () => { aracDosyalari.splice(i, 1); dosyalariCiz(); };
    d.append(sil);
    li.append(el('span', 'sira', i + 1), kucuk, bilgi, d);
    ul.append(li);
  });
  // özel ekran (sayfa düzenleme, kırpma, imza…)
  const ok = $('#ozelKart');
  if (a.ozel) {
    ok.hidden = false;
    ok.replaceChildren();
    try { a.ozel(ok, aracDosyalari.map(k => k.dosya), ctx); } catch (e) { ok.append(el('p', 'uyari-yazi', e.message)); }
  } else ok.hidden = true;
  $('#sonucKart').hidden = true;
}
function kopyaTuval(t) { const k = tuval(t.width, t.height); k.getContext('2d').drawImage(t, 0, 0); k.className = 'kucuk-resim'; return k; }

// ---------- Ayarlar formu ----------
function ayarlariKur(a) {
  let kayitli = {};
  try { kayitli = JSON.parse(localStorage.getItem('tc-ayar-' + a.id)) || {}; } catch { }
  ayar = {};
  a.secenekler.forEach(s => { ayar[s.id] = s.id in kayitli && !s.kaydetme ? kayitli[s.id] : s.v; });
  const kap = $('#ayarlar');
  kap.replaceChildren();
  $('#ayarKart').hidden = !a.secenekler.length;
  a.secenekler.forEach(s => {
    const satir = el('label', 'ayar-satir');
    satir.dataset.id = s.id;
    const baslik = el('span', 'ayar-ad', s.ad);
    let giris;
    if (s.tur === 'secim') {
      if (s.secenek.length <= 4 && !s.liste) {
        giris = el('div', 'segment');
        s.secenek.forEach(([d, ad]) => {
          const b = el('button', 'seg' + (ayar[s.id] === d ? ' secili' : ''), ad);
          b.type = 'button';
          b.onclick = e => { e.preventDefault(); ayar[s.id] = d; giris.querySelectorAll('.seg').forEach(x => x.classList.toggle('secili', x === b)); ayarDegisti(); };
          giris.append(b);
        });
      } else {
        giris = el('select');
        s.secenek.forEach(([d, ad]) => { const o = el('option', null, ad); o.value = d; giris.append(o); });
        giris.value = ayar[s.id];
        giris.onchange = () => { const o = s.secenek.find(x => String(x[0]) === giris.value); ayar[s.id] = o ? o[0] : giris.value; ayarDegisti(); };
      }
    } else if (s.tur === 'onay') {
      satir.classList.add('onay');
      giris = el('input'); giris.type = 'checkbox'; giris.checked = !!ayar[s.id];
      giris.onchange = () => { ayar[s.id] = giris.checked; ayarDegisti(); };
    } else if (s.tur === 'kaydir') {
      giris = el('div', 'kaydir');
      const r = el('input'); r.type = 'range'; r.min = s.min; r.max = s.max; r.step = s.adim || 1; r.value = ayar[s.id];
      const y = el('output', null, ayar[s.id] + (s.birim || ''));
      r.oninput = () => { ayar[s.id] = +r.value; y.textContent = r.value + (s.birim || ''); ayarDegisti(); };
      giris.append(r, y);
    } else if (s.tur === 'sayi') {
      giris = el('div', 'sayi-giris');
      const r = el('input'); r.type = 'number'; r.inputMode = 'numeric'; if (s.min != null) r.min = s.min; if (s.max != null) r.max = s.max; r.step = s.adim || 1; r.value = ayar[s.id];
      r.oninput = () => { ayar[s.id] = r.value === '' ? '' : +r.value; ayarDegisti(); };
      giris.append(r); if (s.birim) giris.append(el('span', null, s.birim));
    } else if (s.tur === 'renk') {
      giris = el('input'); giris.type = 'color'; giris.value = ayar[s.id];
      giris.oninput = () => { ayar[s.id] = giris.value; ayarDegisti(); };
    } else if (s.tur === 'sifre') {
      giris = el('div', 'sifre-giris');
      const r = el('input'); r.type = 'password'; r.autocomplete = 'new-password'; r.value = ayar[s.id] ?? '';
      r.oninput = () => { ayar[s.id] = r.value; ayarDegisti(); };
      const g = el('button', 'kucuk-dugme', '👁️'); g.type = 'button'; g.title = 'Göster / gizle';
      g.onclick = e => { e.preventDefault(); r.type = r.type === 'password' ? 'text' : 'password'; };
      giris.append(r, g);
    } else {
      giris = el('input'); giris.type = 'text'; giris.value = ayar[s.id] ?? ''; giris.placeholder = s.yer || '';
      giris.oninput = () => { ayar[s.id] = giris.value; ayarDegisti(); };
    }
    satir.append(baslik, giris);
    if (s.not) satir.append(el('small', 'not', s.not));
    kap.append(satir);
  });
  gorunurluk();
}
function gorunurluk() {
  if (!aktif) return;
  aktif.secenekler.forEach(s => {
    const satir = $(`.ayar-satir[data-id="${s.id}"]`);
    if (satir) satir.hidden = s.goster ? !s.goster(ayar) : false;
  });
}
function ayarDegisti() {
  gorunurluk();
  const saklanacak = {};
  aktif.secenekler.forEach(s => { if (!s.kaydetme) saklanacak[s.id] = ayar[s.id]; });
  try { localStorage.setItem('tc-ayar-' + aktif.id, JSON.stringify(saklanacak)); } catch { }
  if (aktif.ayarDegisti) aktif.ayarDegisti(ayar, ctx);
}

// ---------- Çalıştır ----------
function ilerle(oran, yazi) {
  const k = $('#ilerleme');
  k.hidden = false;
  k.querySelector('i').style.width = Math.round(Math.max(0, Math.min(1, oran)) * 100) + '%';
  if (yazi != null) k.querySelector('span').textContent = yazi;
  return nefes(); // ekran güncellensin
}
// setTimeout arka planda 1 sn'ye yavaşlar; MessageChannel yavaşlamaz
function nefes() { return new Promise(r => { const k = new MessageChannel(); k.port1.onmessage = () => r(); k.port2.postMessage(0); }); }

$('#calistir').onclick = async () => {
  const a = aktif;
  if (!a || calisiyor) return;
  const dosyalar = aracDosyalari.map(k => k.dosya);
  const uyari = $('#aracUyari');
  uyari.hidden = true;
  if (a.mod !== 'yok' && dosyalar.length < a.enAz) {
    uyari.textContent = a.enAz > 1 ? `Bu işlem için en az ${a.enAz} dosya seç.` : 'Önce bir dosya seç.';
    uyari.hidden = false; return;
  }
  calisiyor = true;
  $('#calistir').disabled = true;
  $('#sonucKart').hidden = true;
  const bas = performance.now();
  try {
    let cikti = [];
    const notlar = [];
    await ilerle(0, 'Hazırlanıyor…');
    const c = Object.assign(ctx, { ilerle });
    if (a.mod === 'toplu') {
      for (let i = 0; i < dosyalar.length; i++) {
        const taban = i / dosyalar.length, pay = 1 / dosyalar.length;
        c.ilerle = (o, y) => ilerle(taban + pay * o, dosyalar.length > 1 ? `${i + 1}/${dosyalar.length} · ${y || dosyalar[i].name}` : y);
        await c.ilerle(0, dosyalar[i].name);
        const r = await a.tek(dosyalar[i], ayar, c);
        if (r.not && !notlar.includes(r.not)) notlar.push(r.not);
        cikti.push(...r);
      }
      c.ilerle = ilerle;
      if (notlar.length) cikti.not = notlar.join(' ');
    } else {
      cikti = await a.calistir(dosyalar, ayar, c);
    }
    await ilerle(1, 'Bitti');
    sonuclariGoster(cikti, dosyalar, performance.now() - bas);
    if (cikti.length) {
      const kayit = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), zaman: Date.now(), arac: a.id, aracAd: a.ad, dosyalar: cikti.map(x => ({ ad: x.ad, blob: x.blob })) };
      const toplam = cikti.reduce((t, x) => t + x.blob.size, 0);
      if (toplam < 60 * 1024 * 1024) Depo.gecmiseEkle(kayit).catch(() => { });
    }
  } catch (e) {
    console.error(e);
    uyari.textContent = '⚠️ ' + (e && e.message || 'Bir hata oldu.');
    uyari.hidden = false;
    $('#ilerleme').hidden = true;
  } finally {
    calisiyor = false;
    $('#calistir').disabled = false;
  }
};

function sonuclariGoster(cikti, girdiler, sure) {
  sonuclar = cikti;
  const kart = $('#sonucKart');
  kart.hidden = false;
  $('#ilerleme').hidden = true;
  const giren = girdiler.reduce((t, d) => t + d.size, 0), cikan = cikti.reduce((t, x) => t + x.blob.size, 0);
  let ozet = `${cikti.length} dosya · ${boyutYaz(cikan)}`;
  if (aktif.boyutKarsilastir && giren) {
    const f = Math.round((1 - cikan / giren) * 100);
    ozet += f > 0 ? ` · %${f} küçüldü 🎉` : f < 0 ? ` · %${-f} büyüdü` : '';
  }
  $('#sonucOzet').textContent = ozet;
  const ul = $('#sonucListe');
  ul.replaceChildren(...cikti.map(x => sonucSatiri(x)));
  if (cikti.not) ul.append(el('li', 'not-satir', 'ℹ️ ' + cikti.not));
  $('#hepsiZip').hidden = cikti.length < 2;
  if (!cikti.length) $('#sonucOzet').textContent = '';
  kart.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function sonucSatiri(x) {
  const li = el('li');
  const ik = el('span', 'sonuc-ikon', TUR_IKON[dosyaTuru({ name: x.ad, type: x.blob.type })]);
  if (x.blob.type.startsWith('image/') && x.blob.size < 25e6) {
    const img = el('img', 'sonuc-resim'); img.src = URL.createObjectURL(x.blob); img.alt = '';
    ik.textContent = ''; ik.append(img);
  }
  const bilgi = el('div', 'sonuc-bilgi');
  bilgi.append(el('b', null, x.ad), el('small', null, boyutYaz(x.blob.size) + (x.bilgi ? ' · ' + x.bilgi : '')));
  const d = el('div', 'sonuc-dugmeler-kucuk');
  const indir = el('button', 'ana-dugme kucuk', '⬇️ İndir');
  indir.onclick = () => indirBlob(x.blob, x.ad);
  d.append(indir);
  if (x.metin != null) {
    const k = el('button', 'kucuk-dugme', '📋');
    k.title = 'Yazıyı kopyala';
    k.onclick = () => panoya(x.metin);
    d.append(k);
  }
  const f = new File([x.blob], x.ad, { type: x.blob.type });
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    const p = el('button', 'kucuk-dugme', '📤');
    p.title = 'Paylaş';
    p.onclick = () => navigator.share({ files: [f], title: x.ad }).catch(() => { });
    d.append(p);
  }
  if (/^(image\/|application\/pdf|text\/)/.test(x.blob.type)) {
    const ac = el('button', 'kucuk-dugme', '👁️');
    ac.title = 'Aç';
    ac.onclick = () => window.open(URL.createObjectURL(x.blob), '_blank');
    d.append(ac);
  }
  li.append(ik, bilgi, d);
  return li;
}
function indirBlob(blob, ad) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = ad;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function zipIndir(liste, ad) {
  bildir('ZIP hazırlanıyor…');
  const Z = await jszip(), z = new Z(), kullanilan = new Set();
  for (const x of liste) {
    let n = x.ad, i = 2;
    while (kullanilan.has(n)) n = `${anaAd(x.ad)} (${i++}).${uzanti(x.ad)}`;
    kullanilan.add(n);
    z.file(n, x.blob);
  }
  indirBlob(await z.generateAsync({ type: 'blob', compression: 'STORE' }), `${ad.replace(/[\\/:*?"<>|]/g, '')}.zip`);
}
$('#hepsiZip').onclick = () => zipIndir(sonuclar, `turk-cakisi-${aktif ? aktif.ad : 'sonuclar'}`);
$('#baskaArac').onclick = () => {
  const f = sonuclar.map(x => new File([x.blob], x.ad, { type: x.blob.type }));
  history.back();
  setTimeout(() => { anaSayfa(); secimYap(f); }, 50);
};

// =============================================================
// AÇILIŞ
// =============================================================
gruplariCiz();
gecmisCiz();
(async () => {
  // Telefondaki "Paylaş → Türk Çakısı" ile gelen dosyalar
  if (new URLSearchParams(location.search).has('paylasim')) {
    try {
      const f = await Depo.al('paylasilan');
      await Depo.sil('paylasilan');
      if (f && f.length) secimYap(f);
    } catch (e) { /* yok */ }
    history.replaceState(null, '', location.pathname + location.hash);
  }
  if (location.hash) { const a = ARACLAR.find(x => '#' + x.id === location.hash); if (a && !a.yakinda) aracAc(a, [], true); else history.replaceState(null, '', location.pathname); }
})();
// Bilgisayardaki denemede (localhost) önbellek eski dosyayı göstermesin diye servis çalışanı yok
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
