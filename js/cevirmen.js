// =============================================================
// Türk Çakısı - Çeviri: karşılıklı konuşma çevirmeni + yazı çevirisi
//  Ses → yazı: Whisper (yapayzeka.js) · Çeviri: tarayıcının kendi çevirmeni (Chrome masaüstü)
//  yoksa M2M100 (cihazda, ilk kullanımda iner) · Seslendirme: Türkçe zerre-tts, diğer diller cihazın sesleri
// =============================================================
GRUPLAR.splice(GRUPLAR.findIndex(g => g.id === 'medya'), 0, { id: 'ceviri', ad: 'Çeviri', ikon: '🌍' });

const DILLER = [
  { k: 'tr', ad: 'Türkçe', w: 'turkish', b: '🇹🇷', konus: 'Konuş' },
  { k: 'en', ad: 'İngilizce', w: 'english', b: '🇬🇧', konus: 'Speak' },
  { k: 'de', ad: 'Almanca', w: 'german', b: '🇩🇪', konus: 'Sprechen' },
  { k: 'fr', ad: 'Fransızca', w: 'french', b: '🇫🇷', konus: 'Parler' },
  { k: 'es', ad: 'İspanyolca', w: 'spanish', b: '🇪🇸', konus: 'Hablar' },
  { k: 'ru', ad: 'Rusça', w: 'russian', b: '🇷🇺', konus: 'Говорить' },
  { k: 'ar', ad: 'Arapça', w: 'arabic', b: '🇸🇦', konus: 'تحدّث' },
  { k: 'it', ad: 'İtalyanca', w: 'italian', b: '🇮🇹', konus: 'Parla' },
  { k: 'pt', ad: 'Portekizce', w: 'portuguese', b: '🇵🇹', konus: 'Falar' },
  { k: 'nl', ad: 'Felemenkçe', w: 'dutch', b: '🇳🇱', konus: 'Spreken' },
  { k: 'pl', ad: 'Lehçe', w: 'polish', b: '🇵🇱', konus: 'Mów' },
  { k: 'uk', ad: 'Ukraynaca', w: 'ukrainian', b: '🇺🇦', konus: 'Говоріть' },
  { k: 'el', ad: 'Yunanca', w: 'greek', b: '🇬🇷', konus: 'Μιλήστε' },
  { k: 'az', ad: 'Azerbaycan Türkçesi', w: 'azerbaijani', b: '🇦🇿', konus: 'Danışın' },
  { k: 'fa', ad: 'Farsça', w: 'persian', b: '🇮🇷', konus: 'صحبت کنید' },
  { k: 'ur', ad: 'Urduca', w: 'urdu', b: '🇵🇰', konus: 'بولیں' },
  { k: 'hi', ad: 'Hintçe', w: 'hindi', b: '🇮🇳', konus: 'बोलिए' },
  { k: 'id', ad: 'Endonezce', w: 'indonesian', b: '🇮🇩', konus: 'Bicara' },
  { k: 'zh', ad: 'Çince', w: 'chinese', b: '🇨🇳', konus: '说话' },
  { k: 'ja', ad: 'Japonca', w: 'japanese', b: '🇯🇵', konus: '話す' },
  { k: 'ko', ad: 'Korece', w: 'korean', b: '🇰🇷', konus: '말하기' },
];
const dilBul = k => DILLER.find(d => d.k === k) || DILLER[0];
const SAG_SOL = new Set(['ar', 'fa', 'ur']);
const zamanAsimi = (p, ms) => Promise.race([p, new Promise(ok => setTimeout(() => ok(null), ms))]);

// ---------- Çeviri ----------
const _ceviriciler = new Map();
/** Tarayıcının kendi (cihazda çalışan) çevirmeni: Chrome/Edge masaüstü */
function tarayiciCevirici(k, h, ilerle) {
  if (typeof Translator === 'undefined') return Promise.resolve(null);
  const a = k + '>' + h;
  if (!_ceviriciler.has(a)) _ceviriciler.set(a, (async () => {
    const d = await zamanAsimi(Translator.availability({ sourceLanguage: k, targetLanguage: h }), 4000);
    if (!d || d === 'unavailable') return null;
    return await zamanAsimi(Translator.create({ sourceLanguage: k, targetLanguage: h, monitor(m) { m.addEventListener('downloadprogress', e => ilerle && ilerle(e.loaded, `Dil paketi indiriliyor %${Math.round(e.loaded * 100)} (yalnızca ilk seferde)`)); } }), 180000);
  })().catch(() => null).then(t => { if (!t) _ceviriciler.delete(a); return t; }));
  return _ceviriciler.get(a);
}
const M2M = { model: 'Xenova/m2m100_418M', boyut: '~630 MB' };
async function ceviriYap(y, k, h, ilerle = () => { }) {
  y = (y || '').trim();
  if (!y || k === h) return y;
  const t = await tarayiciCevirici(k, h, ilerle);
  if (t) { try { return await t.translate(y); } catch { } }
  const T = await tfHazir();
  let hat;
  try { hat = await hatAl('m2m100', () => T.pipeline('translation', M2M.model, { dtype: 'q8', device: 'wasm', progress_callback: indirmeTakip(ilerle, 'Çeviri modeli', 0, 1) })); }
  catch (e) { throw aiHata(e, 'Çeviri modeli'); }
  ilerle(1, 'Çevriliyor…');
  const cumleler = y.split(/(?<=[.!?…。！？؟])\s+|\n+/).map(s => s.trim()).filter(Boolean), sonuc = [];
  for (const c of cumleler) { const o = await hat(c, { src_lang: k, tgt_lang: h, max_new_tokens: 300 }); sonuc.push((Array.isArray(o) ? o[0] : o).translation_text); }
  return sonuc.join(' ');
}

// ---------- Ses → yazı (konuşma) ----------
async function konusmaYazi(f32, dil, model, ilerle) {
  const W = WHISPER[model] || WHISPER.hizli, T = await tfHazir();
  let asr;
  try { asr = await hatAl('asr-' + W.model, () => T.pipeline('automatic-speech-recognition', W.model, { dtype: 'q8', device: 'wasm', progress_callback: indirmeTakip(ilerle, 'Ses tanıma modeli', 0, 1) })); }
  catch (e) { throw aiHata(e, 'Ses tanıma modeli'); }
  ilerle(1, 'Dinleniyor…');
  let y = '';
  for (const p of sesParcala(f32)) {
    if (p.sessiz) continue;
    const r = await asr(p.ses, { language: dil, task: 'transcribe' });
    y += ' ' + (r.text || '');
  }
  return y.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
}
/** Mikrofon kaydı: {bitir() → Blob, iptal()} */
async function kayitBaslat() {
  if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('Bu tarayıcı ses kaydedemiyor.');
  let akis;
  try { akis = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch { throw new Error('Mikrofona izin verilmedi. Tarayıcının adres çubuğundaki kilit simgesinden mikrofona izin ver.'); }
  const mr = new MediaRecorder(akis), parca = [];
  mr.ondataavailable = e => e.data && e.data.size && parca.push(e.data);
  mr.start();
  const kapat = () => akis.getTracks().forEach(t => t.stop());
  return {
    bitir: () => new Promise(ok => { mr.onstop = () => { kapat(); ok(new Blob(parca, { type: mr.mimeType || 'audio/webm' })); }; mr.stop(); }),
    iptal: () => { try { mr.stop(); } catch { } kapat(); },
  };
}

// ---------- Seslendirme ----------
function sesleriAl() {
  const v = speechSynthesis.getVoices();
  if (v.length) return Promise.resolve(v);
  return new Promise(ok => { const t = setTimeout(() => ok(speechSynthesis.getVoices()), 1500); speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(t); ok(speechSynthesis.getVoices()); }, { once: true }); });
}
let _calan = null;
function seslendirmeDur() { if (_calan) { _calan(); _calan = null; } try { speechSynthesis.cancel(); } catch { } }
/** Yazıyı o dilde sesli oku. Döner: bitince çözülen söz */
async function dildeSeslendir(y, dil, { hiz = 1, cevrimici = false } = {}) {
  seslendirmeDur();
  if (!y) return;
  if (dil === 'tr') { // Türkçe: kendi modelimiz (internetsiz, her cihazda aynı)
    const t = await ttsHazir(), sr = t.ayar.sample_rate, parca = [];
    for (const p of seslendirmeParcalari(y)) { const s = await cumleSeslendir(t, p, 0, hiz); if (s) parca.push(s); }
    if (!parca.length) return;
    const s = sesBirlestir(parca, sr), ac = new AudioContext(), b = ac.createBuffer(1, s.length, sr);
    b.copyToChannel(s, 0);
    const k = ac.createBufferSource(); k.buffer = b; k.connect(ac.destination);
    return new Promise(ok => { const bitti = () => { ac.close().catch(() => { }); ok(); }; k.onended = bitti; _calan = () => { try { k.stop(); } catch { } bitti(); }; k.start(); });
  }
  if (!window.speechSynthesis) throw new Error('Bu tarayıcı sesli okuyamıyor.');
  const tum = (await sesleriAl()).filter(v => v.lang.toLowerCase().replace('_', '-').split('-')[0] === dil);
  const ses = tum.find(v => v.localService) || (cevrimici ? tum[0] : null);
  if (!ses) throw new Error(`Cihazında ${dilBul(dil).ad} ses yok. Telefonda: Ayarlar → Metin okuma (Metin-konuşma) → ${dilBul(dil).ad} ses verisini indir. Bilgisayarda: Windows Ayarlar → Zaman ve dil → Konuşma → ses ekle.`);
  return new Promise(ok => {
    const u = new SpeechSynthesisUtterance(y);
    u.voice = ses; u.lang = ses.lang; u.rate = hiz;
    u.onend = u.onerror = () => ok();
    _calan = () => ok();
    speechSynthesis.speak(u);
  });
}

// ---------- Büyük ekran (karşı tarafa göstermek için) ----------
function buyukGoster(y, dil, seslendir) {
  const k = el('div', 'buyuk-yazi'), m = el('div', 'buyuk-metin', y);
  m.dir = SAG_SOL.has(dil) ? 'rtl' : 'auto'; m.lang = dil;
  const alt = el('div', 'buyuk-alt'), ses = el('button', 'kucuk-dugme', '🔊'), dondur = el('button', 'kucuk-dugme', '🔄'), kapa = el('button', 'kucuk-dugme', '✕ Kapat');
  ses.type = dondur.type = kapa.type = 'button';
  ses.onclick = e => { e.stopPropagation(); seslendir(); };
  dondur.onclick = e => { e.stopPropagation(); k.classList.toggle('ters'); };
  kapa.onclick = () => k.remove();
  alt.append(el('span', null, dilBul(dil).b + ' ' + dilBul(dil).ad), ses, dondur, kapa);
  k.append(m, alt);
  k.onclick = e => { if (e.target === k) k.remove(); };
  document.body.append(k);
  const sigdir = () => { let f = 120; m.style.fontSize = f + 'px'; while (f > 18 && (m.scrollHeight > m.clientHeight || m.scrollWidth > m.clientWidth)) { f -= 4; m.style.fontSize = f + 'px'; } };
  requestAnimationFrame(sigdir);
}

const dilSecimi = (sec, deger) => { DILLER.forEach(d => { const o = el('option', null, `${d.b} ${d.ad}`); o.value = d.k; sec.append(o); }); sec.value = deger; };

arac({
  id: 'cevirmen', grup: 'ceviri', ikon: '🗣️', ad: 'Konuşma çevirmeni', kisa: 'Sen konuş, onun dilinde okunsun',
  aciklama: 'Yabancı biriyle konuşmak için: düğmeye basıp konuşursun; söylediğin yazıya dökülür, karşı tarafın diline çevrilir ve sesli okunur. O da kendi düğmesine basıp konuşur, sana Türkçe okunur. Ekranı büyütüp karşı tarafa gösterebilirsin. Yapay zekâ modelleri ilk kullanımda bir kez iner; konuşmalar hiçbir yere gönderilmez.',
  girdi: [], mod: 'yok', dugmeYok: true, anahtar: 'ceviri cevirmen tercuman konusma yabanci dil ingilizce almanca arapca rusca fransizca ispanyolca sesli ceviri seyahat translate',
  secenekler: [
    { id: 'otoSes', ad: 'Çeviriyi otomatik sesli oku', tur: 'onay', v: true },
    { id: 'model', ad: 'Ses tanıma', tur: 'secim', v: 'dogru', secenek: [['dogru', 'Doğru (' + WHISPER.dogru.boyut + ')'], ['hizli', 'Hızlı ama hatalı olabilir (' + WHISPER.hizli.boyut + ')']], not: 'Çeviride yanlış anlaşılmasın diye "Doğru" önerilir.' },
    { id: 'hiz', ad: 'Okuma hızı', tur: 'kaydir', v: 1, min: 0.6, max: 1.4, adim: 0.05 },
    { id: 'cevrimici', ad: 'Cihazda ses yoksa internetteki sesleri kullan', tur: 'onay', v: false, not: 'Açarsan okunacak yazı Google/Microsoft ses hizmetine gidebilir.' },
  ],
  ozel(kutu, d, c) {
    let kayitli = {}; try { kayitli = JSON.parse(localStorage.getItem('tc-cevirmen') || '{}'); } catch { }
    c.cv = c.cv || { ben: kayitli.ben || 'tr', o: kayitli.o || 'en', liste: [] };
    const S = c.cv, kaydet = () => localStorage.setItem('tc-cevirmen', JSON.stringify({ ben: S.ben, o: S.o }));
    // dil seçimi
    const diller = el('div', 'cv-diller'), sBen = el('select'), sO = el('select'), degis = el('button', 'kucuk-dugme', '⇄');
    degis.type = 'button'; dilSecimi(sBen, S.ben); dilSecimi(sO, S.o);
    const lb = (y, s) => { const l = el('label', 'cv-dil'); l.append(el('small', null, y), s); return l; };
    diller.append(lb('Benim dilim', sBen), degis, lb('Karşı tarafın dili', sO));
    // konuşma listesi
    const liste = el('div', 'cv-liste'), durum = el('div', 'cv-durum not');
    // büyük konuş düğmeleri
    const dugmeler = el('div', 'cv-dugmeler'), dBen = el('button', 'cv-konus ben'), dO = el('button', 'cv-konus o');
    dBen.type = dO.type = 'button';
    // yazarak
    const yaz = el('div', 'cv-yaz'), giris = el('input'), gonder = el('button', 'kucuk-dugme', 'Çevir ➜');
    giris.type = 'text'; giris.placeholder = 'Ya da yaz…'; gonder.type = 'button';
    yaz.append(giris, gonder);
    const temizle = el('button', 'kucuk-dugme', '🗑️ Konuşmayı temizle'); temizle.type = 'button';
    dugmeler.append(dBen, dO);
    kutu.append(diller, liste, durum, dugmeler, yaz, temizle);

    const etiket = () => {
      const b = dilBul(S.ben), o = dilBul(S.o);
      dBen.innerHTML = ''; dO.innerHTML = '';
      dBen.append(el('b', null, '🎙️ ' + b.konus), el('small', null, `${b.b} ${b.ad}`));
      dO.append(el('b', null, '🎙️ ' + o.konus), el('small', null, `${o.b} ${o.ad}`));
      dO.querySelector('b').dir = 'auto';
    };
    const balonCiz = () => {
      liste.replaceChildren();
      if (!S.liste.length) liste.append(el('p', 'not orta', 'Kendi düğmene bas, konuş, bitince tekrar bas. Karşı taraf da kendi düğmesini kullanır.'));
      for (const m of S.liste) {
        const bl = el('div', 'cv-balon ' + m.kim), asil = el('div', 'cv-asil', m.asil), cev = el('div', 'cv-ceviri', m.ceviri || '…');
        asil.dir = cev.dir = 'auto'; asil.lang = m.k; cev.lang = m.h;
        const alt = el('div', 'cv-balon-alt'), ses = el('button', 'kucuk-dugme', '🔊'), buyuk = el('button', 'kucuk-dugme', '⛶ Büyük göster'), kopya = el('button', 'kucuk-dugme', '📋');
        ses.type = buyuk.type = kopya.type = 'button';
        ses.onclick = () => oku(m);
        buyuk.onclick = () => buyukGoster(m.ceviri, m.h, () => oku(m));
        kopya.onclick = () => panoya(m.ceviri);
        alt.append(el('small', null, `${dilBul(m.k).b} → ${dilBul(m.h).b}`), ses, buyuk, kopya);
        if (!m.ceviri) alt.hidden = true;
        bl.append(asil, cev, alt); liste.append(bl);
      }
      liste.scrollTop = liste.scrollHeight;
    };
    const durumYaz = (o, y) => { durum.textContent = y || ''; };
    const oku = async m => {
      try { durum.textContent = '🔊 Okunuyor…'; await dildeSeslendir(m.ceviri, m.h, { hiz: +ayar.hiz || 1, cevrimici: !!ayar.cevrimici }); durum.textContent = ''; }
      catch (e) { durum.textContent = '⚠️ ' + e.message; }
    };
    let mesgul = false;
    const isle = async (kim, asil) => {
      const k = kim === 'ben' ? S.ben : S.o, h = kim === 'ben' ? S.o : S.ben;
      const m = { kim, k, h, asil, ceviri: '' };
      S.liste.push(m); balonCiz();
      try {
        m.ceviri = await ceviriYap(asil, k, h, durumYaz);
        balonCiz(); durum.textContent = '';
        if (ayar.otoSes) await oku(m);
      } catch (e) { m.ceviri = '⚠️ çevrilemedi'; balonCiz(); durum.textContent = '⚠️ ' + e.message; }
    };
    let kayit = null, kayitKim = null;
    const konus = async kim => {
      const dg = kim === 'ben' ? dBen : dO;
      if (kayit && kayitKim === kim) { // durdur → çöz → çevir
        const k = kayit; kayit = null; dg.classList.remove('kayitta'); [dBen, dO].forEach(x => x.disabled = true);
        mesgul = true;
        try {
          const blob = await k.bitir();
          durum.textContent = 'Ses yazıya dökülüyor…';
          const f32 = await sesCoz(new File([blob], 'kayit.webm', { type: blob.type }));
          if (f32.length < 16000 * 0.4) throw new Error('Kayıt çok kısa. Düğmeye bas, konuş, sonra tekrar bas.');
          const dil = dilBul(kim === 'ben' ? S.ben : S.o).w;
          const y = await konusmaYazi(f32, dil, ayar.model, durumYaz);
          if (!y) throw new Error('Konuşma anlaşılamadı. Telefonu ağzına biraz daha yakın tutup tekrar dene.');
          await isle(kim, y);
        } catch (e) { durum.textContent = '⚠️ ' + e.message; }
        finally { mesgul = false; [dBen, dO].forEach(x => x.disabled = false); }
        return;
      }
      if (mesgul || kayit) return;
      seslendirmeDur();
      try {
        kayit = await kayitBaslat(); kayitKim = kim;
        dg.classList.add('kayitta'); (kim === 'ben' ? dO : dBen).disabled = true;
        durum.textContent = kim === 'ben' ? '🔴 Dinliyorum… bitince düğmeye tekrar bas.' : '🔴 ' + dilBul(S.o).konus + '… ⏹️';
      } catch (e) { kayit = null; durum.textContent = '⚠️ ' + e.message; }
    };
    dBen.onclick = () => konus('ben');
    dO.onclick = () => konus('o');
    const yaziGonder = () => { const y = giris.value.trim(); if (!y || mesgul) return; giris.value = ''; isle('ben', y); };
    gonder.onclick = yaziGonder;
    giris.onkeydown = e => { if (e.key === 'Enter') yaziGonder(); };
    sBen.onchange = () => { S.ben = sBen.value; kaydet(); etiket(); };
    sO.onchange = () => { S.o = sO.value; kaydet(); etiket(); };
    degis.onclick = () => { [S.ben, S.o] = [S.o, S.ben]; sBen.value = S.ben; sO.value = S.o; kaydet(); etiket(); };
    temizle.onclick = () => { S.liste = []; balonCiz(); durum.textContent = ''; };
    c.kapat = () => { if (kayit) kayit.iptal(); kayit = null; seslendirmeDur(); document.querySelectorAll('.buyuk-yazi').forEach(x => x.remove()); };
    etiket(); balonCiz();
  },
});

arac({
  id: 'metin-cevir', grup: 'ceviri', ikon: '🌐', ad: 'Yazı çevir', kisa: 'Yazıyı başka dile çevir',
  aciklama: 'Yazdığın ya da yapıştırdığın metni 21 dil arasında çevirir; istersen sesli okur. Çeviri cihazında yapılır, metin hiçbir yere gönderilmez.',
  girdi: [], mod: 'yok', dugmeYok: true, anahtar: 'ceviri cevir translate ingilizce almanca arapca rusca fransizca dil sozluk',
  ozel(kutu, d, c) {
    let kayitli = {}; try { kayitli = JSON.parse(localStorage.getItem('tc-cevirmen') || '{}'); } catch { }
    c.mc = c.mc || { k: kayitli.ben || 'tr', h: kayitli.o || 'en' };
    const diller = el('div', 'cv-diller'), sK = el('select'), sH = el('select'), degis = el('button', 'kucuk-dugme', '⇄');
    degis.type = 'button'; dilSecimi(sK, c.mc.k); dilSecimi(sH, c.mc.h);
    const lb = (y, s) => { const l = el('label', 'cv-dil'); l.append(el('small', null, y), s); return l; };
    diller.append(lb('Şu dilden', sK), degis, lb('Şu dile', sH));
    kutu.append(diller);
    const t = metinAlani(kutu, c, { anahtar: 'cevirMetin', yer: 'Çevrilecek yazıyı buraya yaz ya da yapıştır…', satir: 6 });
    const cevir = el('button', 'ana-dugme', 'Çevir'); cevir.type = 'button';
    const sonuc = el('div', 'metin-sonuc cv-sonuc'), durum = el('div', 'not'), alt = el('div', 'satir-dugmeler');
    const ses = el('button', 'kucuk-dugme', '🔊 Sesli oku'), kopya = el('button', 'kucuk-dugme', '📋 Kopyala'), buyuk = el('button', 'kucuk-dugme', '⛶ Büyük göster');
    ses.type = kopya.type = buyuk.type = 'button';
    alt.append(ses, kopya, buyuk); alt.hidden = true;
    kutu.append(cevir, durum, sonuc, alt);
    let son = '';
    cevir.onclick = async () => {
      const y = t.value.trim(); if (!y) { bildir('Önce çevrilecek yazıyı gir.'); return; }
      cevir.disabled = true; durum.textContent = 'Çevriliyor…';
      try { son = await ceviriYap(y, c.mc.k, c.mc.h, (o, m) => { durum.textContent = m; }); sonuc.textContent = son; sonuc.dir = 'auto'; alt.hidden = false; durum.textContent = ''; }
      catch (e) { durum.textContent = '⚠️ ' + e.message; }
      finally { cevir.disabled = false; }
    };
    const oku = async () => { try { durum.textContent = '🔊 Okunuyor…'; await dildeSeslendir(son, c.mc.h, {}); durum.textContent = ''; } catch (e) { durum.textContent = '⚠️ ' + e.message; } };
    ses.onclick = oku;
    kopya.onclick = () => panoya(son);
    buyuk.onclick = () => buyukGoster(son, c.mc.h, oku);
    sK.onchange = () => { c.mc.k = sK.value; };
    sH.onchange = () => { c.mc.h = sH.value; };
    degis.onclick = () => { [c.mc.k, c.mc.h] = [c.mc.h, c.mc.k]; sK.value = c.mc.k; sH.value = c.mc.h; if (son) { t.value = son; c.cevirMetin = son; sonuc.textContent = ''; alt.hidden = true; son = ''; } };
    c.kapat = () => { seslendirmeDur(); document.querySelectorAll('.buyuk-yazi').forEach(x => x.remove()); };
  },
});
