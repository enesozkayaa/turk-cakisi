// =============================================================
// Türk Çakısı - Arşiv: ZIP / RAR / 7Z / TAR aç, ZIP / 7Z / TAR.GZ yap
// libarchive.js (libarchive'in WebAssembly derlemesi, MIT). Her şey cihazda.
// =============================================================
UZANTI.arsiv = ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'tbz', 'tbz2', 'xz', 'txz', 'zst', 'lz', 'lzma', 'cab', 'iso', 'arj', 'lha', 'lzh', 'cpio'];
Object.assign(TUR_AD, { arsiv: 'Arşiv (ZIP/RAR)' });
Object.assign(TUR_IKON, { arsiv: '🗜️' });
GRUPLAR.splice(GRUPLAR.findIndex(g => g.id === 'medya'), 0, { id: 'arsiv', ad: 'Arşiv (ZIP, RAR)', ikon: '🗜️' });

let _arsiv = null;
async function arsivKutuphane() {
  if (!_arsiv) _arsiv = import(new URL('lib/arsiv/libarchive.js', document.baseURI).href).then(L => {
    L.Archive.init({ workerUrl: new URL('lib/arsiv/worker-bundle.js', document.baseURI).href });
    return L;
  }).catch(e => { _arsiv = null; throw new Error('Arşiv aracı yüklenemedi (ilk kullanımda internet gerekir).'); });
  return _arsiv;
}
/** Klasör ağacını [{yol, dosya}] listesine çevir */
function arsivDuzle(agac, on = '', l = []) {
  for (const [ad, v] of Object.entries(agac || {})) {
    if (v instanceof File || v instanceof Blob) l.push({ yol: on + ad, dosya: v });
    else if (v && typeof v === 'object' && !('extract' in v)) arsivDuzle(v, on + ad + '/', l);
  }
  return l;
}
const sifreHatasi = e => /passphrase|password|encrypt|decrypt/i.test(String(e && e.message || e));

arac({
  id: 'arsiv-ac', grup: 'arsiv', ikon: '📂', ad: 'ZIP / RAR aç', kisa: 'ZIP, RAR, 7Z, TAR içini çıkar',
  aciklama: 'Sıkıştırılmış dosyanın (ZIP, RAR, 7Z, TAR, GZ…) içindeki dosyaları çıkarır. İstediğini tek tek indirebilir ya da hepsini klasörleriyle birlikte alabilirsin. Şifreli arşivler için şifreyi yaz.',
  girdi: ['arsiv'], anahtar: 'zip rar 7z 7zip winrar winzip tar gz ac cikar ayikla extract arsiv sikistirilmis dosya klasor', dugme: 'İçini çıkar',
  secenekler: [
    { id: 'sifre', ad: 'Arşiv şifresi (varsa)', tur: 'sifre', v: '', kaydetme: true, not: 'Şifresiz arşivlerde boş bırak.' },
    { id: 'klasor', ad: 'Klasörleri koru', tur: 'onay', v: true, not: 'Kapalıysa tüm dosyalar tek yerde listelenir.' },
  ],
  async tek(d, a, c) {
    await c.ilerle(0.05, 'Arşiv açılıyor…');
    const { Archive } = await arsivKutuphane();
    let ar;
    try { ar = await Archive.open(d); } catch (e) { throw new Error(`"${d.name}" açılamadı. Bozuk ya da desteklenmeyen bir arşiv olabilir.`); }
    try {
      const sifreli = await ar.hasEncryptedData().catch(() => null);
      if (sifreli && !a.sifre) throw new Error(`"${d.name}" şifreli. "Arşiv şifresi" kutusuna şifreyi yazıp tekrar dene.`);
      if (a.sifre) await ar.usePassword(a.sifre);
      await c.ilerle(0.2, 'Dosyalar çıkarılıyor…');
      let agac;
      try { agac = await ar.extractFiles(); }
      catch (e) { throw new Error(sifreHatasi(e) || a.sifre ? `"${d.name}" açılamadı: şifre yanlış olabilir.` : `"${d.name}" içi çıkarılamadı. Arşiv bozuk olabilir.`); }
      const liste = arsivDuzle(agac);
      if (!liste.length) throw new Error(`"${d.name}" içinde dosya yok.`);
      const coklu = (typeof aracDosyalari !== 'undefined' ? aracDosyalari.length : 1) > 1, kok = coklu ? anaAd(d.name) + '/' : '';
      const sonuc = liste.map(x => {
        const yol = a.klasor ? kok + x.yol : x.yol.split('/').pop();
        return { ad: yol, blob: x.dosya instanceof File ? new File([x.dosya], x.yol.split('/').pop(), { type: tahminiTur(x.yol) }) : x.dosya, bilgi: a.klasor && x.yol.includes('/') ? '📁 ' + x.yol.slice(0, x.yol.lastIndexOf('/')) : '' };
      });
      sonuc.not = `${liste.length} dosya çıkarıldı.${liste.length > 1 ? ' "Hepsini indir" klasörleriyle birlikte tek ZIP verir.' : ''}`;
      return sonuc;
    } finally { try { ar.close && ar.close(); } catch { } }
  },
});
function tahminiTur(ad) {
  const u = uzanti(ad);
  return MIME[u] || { mp3: 'audio/mpeg', mp4: 'video/mp4', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', gif: 'image/gif', svg: 'image/svg+xml' }[u] || 'application/octet-stream';
}

async function zipJs() { await scriptYukle('lib/arsiv/zip-native.min.js'); return window.zip; }
// Zaten sıkıştırılmış dosyaları (jpg, mp4, zip…) yeniden sıkıştırmak boşuna vakit kaybı
const SIKISMIS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'avif', 'mp3', 'm4a', 'aac', 'ogg', 'opus', 'mp4', 'mov', 'mkv', 'webm', 'zip', 'rar', '7z', 'gz', 'xz', 'docx', 'xlsx', 'pptx']);
arac({
  id: 'arsiv-yap', grup: 'arsiv', ikon: '🗜️', ad: 'ZIP yap (sıkıştır)', kisa: 'Dosyaları tek ZIP\'te topla',
  aciklama: 'Seçtiğin dosyaları tek bir ZIP dosyasında toplar ve küçültür. İstersen şifre koyabilirsin (AES-256); şifreli ZIP\'i açmak için o şifre gerekir. Windows\'ta şifreli ZIP için 7-Zip ya da WinRAR gerekir.',
  girdi: [...Object.keys(UZANTI), 'diger'], mod: 'birlestir', anahtar: 'zip yap sikistir arsivle paketle winrar sifreli zip klasor tek dosya kucult', dugme: 'ZIP yap',
  dosyaNotu: 'Her türden dosya · birden çok dosya seçebilirsin',
  secenekler: [
    { id: 'seviye', ad: 'Sıkıştırma', tur: 'secim', v: 6, secenek: [[1, 'Hızlı'], [6, 'Normal'], [9, 'En küçük']] },
    { id: 'sifre', ad: 'Şifre (isteğe bağlı)', tur: 'sifre', v: '', kaydetme: true, not: 'Boş bırakırsan şifresiz olur. Şifreyi unutursan arşiv açılamaz!' },
    { id: 'ad', ad: 'ZIP\'in adı', tur: 'yazi', v: '', yer: 'arsiv', kaydetme: true },
  ],
  async calistir(dosyalar, a, c) {
    await c.ilerle(0.02, 'Hazırlanıyor…');
    const Z = await zipJs();
    const w = new Z.ZipWriter(new Z.BlobWriter('application/zip'), a.sifre ? { password: a.sifre, encryptionStrength: 3 } : {});
    const kullanilan = new Set(), giren = dosyalar.reduce((t, d) => t + d.size, 0) || 1;
    let biten = 0;
    for (const d of dosyalar) {
      let n = d.name, i = 2;
      while (kullanilan.has(n.toLowerCase())) n = `${anaAd(d.name)} (${i++})${uzanti(d.name) ? '.' + uzanti(d.name) : ''}`;
      kullanilan.add(n.toLowerCase());
      const bas = biten;
      await w.add(n, new Z.BlobReader(d), {
        level: SIKISMIS.has(uzanti(d.name)) ? 0 : +a.seviye, lastModDate: new Date(d.lastModified || Date.now()),
        onprogress: (x, t) => { c.ilerle(0.05 + 0.9 * (bas + x) / giren, `Sıkıştırılıyor: ${d.name}`); },
      });
      biten += d.size;
    }
    const blob = await w.close();
    const ad = ((a.ad || '').trim().replace(/[\/:*?"<>|]/g, '').replace(/\.zip$/i, '') || (dosyalar.length === 1 ? anaAd(dosyalar[0].name) : 'arsiv')) + '.zip';
    return [{ ad, blob, bilgi: `${dosyalar.length} dosya${a.sifre ? ' · 🔒 şifreli' : ''} · %${Math.max(0, Math.round(100 - blob.size / giren * 100))} küçüldü` }];
  },
});
