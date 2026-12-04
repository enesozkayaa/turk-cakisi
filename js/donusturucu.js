// =============================================================
// Türk Çakısı - dönüştürücüler
// =============================================================

// ---------- Resim biçimi ----------
arac({
  id: 'resim-bicim', grup: 'donustur', ikon: '🖼️', ad: 'Resim biçimi dönüştür', kisa: 'HEIC, PNG, WEBP → JPG…',
  aciklama: 'iPhone fotoğrafı (HEIC), PNG, WEBP, GIF, BMP… her türlü resmi JPG, PNG ya da WEBP\'ye çevirir.',
  girdi: ['resim'], anahtar: 'donustur cevir jpg jpeg png webp heic heif gif bmp avif bicim format', dugme: 'Dönüştür',
  secenekler: [
    { id: 'bicim', ad: 'Neye çevrilsin?', tur: 'secim', v: 'jpg', secenek: [['jpg', 'JPG'], ['png', 'PNG'], ['webp', 'WEBP']] },
    { id: 'kalite', ad: 'Kalite', tur: 'kaydir', v: 90, min: 30, max: 100, birim: '%', goster: a => a.bicim !== 'png' },
    { id: 'zemin', ad: 'Saydam yerlerin rengi', tur: 'renk', v: '#ffffff', goster: a => a.bicim === 'jpg' },
  ],
  async tek(d, a) {
    const r = await resimAc(d);
    const [w, h] = sinirla(r.width, r.height);
    const t = resimTuvale(r, w, h, a.bicim === 'jpg' ? a.zemin : null);
    return [{ ad: yeniAd(d.name, '', a.bicim), blob: await tuvalBlob(t, a.bicim, a.kalite / 100), bilgi: `${t.width}×${t.height}` }];
  },
});

// ---------- Resim → PDF ----------
arac({
  id: 'resim-pdf', grup: 'donustur', ikon: '📄', ad: 'Resimden PDF\'e', kisa: 'Fotoğrafları PDF yap',
  aciklama: 'Fotoğrafları (JPG, PNG, HEIC…) istediğin sırayla tek bir PDF\'e ya da her birini ayrı PDF\'e çevirir.',
  girdi: ['resim'], mod: 'birlestir', anahtar: 'resim fotograf jpg png heic pdf yap cevir donustur', dugme: 'PDF yap',
  secenekler: [
    { id: 'tek', ad: 'Dosya', tur: 'secim', v: 'tek', secenek: [['tek', 'Hepsi tek PDF'], ['ayri', 'Her resim ayrı PDF']] },
    { id: 'sayfa', ad: 'Sayfa boyutu', tur: 'secim', liste: true, v: 'oto', secenek: [['oto', 'A4 (yönü resme göre)'], ['a4', 'A4 dikey'], ['a4y', 'A4 yatay'], ['resim', 'Resmin kendi boyutu']] },
    { id: 'bosluk', ad: 'Kenar boşluğu', tur: 'secim', v: 10, secenek: [[0, 'Yok'], [10, 'İnce'], [20, 'Geniş']], goster: a => a.sayfa !== 'resim' },
    { id: 'ad', ad: 'PDF\'in adı', tur: 'yazi', v: 'resimler', goster: a => a.tek === 'tek' },
  ],
  async calistir(dosyalar, a, c) {
    const { PDFDocument } = await pdfLib();
    if (a.tek === 'tek') {
      const p = await PDFDocument.create();
      for (let i = 0; i < dosyalar.length; i++) {
        await c.ilerle(i / dosyalar.length, dosyalar[i].name);
        await resimSayfasiEkle(p, dosyalar[i], { sayfa: a.sayfa, bosluk: +a.bosluk });
      }
      return [{ ad: (a.ad || 'resimler').trim().replace(/\.pdf$/i, '') + '.pdf', blob: await pdfBlob(p), bilgi: p.getPageCount() + ' sayfa' }];
    }
    const cikti = [];
    for (let i = 0; i < dosyalar.length; i++) {
      await c.ilerle(i / dosyalar.length, dosyalar[i].name);
      const p = await PDFDocument.create();
      await resimSayfasiEkle(p, dosyalar[i], { sayfa: a.sayfa, bosluk: +a.bosluk });
      cikti.push({ ad: yeniAd(dosyalar[i].name, '', 'pdf'), blob: await pdfBlob(p) });
    }
    return cikti;
  },
});

// ---------- PDF → resim ----------
arac({
  id: 'pdf-resim', grup: 'donustur', ikon: '🖼️', ad: 'PDF\'ten resme', kisa: 'Her sayfayı JPG/PNG yap',
  aciklama: 'PDF\'in her sayfasını ayrı bir resim (JPG ya da PNG) olarak kaydeder.',
  girdi: ['pdf'], anahtar: 'pdf resim jpg png cevir donustur sayfa goruntu', dugme: 'Resimlere çevir',
  secenekler: [
    { id: 'bicim', ad: 'Biçim', tur: 'secim', v: 'jpg', secenek: [['jpg', 'JPG'], ['png', 'PNG']] },
    { id: 'dpi', ad: 'Netlik', tur: 'secim', v: 150, secenek: [[96, 'Ekran'], [150, 'İyi'], [300, 'Baskı (çok net)']] },
    { id: 'hangi', ad: 'Sayfalar', tur: 'secim', v: 'hepsi', secenek: [['hepsi', 'Hepsi'], ['aralik', 'Seçtiklerim']] },
    { id: 'aralik', ad: 'Hangi sayfalar?', tur: 'yazi', v: '1', yer: '1, 3-5', goster: a => a.hangi === 'aralik' },
  ],
  async tek(d, a, c) {
    const b = await pdfOku(d);
    const liste = a.hangi === 'aralik' ? araliklar(a.aralik, b.numPages).flat() : Array.from({ length: b.numPages }, (_, i) => i + 1);
    const cikti = [], hane = String(b.numPages).length;
    for (let i = 0; i < liste.length; i++) {
      await c.ilerle(i / liste.length, `Sayfa ${liste[i]}`);
      let o = a.dpi / 72;
      const s = await b.getPage(liste[i]), g = s.getViewport({ scale: o });
      const [w] = sinirla(g.width, g.height, 12000, 60e6); o *= w / g.width;
      const t = await sayfaCiz(b, liste[i], o, true);
      cikti.push({ ad: yeniAd(d.name, 'sayfa' + String(liste[i]).padStart(hane, '0'), a.bicim), blob: await tuvalBlob(t, a.bicim, 0.92), bilgi: `${t.width}×${t.height}` });
    }
    b.destroy();
    return cikti;
  },
});
