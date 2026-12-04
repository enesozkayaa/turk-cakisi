// =============================================================
// Türk Çakısı - ses ve video (mediabunny + tarayıcının kendi kodlayıcıları)
// =============================================================
let _mb = null;
async function medyaKutuphane(mp3) {
  if (!_mb) _mb = import(new URL('lib/medya/mediabunny.min.mjs', document.baseURI).href);
  const M = await _mb;
  if (mp3 && !(await M.canEncodeAudio('mp3'))) {
    const E = await import(new URL('lib/medya/mp3-encoder.min.mjs', document.baseURI).href);
    if (!medyaKutuphane.mp3) { E.registerMp3Encoder(); medyaKutuphane.mp3 = true; }
  }
  return M;
}

/** "1:30", "90", "1:02:03" → saniye. Boşsa null */
function sureOku(y) {
  y = String(y || '').trim().replace(',', '.');
  if (!y) return null;
  const p = y.split(':').map(Number);
  if (p.some(isNaN)) throw new Error(`"${y}" süre olarak anlaşılamadı. Örnek: 1:30`);
  return p.reduce((t, v) => t * 60 + v, 0);
}
function sureYaz(s) {
  s = Math.max(0, s || 0);
  const sa = Math.floor(s / 3600), dk = Math.floor(s % 3600 / 60), sn = s % 60;
  const sn2 = sn.toFixed(sn % 1 ? 1 : 0).replace('.', ',').padStart(sn < 10 ? (sn % 1 ? 4 : 2) : 0, '0');
  return (sa ? sa + ':' + String(dk).padStart(2, '0') : dk) + ':' + sn2;
}

const SES_BICIM = {
  mp3: { ad: 'MP3', son: 'mp3', format: M => new M.Mp3OutputFormat(), mp3: true },
  m4a: { ad: 'M4A (AAC)', son: 'm4a', format: M => new M.Mp4OutputFormat(), codec: 'aac' },
  wav: { ad: 'WAV', son: 'wav', format: M => new M.WavOutputFormat() },
  ogg: { ad: 'OGG (Opus)', son: 'ogg', format: M => new M.OggOutputFormat(), codec: 'opus' },
};
const KALITE = M => ({ dusuk: M.QUALITY_LOW, orta: M.QUALITY_MEDIUM, yuksek: M.QUALITY_HIGH, cokyuksek: M.QUALITY_VERY_HIGH });

/** Ortak dönüştürme: dosya → yeni dosya (Blob) */
async function medyaCevir(d, { format, video, audio, trim, ilerle, mp3 }) {
  const M = await medyaKutuphane(mp3);
  const input = new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(d) });
  let girdi;
  try { girdi = await input.getTracks(); } catch (e) { throw new Error(`"${d.name}" açılamadı. Bu biçim desteklenmiyor olabilir.`); }
  if (!girdi.length) throw new Error(`"${d.name}" içinde ses ya da görüntü bulunamadı.`);
  const output = new M.Output({ format: format(M), target: new M.BufferTarget() });
  const c = await M.Conversion.init({ input, output, video: video && video(M), audio: audio && audio(M), trim, showWarnings: false });
  if (!c.isValid) {
    const ses = c.discardedTracks.find(t => t.track.type === 'audio');
    if (ses && ses.reason === 'no_encodable_target_codec') throw new Error('Bu tarayıcı bu ses biçimini kaydedemiyor. Başka bir biçim seç (ör. MP3 ya da WAV).');
    if (!girdi.some(t => t.type === 'audio') && !video) throw new Error(`"${d.name}" içinde ses yok.`);
    throw new Error('Bu dosya bu tarayıcıda dönüştürülemiyor. Güncel Chrome ya da Edge ile dene.');
  }
  if (ilerle) c.onProgress = o => ilerle(o);
  await c.execute();
  return output.target.buffer;
}

// ---------- Videodan sesi çıkar ----------
arac({
  id: 'video-ses', grup: 'medya', ikon: '🎵', ad: 'Videodan sesi çıkar', kisa: 'MP4 → MP3',
  aciklama: 'Videonun sesini ayrı bir ses dosyası (MP3, M4A, WAV) olarak kaydeder. İstersen yalnızca bir bölümünü alırsın.',
  girdi: ['video'], anahtar: 'video ses cikar mp3 muzik mp4 donustur audio', dugme: 'Sesi çıkar',
  secenekler: [
    { id: 'bicim', ad: 'Ses biçimi', tur: 'secim', v: 'mp3', secenek: [['mp3', 'MP3'], ['m4a', 'M4A'], ['wav', 'WAV']] },
    { id: 'kalite', ad: 'Kalite', tur: 'secim', v: 'yuksek', secenek: [['orta', 'Orta'], ['yuksek', 'Yüksek'], ['cokyuksek', 'Çok yüksek']], goster: a => a.bicim !== 'wav' },
    { id: 'bas', ad: 'Başlangıç (boş = baştan)', tur: 'yazi', v: '', yer: '0:00', kaydetme: true },
    { id: 'son', ad: 'Bitiş (boş = sona kadar)', tur: 'yazi', v: '', yer: '1:30', kaydetme: true },
  ],
  async tek(d, a, c) {
    const b = SES_BICIM[a.bicim], bas = sureOku(a.bas), son = sureOku(a.son);
    const buf = await medyaCevir(d, {
      format: b.format, mp3: b.mp3, ilerle: o => c.ilerle(o, `Ses çıkarılıyor %${Math.round(o * 100)}`),
      video: () => ({ discard: true }), audio: M => ({ codec: b.codec, bitrate: b.son === 'wav' ? undefined : KALITE(M)[a.kalite] }),
      trim: bas != null || son != null ? { start: bas ?? undefined, end: son ?? undefined } : undefined,
    });
    return [{ ad: yeniAd(d.name, '', b.son), blob: new Blob([buf], { type: { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav' }[b.son] }) }];
  },
});

// ---------- Ses dönüştür ----------
arac({
  id: 'ses-cevir', grup: 'medya', ikon: '🎧', ad: 'Ses dönüştür', kisa: 'WAV, M4A, OGG → MP3',
  aciklama: 'Ses kayıtlarını ve müzikleri başka biçime çevirir, istersen bir bölümünü keser. WhatsApp sesleri (OPUS/OGG) de olur.',
  girdi: ['ses'], anahtar: 'ses donustur cevir mp3 wav m4a ogg opus whatsapp kayit muzik kes', dugme: 'Dönüştür',
  secenekler: [
    { id: 'bicim', ad: 'Neye çevrilsin?', tur: 'secim', v: 'mp3', secenek: [['mp3', 'MP3'], ['m4a', 'M4A'], ['wav', 'WAV'], ['ogg', 'OGG']] },
    { id: 'kalite', ad: 'Kalite', tur: 'secim', v: 'yuksek', secenek: [['dusuk', 'Küçük dosya'], ['orta', 'Orta'], ['yuksek', 'Yüksek'], ['cokyuksek', 'Çok yüksek']], goster: a => a.bicim !== 'wav' },
    { id: 'mono', ad: 'Tek kanal (mono): dosya yarıya iner', tur: 'onay', v: false },
    { id: 'bas', ad: 'Başlangıç (boş = baştan)', tur: 'yazi', v: '', yer: '0:00', kaydetme: true },
    { id: 'son', ad: 'Bitiş (boş = sona kadar)', tur: 'yazi', v: '', yer: '1:30', kaydetme: true },
  ],
  async tek(d, a, c) {
    const b = SES_BICIM[a.bicim], bas = sureOku(a.bas), son = sureOku(a.son);
    const buf = await medyaCevir(d, {
      format: b.format, mp3: b.mp3, ilerle: o => c.ilerle(o, `Dönüştürülüyor %${Math.round(o * 100)}`),
      video: () => ({ discard: true }),
      audio: M => ({ codec: b.codec, numberOfChannels: a.mono ? 1 : undefined, bitrate: b.son === 'wav' ? undefined : KALITE(M)[a.kalite], forceTranscode: true }),
      trim: bas != null || son != null ? { start: bas ?? undefined, end: son ?? undefined } : undefined,
    });
    return [{ ad: yeniAd(d.name, uzanti(d.name) === b.son ? 'yeni' : '', b.son), blob: new Blob([buf], { type: { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg' }[b.son] }) }];
  },
  boyutKarsilastir: true,
});

// ---------- Video kırp / küçült ----------
arac({
  id: 'video-kirp', grup: 'medya', ikon: '🎞️', ad: 'Video kes / küçült', kisa: 'Bölüm al, boyutu düşür',
  aciklama: 'Videonun istediğin bölümünü keser ve/veya boyutunu küçültür (WhatsApp, e-posta için). Sonuç MP4 olur.',
  girdi: ['video'], enCok: 1, anahtar: 'video kes kirp kucult sikistir boyut mp4 whatsapp trim', dugme: 'Videoyu hazırla',
  secenekler: [
    { id: 'boyut', ad: 'Görüntü boyutu', tur: 'secim', v: 720, secenek: [[0, 'Aynı'], [1080, '1080p'], [720, '720p'], [480, '480p']] },
    { id: 'kalite', ad: 'Kalite', tur: 'secim', v: 'orta', secenek: [['dusuk', 'Küçük dosya'], ['orta', 'Dengeli'], ['yuksek', 'Yüksek']] },
    { id: 'ses', ad: 'Sesi koru', tur: 'onay', v: true },
  ],
  ozel(kutu, dosyalar, c) {
    if (!dosyalar.length) { kutu.hidden = true; return; }
    const d = dosyalar[0];
    const v = el('video', 'video-onizleme'); v.controls = true; v.playsInline = true; v.preload = 'metadata';
    v.src = URL.createObjectURL(d);
    const bilgi = el('p', 'not orta', 'Yükleniyor…');
    const sat = el('div', 'kes-satir');
    const basD = el('button', 'kucuk-dugme', '⏮️ Başlangıç: 0:00'), sonD = el('button', 'kucuk-dugme', '⏭️ Bitiş: sona kadar'), sifir = el('button', 'kucuk-dugme', '↺ Tamamı');
    [basD, sonD, sifir].forEach(b => b.type = 'button');
    sat.append(basD, sonD, sifir);
    kutu.append(el('b', 'kart-baslik', '✂️ Hangi bölüm?'), v, el('p', 'not', 'Videoyu oynatıp istediğin yerde durdur, sonra "Başlangıç" ya da "Bitiş" düğmesine bas.'), sat, bilgi);
    c.kes = c.kes || { bas: 0, son: null };
    const yaz = () => {
      basD.textContent = '⏮️ Başlangıç: ' + sureYaz(c.kes.bas);
      sonD.textContent = '⏭️ Bitiş: ' + (c.kes.son == null ? 'sona kadar' : sureYaz(c.kes.son));
      const uz = (c.kes.son ?? v.duration) - c.kes.bas;
      if (isFinite(v.duration)) bilgi.textContent = `Video ${sureYaz(v.duration)} · ${v.videoWidth}×${v.videoHeight} · seçilen bölüm ${sureYaz(uz)}`;
    };
    v.onloadedmetadata = yaz;
    v.onerror = () => { bilgi.textContent = 'Bu video tarayıcıda önizlenemiyor; yine de dönüştürmeyi deneyebilirsin.'; };
    basD.onclick = () => { c.kes.bas = v.currentTime; if (c.kes.son != null && c.kes.son <= c.kes.bas) c.kes.son = null; yaz(); };
    sonD.onclick = () => { if (v.currentTime <= c.kes.bas) { bildir('Bitiş, başlangıçtan sonra olmalı.'); return; } c.kes.son = v.currentTime; yaz(); };
    sifir.onclick = () => { c.kes = { bas: 0, son: null }; yaz(); };
  },
  async tek(d, a, c) {
    const k = c.kes || { bas: 0, son: null };
    const buf = await medyaCevir(d, {
      format: M => new M.Mp4OutputFormat({ fastStart: 'in-memory' }),
      ilerle: o => c.ilerle(o, `Video hazırlanıyor %${Math.round(o * 100)} (uzun videolarda birkaç dakika sürebilir)`),
      video: M => track => {
        const w = track.displayWidth, h = track.displayHeight, kisa = Math.min(w, h), hedef = +a.boyut;
        const o = hedef && kisa > hedef ? hedef / kisa : 1, cift = x => Math.max(2, Math.round(x * o / 2) * 2);
        return { codec: 'avc', width: cift(w), height: cift(h), fit: 'fill', bitrate: KALITE(M)[a.kalite], forceTranscode: true };
      },
      audio: M => a.ses ? { codec: 'aac', bitrate: M.QUALITY_MEDIUM } : { discard: true },
      trim: k.bas || k.son != null ? { start: k.bas || undefined, end: k.son ?? undefined } : undefined,
    });
    return [{ ad: yeniAd(d.name, 'kesik', 'mp4'), blob: new Blob([buf], { type: 'video/mp4' }) }];
  },
  boyutKarsilastir: true,
});
