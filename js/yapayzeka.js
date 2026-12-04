// =============================================================
// Türk Çakısı - Yapay zekâ araçları (hepsi cihazda çalışır, dosya hiçbir yere gönderilmez)
//  · Sesi yazıya çevir: Whisper (transformers.js, model ilk kullanımda Hugging Face'ten iner)
//  · Metni sese çevir: zerre-tts (8,5 MB Türkçe model, uygulamayla gelir)
//  · Arka planı sil: MODNet (kişi) / BiRefNet (her nesne)
// Çalışma zamanı: ONNX Runtime Web (lib/ai)
// =============================================================
const AI_KOK = () => new URL('lib/ai/', document.baseURI).href;
const AI_WASM = () => ({ mjs: AI_KOK() + 'ort-wasm-simd-threaded.asyncify.mjs', wasm: AI_KOK() + 'ort-wasm-simd-threaded.asyncify.wasm' });
let _ort = null, _tf = null;
function ortHazir() {
  if (!_ort) _ort = import(AI_KOK() + 'ort.webgpu.min.mjs').then(o => {
    o.env.wasm.wasmPaths = AI_WASM();
    o.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
    return o;
  }).catch(e => { _ort = null; throw new Error('Yapay zekâ motoru yüklenemedi (ilk kullanımda internet gerekir).'); });
  return _ort;
}
function tfHazir() {
  if (!_tf) _tf = ortHazir().then(() => import(AI_KOK() + 'transformers.web.min.js')).then(T => {
    T.env.allowLocalModels = false;
    T.env.useBrowserCache = true;
    T.env.backends.onnx.wasm.wasmPaths = AI_WASM();
    return T;
  }).catch(e => { _tf = null; throw new Error('Yapay zekâ kütüphanesi yüklenemedi (ilk kullanımda internet gerekir).'); });
  return _tf;
}
async function gpuVar(f16) {
  try { const a = navigator.gpu && await navigator.gpu.requestAdapter(); return !!a && (!f16 || a.features.has('shader-f16')); } catch { return false; }
}
const mbYaz = b => (b / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: b < 1e7 ? 1 : 0 });
/** transformers.js indirme ilerlemesini tek çubukta topla */
function indirmeTakip(ilerle, ad, bas = 0, pay = 0.4) {
  const d = new Map();
  return p => {
    if (p.status !== 'progress' || !p.file) return;
    d.set(p.file, { l: p.loaded || 0, t: p.total || 0 });
    let l = 0, t = 0; for (const v of d.values()) { l += v.l; t += v.t; }
    if (t > 2e6) ilerle(bas + pay * l / t, `${ad} indiriliyor: ${mbYaz(l)} / ${mbYaz(t)} MB (yalnızca ilk seferde)`);
  };
}
const _hatlar = new Map();
/** Aynı modeli bir kez yükle */
function hatAl(anahtar, kur) {
  if (!_hatlar.has(anahtar)) _hatlar.set(anahtar, kur().catch(e => { _hatlar.delete(anahtar); throw e; }));
  return _hatlar.get(anahtar);
}
function aiHata(e, ne) {
  const m = String(e && e.message || e);
  if (/fetch|network|Failed to fetch|NetworkError|load/i.test(m) && !navigator.onLine) return new Error(`${ne} ilk kullanımda internetten iner. İnternete bağlanıp tekrar dene.`);
  if (/memory|Out of memory|allocation|RangeError/i.test(m)) return new Error(`Cihazın belleği yetmedi. Daha küçük bir dosya ya da "hızlı" modeli dene.`);
  return new Error(`${ne} çalıştırılamadı: ${m.slice(0, 200)}`);
}

// ============== Ses çözme (16 kHz tek kanal) ==============
async function sesCoz(d, hiz = 16000) {
  const oc = new OfflineAudioContext(1, 1, hiz);
  let ab;
  try { ab = await oc.decodeAudioData(await d.arrayBuffer()); }
  catch {
    // tarayıcının açamadığı biçim: önce WAV'a çevir
    const wav = await medyaCevir(d, { format: SES_BICIM.wav.format, video: () => ({ discard: true }), audio: () => ({ numberOfChannels: 1, sampleRate: hiz, forceTranscode: true }) });
    try { ab = await oc.decodeAudioData(wav); } catch { throw new Error(`"${d.name}" içindeki ses açılamadı.`); }
  }
  if (ab.numberOfChannels === 1) return ab.getChannelData(0);
  const s = new Float32Array(ab.length);
  for (let k = 0; k < ab.numberOfChannels; k++) { const c = ab.getChannelData(k); for (let i = 0; i < s.length; i++) s[i] += c[i] / ab.numberOfChannels; }
  return s;
}
/** Uzun sesi ≤30 sn parçalara böl; kesimi sessiz yere denk getir */
function sesParcala(s, hiz = 16000, enUzun = 29) {
  const parcalar = [], pencere = hiz / 10;
  let bas = 0;
  while (bas < s.length) {
    let son = Math.min(s.length, bas + enUzun * hiz);
    if (son < s.length) {
      let enAz = Infinity, yer = son;
      for (let p = bas + 18 * hiz; p + pencere <= son; p += pencere) {
        let e = 0; for (let i = p; i < p + pencere; i++) e += s[i] * s[i];
        if (e < enAz) { enAz = e; yer = p + pencere / 2; }
      }
      son = Math.round(yer);
    }
    const p = s.subarray(bas, son);
    let e = 0; for (let i = 0; i < p.length; i += 4) e += p[i] * p[i];
    parcalar.push({ bas: bas / hiz, ses: p, sessiz: Math.sqrt(e / (p.length / 4)) < 0.004 });
    bas = son;
  }
  return parcalar;
}
const srtZaman = s => { const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000), sn = Math.floor(ms % 60000 / 1000); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sn).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };

const WHISPER = { hizli: { model: 'onnx-community/whisper-base', boyut: '~80 MB' }, dogru: { model: 'onnx-community/whisper-small', boyut: '~250 MB' } };
arac({
  id: 'ses-yazi', grup: 'medya', ikon: '📝', ad: 'Sesi yazıya çevir', kisa: 'Ses kaydı, WhatsApp sesi → yazı',
  aciklama: 'Ses kaydını, WhatsApp sesli mesajını ya da videonun konuşmasını yazıya döker. Türkçe ve başka dilleri anlar; istersen altyazı (SRT) dosyası da yapar. Yapay zekâ modeli ilk kullanımda bir kez iner, ses hiçbir yere gönderilmez.',
  girdi: ['ses', 'video'], anahtar: 'ses yazi cevir konusma metin transkript deşifre desifre whatsapp sesli mesaj altyazi srt whisper dikte kayit', dugme: 'Yazıya çevir',
  secenekler: [
    { id: 'model', ad: 'Model', tur: 'secim', v: 'hizli', secenek: [['hizli', 'Hızlı (' + WHISPER.hizli.boyut + ')'], ['dogru', 'Daha doğru (' + WHISPER.dogru.boyut + ', yavaş)']], not: 'Model ilk seferde iner, sonra internetsiz çalışır.' },
    { id: 'dil', ad: 'Konuşulan dil', tur: 'secim', v: 'turkish', secenek: [['turkish', 'Türkçe'], ['english', 'İngilizce'], ['arabic', 'Arapça'], ['german', 'Almanca'], ['oto', 'Kendisi bulsun']] },
    { id: 'cikti', ad: 'Sonuç', tur: 'secim', v: 'txt', secenek: [['txt', 'Yazı (TXT)'], ['zaman', 'Zamanlı yazı (TXT)'], ['srt', 'Altyazı (SRT)'], ['ikisi', 'Yazı + altyazı']] },
  ],
  async tek(d, a, c) {
    await c.ilerle(0.01, 'Ses açılıyor…');
    const ses = await sesCoz(d);
    if (ses.length < 16000 * 0.3) throw new Error(`"${d.name}" çok kısa ya da içinde ses yok.`);
    const W = WHISPER[a.model] || WHISPER.hizli;
    let asr;
    try {
      const T = await tfHazir();
      asr = await hatAl('asr-' + W.model, () => T.pipeline('automatic-speech-recognition', W.model, { dtype: 'q8', device: 'wasm', progress_callback: indirmeTakip(c.ilerle, 'Yapay zekâ modeli', 0.02, 0.38) }));
    } catch (e) { throw aiHata(e, 'Ses tanıma modeli'); }
    const parcalar = sesParcala(ses), sure = ses.length / 16000, cumleler = [];
    for (let i = 0; i < parcalar.length; i++) {
      const p = parcalar[i];
      await c.ilerle(0.4 + 0.58 * i / parcalar.length, `Dinleniyor… ${sureYaz(p.bas)} / ${sureYaz(sure)}`);
      if (p.sessiz) continue;
      let r;
      try { r = await asr(p.ses, { language: a.dil === 'oto' ? null : a.dil, task: 'transcribe', return_timestamps: true }); }
      catch (e) { throw aiHata(e, 'Ses tanıma'); }
      const ps = p.ses.length / 16000;
      for (const k of (r.chunks && r.chunks.length ? r.chunks : [{ timestamp: [0, ps], text: r.text }])) {
        const y = (k.text || '').trim();
        if (!y || /^\[.*\]$|^\(.*\)$/.test(y)) continue; // [Müzik] gibi işaretler
        const [s0, s1] = k.timestamp || [0, ps];
        if (cumleler.length && cumleler[cumleler.length - 1].y === y) continue; // tekrar takılması
        cumleler.push({ b: p.bas + (s0 ?? 0), s: p.bas + Math.min(s1 ?? ps, ps), y });
      }
    }
    if (!cumleler.length) throw new Error(`"${d.name}" içinde anlaşılır konuşma bulunamadı.`);
    const duz = cumleler.map(k => k.y).join(' ').replace(/\s+/g, ' ').trim();
    const zamanli = cumleler.map(k => `[${sureYaz(k.b)}] ${k.y}`).join('\n');
    const srt = cumleler.map((k, i) => `${i + 1}\n${srtZaman(k.b)} --> ${srtZaman(Math.max(k.s, k.b + 0.5))}\n${k.y}\n`).join('\n');
    const bilgi = `${sureYaz(sure)} ses · ${duz.split(/\s+/).length.toLocaleString('tr-TR')} kelime`;
    const txt = (y, ek) => ({ ad: yeniAd(d.name, ek, 'txt'), blob: new Blob(['﻿' + y], { type: 'text/plain;charset=utf-8' }), bilgi, metin: y });
    const srtS = { ad: yeniAd(d.name, '', 'srt'), blob: new Blob(['﻿' + srt], { type: 'application/x-subrip' }), bilgi: cumleler.length + ' satır altyazı' };
    if (a.cikti === 'srt') return [srtS];
    if (a.cikti === 'zaman') return [txt(zamanli, 'yazi')];
    if (a.cikti === 'ikisi') return [txt(duz, 'yazi'), srtS];
    const r = [txt(duz, 'yazi')];
    r.not = 'Yapay zekâ bazı kelimeleri yanlış duyabilir; önemli yazılarda bir kez okuyup kontrol et.';
    return r;
  },
});

// ============== Metni sese çevir (zerre-tts) ==============
const BIRLER = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
const ONLAR = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
const BUYUKLER = ['', 'bin', 'milyon', 'milyar', 'trilyon', 'katrilyon'];
function sayiYazi(s) {
  s = String(s).replace(/^0+(?=\d)/, '');
  if (/^0+$/.test(s)) return 'sıfır';
  if (s.length > 18) return s.split('').map(c => c === '0' ? 'sıfır' : BIRLER[c]).join(' ');
  const uc = n => { const y = Math.floor(n / 100), o = Math.floor(n % 100 / 10), b = n % 10; return [y ? (y > 1 ? BIRLER[y] + ' ' : '') + 'yüz' : '', ONLAR[o], BIRLER[b]].filter(Boolean).join(' '); };
  const g = []; for (let i = s.length; i > 0; i -= 3) g.unshift(+s.slice(Math.max(0, i - 3), i));
  return g.map((v, i) => { const k = g.length - 1 - i; if (!v) return ''; if (k === 1 && v === 1) return 'bin'; return uc(v) + (k ? ' ' + BUYUKLER[k] : ''); }).filter(Boolean).join(' ');
}
/** Sayıları, işaretleri okunur yaz */
function seslendirmeMetni(y) {
  return y
    .replace(/%\s?(\d+(?:,\d+)?)/g, 'yüzde $1')
    .replace(/(\d{1,3}(?:\.\d{3})+)(?![\d.])/g, m => m.replace(/\./g, ''))
    .replace(/(\d+),(\d+)/g, (m, a, b) => `${sayiYazi(a)} virgül ${sayiYazi(b)}`)
    .replace(/(\d+)/g, m => ` ${sayiYazi(m)} `)
    .replace(/&/g, ' ve ').replace(/\+/g, ' artı ').replace(/=/g, ' eşittir ').replace(/₺/g, ' lira ').replace(/\bTL\b/g, ' lira ')
    .replace(/[\r\n]+/g, '. ').replace(/\.\s*\./g, '.').replace(/\s+/g, ' ').replace(/\s+([.,!?;:…])/g, '$1').trim();
}
let _tts = null;
function ttsHazir() {
  if (!_tts) _tts = (async () => {
    const kok = AI_KOK() + 'ses/';
    const [ort, sozluk, ayar] = await Promise.all([ortHazir(), fetch(kok + 'lexicon-tr.json').then(r => r.json()), fetch(kok + 'model.json').then(r => r.json()), scriptYukle('lib/ai/ses/phonemize-tr.js')]);
    const bayt = new Uint8Array(await (await fetch(kok + 'model-int8.onnx')).arrayBuffer());
    const oturum = await ort.InferenceSession.create(bayt, { executionProviders: ['wasm'] });
    return { ort, sozluk, ayar, oturum };
  })().catch(e => { _tts = null; throw aiHata(e, 'Seslendirme modeli'); });
  return _tts;
}
/** Metni cümlelere (ve çok uzunsa daha küçük parçalara) böl */
function seslendirmeParcalari(y) {
  const l = [];
  for (const c of seslendirmeMetni(y).split(/(?<=[.!?…;:])\s+/)) {
    const k = c.trim(); if (!k) continue;
    const kel = k.split(' ');
    if (kel.length <= 35) { l.push(k); continue; }
    let p = [];
    for (const w of kel) { p.push(w); if (p.length >= 25 && /[,;]$/.test(w) || p.length >= 35) { l.push(p.join(' ')); p = []; } }
    if (p.length) l.push(p.join(' '));
  }
  return l;
}
async function cumleSeslendir(t, cumle, ses, hiz) {
  const { ort, sozluk, ayar, oturum } = t;
  const f = globalThis.zerre.phonemize(cumle, sozluk, sozluk.symbols || ayar.symbols);
  if (f.ids.length < 3) return null;
  const n = f.ids.length, sayi = v => new ort.Tensor('int64', BigInt64Array.from(v.map(BigInt)), [1, n]), tek = v => new ort.Tensor('float32', Float32Array.from([v]), [1]);
  const o = await oturum.run({ tokens: sayi(f.ids), stress: sayi(f.stress), voice: new ort.Tensor('int64', BigInt64Array.from([BigInt(ses)]), [1]), speed: tek(hiz), pitch_shift: tek(0), pitch_range: tek(1) });
  return o.audio.data;
}
function sesBirlestir(parcalar, hiz) {
  const ara = Math.round(hiz * 0.22), top = parcalar.reduce((t, p) => t + p.length + ara, 0), s = new Float32Array(top);
  let o = 0; for (const p of parcalar) { s.set(p, o); o += p.length + ara; }
  let tepe = 0; for (let i = 0; i < s.length; i++) tepe = Math.max(tepe, Math.abs(s[i]));
  if (tepe > 0.99) for (let i = 0; i < s.length; i++) s[i] *= 0.99 / tepe;
  return s;
}
function wavYap(f32, hiz) {
  const n = f32.length, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, hiz, true); v.setUint32(28, hiz * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const x = Math.max(-1, Math.min(1, f32[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
  return new Blob([b], { type: 'audio/wav' });
}
arac({
  id: 'metin-ses', grup: 'medya', ikon: '🔊', ad: 'Metni sese çevir', kisa: 'Yazıyı sesli oku, MP3 yap',
  aciklama: 'Yazdığın Türkçe metni yapay zekâ sesiyle okur. Dinleyebilir ya da MP3 olarak kaydedebilirsin. İnternet gerekmez, metin hiçbir yere gönderilmez.',
  girdi: [], mod: 'yok', anahtar: 'metin ses cevir seslendir oku sesli okuma tts konusma mp3 yazi ses yapay zeka', dugme: '💾 Ses dosyası yap',
  secenekler: [
    { id: 'ses', ad: 'Ses', tur: 'secim', v: 0, secenek: [[0, '1. ses'], [1, '2. ses']] },
    { id: 'hiz', ad: 'Hız', tur: 'kaydir', v: 1, min: 0.6, max: 1.6, adim: 0.05 },
    { id: 'bicim', ad: 'Dosya biçimi', tur: 'secim', v: 'mp3', secenek: [['mp3', 'MP3'], ['wav', 'WAV']] },
  ],
  ozel(kutu, d, c) {
    metinAlani(kutu, c, { anahtar: 'ttsMetin', yer: 'Okunacak yazıyı buraya yaz ya da yapıştır…\nÖrnek: Merhaba! Bugün hava çok güzel, 25 derece olacak.', satir: 8 });
    const alt = el('div', 'satir-dugmeler'), dinle = el('button', 'ana-dugme kucuk', '▶️ Dinle'), dur = el('button', 'kucuk-dugme', '⏹️ Durdur'), durum = el('span', 'not');
    dinle.type = dur.type = 'button'; dur.hidden = true;
    alt.append(dinle, dur, durum); kutu.append(alt);
    let oturum = 0, ac = null;
    const bitir = () => { oturum++; if (ac) { ac.close().catch(() => { }); ac = null; } dinle.hidden = false; dur.hidden = true; };
    dur.onclick = () => { bitir(); durum.textContent = ''; };
    dinle.onclick = async () => {
      const y = (c.ttsMetin || '').trim();
      if (!y) { bildir('Önce okunacak yazıyı gir.'); return; }
      bitir(); const ben = ++oturum;
      dinle.hidden = true; dur.hidden = false; durum.textContent = 'Ses hazırlanıyor…';
      try {
        const t = await ttsHazir(); if (ben !== oturum) return;
        const hiz = t.ayar.sample_rate; ac = new AudioContext();
        let zaman = ac.currentTime + 0.05;
        const parca = seslendirmeParcalari(y);
        for (let i = 0; i < parca.length; i++) {
          durum.textContent = `Okunuyor… ${i + 1}/${parca.length}`;
          const s = await cumleSeslendir(t, parca[i], +ayar.ses, +ayar.hiz);
          if (ben !== oturum) return;
          if (!s) continue;
          const b = ac.createBuffer(1, s.length, hiz); b.copyToChannel(s, 0);
          const k = ac.createBufferSource(); k.buffer = b; k.connect(ac.destination);
          zaman = Math.max(zaman, ac.currentTime + 0.02); k.start(zaman); zaman += b.duration + 0.22;
          await nefes();
        }
        const kalan = Math.max(0, zaman - ac.currentTime);
        durum.textContent = '';
        setTimeout(() => { if (ben === oturum) bitir(); }, kalan * 1000);
      } catch (e) { if (ben === oturum) { bitir(); durum.textContent = '⚠️ ' + e.message; } }
    };
    c.kapat = () => bitir();
  },
  async calistir(_, a, c) {
    const y = (c.ttsMetin || '').trim();
    if (!y) throw new Error('Önce okunacak yazıyı gir.');
    await c.ilerle(0.02, 'Ses modeli hazırlanıyor…');
    const t = await ttsHazir(), hiz = t.ayar.sample_rate, parca = seslendirmeParcalari(y), sesler = [];
    for (let i = 0; i < parca.length; i++) {
      await c.ilerle(0.05 + 0.8 * i / parca.length, `Seslendiriliyor ${i + 1}/${parca.length}`);
      const s = await cumleSeslendir(t, parca[i], +a.ses, +a.hiz);
      if (s) sesler.push(s);
    }
    if (!sesler.length) throw new Error('Bu yazı seslendirilemedi. Türkçe harflerle yazılmış bir metin dene.');
    const tum = sesBirlestir(sesler, hiz), wav = wavYap(tum, hiz);
    const ad = (y.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).slice(0, 5).join('-') || 'ses').toLocaleLowerCase('tr').slice(0, 40);
    const bilgi = `${sureYaz(tum.length / hiz)} ses`;
    if (a.bicim === 'wav') return [{ ad: ad + '.wav', blob: wav, bilgi }];
    await c.ilerle(0.9, 'MP3 yapılıyor…');
    const buf = await medyaCevir(new File([wav], 'ses.wav', { type: 'audio/wav' }), { format: SES_BICIM.mp3.format, mp3: true, video: () => ({ discard: true }), audio: M => ({ bitrate: M.QUALITY_HIGH, forceTranscode: true }) });
    return [{ ad: ad + '.mp3', blob: new Blob([buf], { type: 'audio/mpeg' }), bilgi }];
  },
});

// ============== Arka planı sil (yapay zekâ) ==============
const ARKA_MODEL = {
  kisi: { model: 'Xenova/modnet', boyut: '~26 MB' },
  hepsi: { url: 'https://huggingface.co/BritishWerewolf/U-2-Net/resolve/main/onnx/model.onnx', boyut: '~176 MB' },
};
/** Büyük model dosyasını bir kez indir, cihazda sakla */
async function modelDosyasi(url, ilerle, ad, bas, pay) {
  let c = null;
  try { c = await caches.open('turk-cakisi-modeller'); const h = await c.match(url); if (h) return new Uint8Array(await h.arrayBuffer()); } catch { c = null; }
  const y = await fetch(url);
  if (!y.ok) throw new Error('Model indirilemedi (' + y.status + ')');
  const top = +y.headers.get('content-length') || 0, okuyucu = y.body.getReader(), parca = [];
  let al = 0;
  for (;;) {
    const { done, value } = await okuyucu.read(); if (done) break;
    parca.push(value); al += value.length;
    if (top) ilerle(bas + pay * al / top, `${ad} indiriliyor: ${mbYaz(al)} / ${mbYaz(top)} MB (yalnızca ilk seferde)`);
  }
  const blob = new Blob(parca);
  if (c) await c.put(url, new Response(blob)).catch(() => { });
  return new Uint8Array(await blob.arrayBuffer());
}
/** Maske (0-255, W×H) üret */
async function arkaPlanMaskesi(t, tur, ilerle) {
  const W = t.width, H = t.height;
  if (tur === 'hepsi') {
    const ort = await ortHazir();
    const oturum = await hatAl('u2net', async () => ort.InferenceSession.create(await modelDosyasi(ARKA_MODEL.hepsi.url, ilerle, 'Yapay zekâ modeli', 0.02, 0.5), { executionProviders: ['wasm'] }));
    await ilerle(0.55, 'Nesne ayrılıyor…');
    const N = 320, k = tuval(N, N), kg = k.getContext('2d');
    kg.imageSmoothingQuality = 'high'; kg.drawImage(t, 0, 0, N, N);
    const p = kg.getImageData(0, 0, N, N).data, x = new Float32Array(3 * N * N);
    let enb = 1; for (let i = 0; i < N * N; i++) enb = Math.max(enb, p[i * 4], p[i * 4 + 1], p[i * 4 + 2]);
    const ort_ = [0.485, 0.456, 0.406], sap = [0.229, 0.224, 0.225];
    for (let i = 0; i < N * N; i++) for (let ch = 0; ch < 3; ch++) x[ch * N * N + i] = (p[i * 4 + ch] / enb - ort_[ch]) / sap[ch];
    const o = await oturum.run({ [oturum.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, N, N]) });
    const m = o[oturum.outputNames[0]].data;
    let mn = Infinity, mx = -Infinity; for (let i = 0; i < N * N; i++) { if (m[i] < mn) mn = m[i]; if (m[i] > mx) mx = m[i]; }
    const mk = tuval(N, N), mg = mk.getContext('2d'), mv = mg.createImageData(N, N);
    for (let i = 0; i < N * N; i++) { const v = Math.round(255 * (m[i] - mn) / ((mx - mn) || 1)); mv.data[i * 4] = mv.data[i * 4 + 1] = mv.data[i * 4 + 2] = v; mv.data[i * 4 + 3] = 255; }
    mg.putImageData(mv, 0, 0);
    const b = tuval(W, H), bg = b.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.drawImage(mk, 0, 0, W, H);
    const d = bg.getImageData(0, 0, W, H).data, a = new Uint8ClampedArray(W * H);
    for (let i = 0; i < W * H; i++) { const v = d[i * 4]; a[i] = v < 20 ? 0 : v > 235 ? 255 : (v - 20) * 255 / 215; } // kenarı netleştir
    return a;
  }
  const T = await tfHazir();
  const hat = await hatAl('modnet', () => T.pipeline('background-removal', ARKA_MODEL.kisi.model, { device: 'wasm', dtype: 'fp32', progress_callback: indirmeTakip(ilerle, 'Yapay zekâ modeli', 0.02, 0.5) }));
  await ilerle(0.55, 'Kişi ayrılıyor…');
  const cikti = await hat(T.RawImage.fromCanvas(t)), sonuc = Array.isArray(cikti) ? cikti[0] : cikti;
  const mt = sonuc.toCanvas(), b = tuval(W, H), bg = b.getContext('2d');
  bg.imageSmoothingQuality = 'high'; bg.drawImage(mt, 0, 0, W, H);
  const d = bg.getImageData(0, 0, W, H).data, a = new Uint8ClampedArray(W * H), kanal = sonuc.channels === 4 ? 3 : 0;
  for (let i = 0; i < W * H; i++) a[i] = d[i * 4 + kanal];
  return a;
}
arac({
  id: 'arkaplan-yz', grup: 'resim', ikon: '✂️', ad: 'Arka planı sil (yapay zekâ)', kisa: 'Kişiyi/nesneyi otomatik ayır',
  aciklama: 'Fotoğraftaki kişiyi ya da nesneyi yapay zekâyla bulur, arka planı siler. Arka planı saydam, beyaz ya da istediğin renk yapabilirsin. Model ilk kullanımda bir kez iner; fotoğraf hiçbir yere gönderilmez.',
  girdi: ['resim'], anahtar: 'arka plan sil kaldir dekupe seffaf transparan yapay zeka kisi urun fotograf vesikalik beyaz zemin remove background', dugme: 'Arka planı sil',
  secenekler: [
    { id: 'model', ad: 'Fotoğrafta ne var?', tur: 'secim', v: 'kisi', secenek: [['kisi', 'Kişi / portre (hızlı, ' + ARKA_MODEL.kisi.boyut + ')'], ['hepsi', 'Her türlü nesne (' + ARKA_MODEL.hepsi.boyut + ')']], not: 'Ürün, hayvan, eşya için "Her türlü nesne"yi seç.' },
    { id: 'zemin', ad: 'Yeni arka plan', tur: 'secim', v: 'saydam', secenek: [['saydam', 'Saydam (PNG)'], ['beyaz', 'Beyaz'], ['renk', 'Renk seç'], ['bulanik', 'Bulanık (portre etkisi)']] },
    { id: 'renk', ad: 'Arka plan rengi', tur: 'renk', v: '#1e88e5', goster: a => a.zemin === 'renk' },
  ],
  async tek(d, a, c) {
    await c.ilerle(0.01, 'Fotoğraf açılıyor…');
    const r = await resimAc(d), [W, H] = sinirla(r.width, r.height, 6000, 36e6), t = resimTuvale(r, W, H);
    let mask;
    try { mask = await arkaPlanMaskesi(t, a.model, c.ilerle); } catch (e) { throw aiHata(e, 'Arka plan silme'); }
    await c.ilerle(0.9, 'Kenarlar yerleştiriliyor…');
    const g = t.getContext('2d'), v = g.getImageData(0, 0, W, H), p = v.data;
    let dolu = 0;
    for (let i = 0; i < W * H; i++) { p[i * 4 + 3] = Math.min(p[i * 4 + 3], mask[i]); if (mask[i] > 128) dolu++; }
    if (dolu < W * H * 0.005) throw new Error('Fotoğrafta ayrılacak bir kişi/nesne bulunamadı.' + (a.model === 'kisi' ? ' "Her türlü nesne" seçeneğini dene.' : ''));
    g.putImageData(v, 0, 0);
    if (a.zemin === 'saydam') return [await resimSonuc(t, d, 'arkaplansiz', 'png')];
    const s = tuval(W, H), sg = s.getContext('2d');
    if (a.zemin === 'bulanik') { sg.filter = `blur(${Math.max(6, Math.round(Math.max(W, H) / 90))}px)`; sg.drawImage(r, -W * 0.03, -H * 0.03, W * 1.06, H * 1.06); sg.filter = 'none'; }
    else { sg.fillStyle = a.zemin === 'beyaz' ? '#fff' : a.renk; sg.fillRect(0, 0, W, H); }
    sg.drawImage(t, 0, 0);
    return [await resimSonuc(s, d, a.zemin === 'bulanik' ? 'portre' : 'yeni-zemin', 'jpg')];
  },
});
