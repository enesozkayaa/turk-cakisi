// =============================================================
// Türk Çakısı - PDF araçları
// =============================================================
const A4 = [595.28, 841.89]; // nokta (pt)
const MM = 72 / 25.4;

/** Resmi PDF'e yeni sayfa olarak ekler. sayfa: 'resim' | 'a4' | 'a4y' | 'oto' */
async function resimSayfasiEkle(pdf, d, { sayfa = 'resim', bosluk = 0, kalite = 0.92 } = {}) {
  const r = await resimAc(d);
  const [w, h] = sinirla(r.width, r.height, 5000, 25e6);
  const png = /png|gif|webp/.test(d.type) || /png|gif|webp/.test(uzanti(d.name));
  const t = resimTuvale(r, w, h, png ? null : '#fff');
  r.close && r.close();
  const bayt = new Uint8Array(await (await tuvalBlob(t, png ? 'png' : 'jpg', kalite)).arrayBuffer());
  const img = png ? await pdf.embedPng(bayt) : await pdf.embedJpg(bayt);
  let pw, ph;
  if (sayfa === 'resim') { pw = r.width * 0.75; ph = r.height * 0.75; } // 96 dpi → pt
  else if (sayfa === 'a4') [pw, ph] = A4;
  else if (sayfa === 'a4y') [ph, pw] = A4;
  else [pw, ph] = w > h ? [A4[1], A4[0]] : A4;
  const b = sayfa === 'resim' ? 0 : bosluk * MM;
  const s = pdf.addPage([pw, ph]);
  const o = Math.min((pw - 2 * b) / w, (ph - 2 * b) / h);
  const iw = w * o, ih = h * o;
  s.drawImage(img, { x: (pw - iw) / 2, y: (ph - ih) / 2, width: iw, height: ih });
}

// ---------- Birleştir ----------
arac({
  id: 'pdf-birlestir', grup: 'pdf', ikon: '📎', ad: 'PDF birleştir', kisa: 'Birden çok PDF\'i tek dosya yap',
  aciklama: 'PDF ve resimleri istediğin sırayla tek bir PDF dosyasında birleştirir. Sırayı ↑ ↓ ile değiştir.',
  girdi: ['pdf', 'resim'], mod: 'birlestir', enAz: 2, anahtar: 'birlestir ekle merge tek dosya', dugme: 'Birleştir',
  secenekler: [{ id: 'ad', ad: 'Yeni dosyanın adı', tur: 'yazi', v: 'birlesik', yer: 'birlesik' }],
  async calistir(dosyalar, a, c) {
    const { PDFDocument } = await pdfLib();
    const yeni = await PDFDocument.create();
    for (let i = 0; i < dosyalar.length; i++) {
      const d = dosyalar[i];
      await c.ilerle(i / dosyalar.length, d.name);
      if (dosyaTuru(d) === 'pdf') {
        const k = await pdfDuzenle(d);
        (await yeni.copyPages(k, k.getPageIndices())).forEach(s => yeni.addPage(s));
      } else await resimSayfasiEkle(yeni, d, { sayfa: 'oto', bosluk: 10 });
    }
    return [{ ad: (a.ad || 'birlesik').trim().replace(/\.pdf$/i, '') + '.pdf', blob: await pdfBlob(yeni), bilgi: yeni.getPageCount() + ' sayfa' }];
  },
});

// ---------- Böl ----------
arac({
  id: 'pdf-bol', grup: 'pdf', ikon: '✂️', ad: 'PDF böl', kisa: 'Sayfaları ayrı dosyalara ayır',
  aciklama: 'PDF\'i her sayfa ayrı olacak şekilde, istediğin aralıklarla ya da her N sayfada bir böler.',
  girdi: ['pdf'], anahtar: 'bol ayir split parcala', dugme: 'Böl',
  secenekler: [
    { id: 'yontem', ad: 'Nasıl bölünsün?', tur: 'secim', v: 'her', secenek: [['her', 'Her sayfa ayrı'], ['aralik', 'Aralıklarla'], ['n', 'Her N sayfada']] },
    { id: 'aralik', ad: 'Aralıklar', tur: 'yazi', v: '1-3, 4-6', yer: '1-3, 4-6, 7-', not: 'Her virgül ayrı bir dosya olur. "7-" = 7\'den sona kadar.', goster: a => a.yontem === 'aralik' },
    { id: 'n', ad: 'Kaç sayfada bir?', tur: 'sayi', v: 2, min: 1, birim: 'sayfa', goster: a => a.yontem === 'n' },
  ],
  async tek(d, a, c) {
    const { PDFDocument } = await pdfLib();
    const k = await pdfDuzenle(d), n = k.getPageCount();
    let gruplar;
    if (a.yontem === 'aralik') gruplar = araliklar(a.aralik, n);
    else { const m = a.yontem === 'n' ? Math.max(1, +a.n || 1) : 1; gruplar = []; for (let i = 1; i <= n; i += m) gruplar.push(Array.from({ length: Math.min(m, n - i + 1) }, (_, j) => i + j)); }
    const cikti = [];
    for (let i = 0; i < gruplar.length; i++) {
      await c.ilerle(i / gruplar.length, `${i + 1}. parça`);
      const g = gruplar[i], y = await PDFDocument.create();
      (await y.copyPages(k, g.map(x => x - 1))).forEach(s => y.addPage(s));
      const ek = g.length === 1 ? `s${g[0]}` : `s${g[0]}-${g[g.length - 1]}`;
      cikti.push({ ad: yeniAd(d.name, ek, 'pdf'), blob: await pdfBlob(y), bilgi: g.length + ' sayfa' });
    }
    return cikti;
  },
});

// ---------- Sayfa sil / ayıkla ----------
arac({
  id: 'pdf-ayikla', grup: 'pdf', ikon: '🗂️', ad: 'Sayfa sil / ayıkla', kisa: 'İstediğin sayfaları al ya da çıkar',
  aciklama: 'Sadece istediğin sayfaları yeni bir PDF\'e alır ya da istemediğin sayfaları siler.',
  girdi: ['pdf'], anahtar: 'sayfa sil cikar ayikla sec al extract delete',
  secenekler: [
    { id: 'islem', ad: 'Ne yapılsın?', tur: 'secim', v: 'al', secenek: [['al', 'Sadece bunları al'], ['sil', 'Bunları sil']] },
    { id: 'aralik', ad: 'Sayfalar', tur: 'yazi', v: '1-3', yer: '1, 3, 5-8', not: 'Örnek: 1, 3, 5-8' },
  ],
  async tek(d, a, c) {
    const { PDFDocument } = await pdfLib();
    const k = await pdfDuzenle(d), n = k.getPageCount();
    const secili = araliklar(a.aralik, n).flat();
    const liste = a.islem === 'sil' ? k.getPageIndices().map(i => i + 1).filter(i => !secili.includes(i)) : secili;
    if (!liste.length) throw new Error('Hiç sayfa kalmıyor. Bütün sayfaları silemezsin.');
    const y = await PDFDocument.create();
    (await y.copyPages(k, liste.map(x => x - 1))).forEach(s => y.addPage(s));
    return [{ ad: yeniAd(d.name, a.islem === 'sil' ? 'duzenli' : 'secilen', 'pdf'), blob: await pdfBlob(y), bilgi: `${liste.length} sayfa` }];
  },
});

// ---------- Sayfaları düzenle (görsel) ----------
arac({
  id: 'pdf-sayfalar', grup: 'pdf', ikon: '🧩', ad: 'Sayfaları düzenle', kisa: 'Sırala, döndür, sil (görerek)',
  aciklama: 'Sayfaların küçük resimlerini görerek yerini değiştir, döndür ya da sil.',
  girdi: ['pdf'], mod: 'tek', enCok: 1, anahtar: 'sirala siralama dondur sil sayfa duzenle organize', dugme: 'Kaydet',
  ozel(kutu, dosyalar, c) {
    if (!dosyalar.length) { kutu.hidden = true; return; }
    kutu.append(el('b', 'kart-baslik', '🧩 Sayfalar'), el('p', 'not', 'Sürükleyerek ya da ◀ ▶ ile taşı. ⟳ döndürür, 🗑 siler (tekrar basınca geri alır).'));
    const iz = el('div', 'sayfa-izgara');
    kutu.append(iz, el('p', 'not', 'Sayfalar yükleniyor…'));
    const d = dosyalar[0];
    c.sayfalar = null;
    (async () => {
      const b = await pdfOku(d);
      c.sayfalar = [];
      for (let i = 1; i <= b.numPages; i++) c.sayfalar.push({ no: i, aci: 0, sil: false, resim: null });
      kutu.lastChild.remove();
      const ciz = () => {
        iz.replaceChildren();
        c.sayfalar.forEach((s, i) => {
          const k = el('div', 'sayfa-kart' + (s.sil ? ' silindi' : ''));
          k.draggable = true;
          const r = el('div', 'sayfa-resim');
          if (s.resim) { const t = kopyaTuval(s.resim); t.style.transform = `rotate(${s.aci}deg)`; r.append(t); }
          const alt = el('div', 'sayfa-alt');
          const btn = (y, f, t) => { const x = el('button', 'mini', y); x.title = t; x.onclick = e => { e.preventDefault(); f(); ciz(); }; return x; };
          alt.append(
            btn('◀', () => { if (i > 0) [c.sayfalar[i - 1], c.sayfalar[i]] = [c.sayfalar[i], c.sayfalar[i - 1]]; }, 'Sola taşı'),
            btn('⟳', () => { s.aci = (s.aci + 90) % 360; }, 'Döndür'),
            btn(s.sil ? '↩' : '🗑', () => { s.sil = !s.sil; }, s.sil ? 'Geri al' : 'Sil'),
            btn('▶', () => { if (i < c.sayfalar.length - 1) [c.sayfalar[i + 1], c.sayfalar[i]] = [c.sayfalar[i], c.sayfalar[i + 1]]; }, 'Sağa taşı'));
          k.append(r, el('span', 'sayfa-no', s.no), alt);
          k.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', i); k.classList.add('tasiniyor'); });
          k.addEventListener('dragend', () => k.classList.remove('tasiniyor'));
          k.addEventListener('dragover', e => e.preventDefault());
          k.addEventListener('drop', e => {
            e.preventDefault(); e.stopPropagation();
            const j = +e.dataTransfer.getData('text/plain');
            if (isNaN(j) || j === i) return;
            const [x] = c.sayfalar.splice(j, 1); c.sayfalar.splice(i, 0, x); ciz();
          });
          iz.append(k);
        });
      };
      ciz();
      for (const s of c.sayfalar) {
        const sy = await b.getPage(s.no), g = sy.getViewport({ scale: 1 });
        s.resim = await sayfaCiz(b, s.no, 140 / Math.max(g.width, g.height));
        ciz();
      }
      b.destroy();
    })().catch(e => kutu.append(el('p', 'uyari-yazi', e.message)));
  },
  async calistir(dosyalar, a, c) {
    if (!c.sayfalar) throw new Error('Sayfalar daha yükleniyor, biraz bekle.');
    const kalan = c.sayfalar.filter(s => !s.sil);
    if (!kalan.length) throw new Error('Bütün sayfaları sildin. En az bir sayfa kalmalı.');
    const { PDFDocument, degrees } = await pdfLib();
    const k = await pdfDuzenle(dosyalar[0]), y = await PDFDocument.create();
    const sayfalar = await y.copyPages(k, kalan.map(s => s.no - 1));
    sayfalar.forEach((s, i) => { if (kalan[i].aci) s.setRotation(degrees((s.getRotation().angle + kalan[i].aci) % 360)); y.addPage(s); });
    return [{ ad: yeniAd(dosyalar[0].name, 'duzenli', 'pdf'), blob: await pdfBlob(y), bilgi: kalan.length + ' sayfa' }];
  },
});

// ---------- Döndür ----------
arac({
  id: 'pdf-dondur', grup: 'pdf', ikon: '🔃', ad: 'PDF döndür', kisa: 'Yan duran sayfaları düzelt',
  aciklama: 'Bütün sayfaları ya da seçtiğin sayfaları 90°, 180° döndürür.',
  girdi: ['pdf'], anahtar: 'dondur cevir rotate yan',
  secenekler: [
    { id: 'aci', ad: 'Yön', tur: 'secim', v: 90, secenek: [[90, '↻ Sağa 90°'], [270, '↺ Sola 90°'], [180, '180°']] },
    { id: 'hangi', ad: 'Hangi sayfalar?', tur: 'secim', v: 'hepsi', secenek: [['hepsi', 'Hepsi'], ['tek', 'Tekler'], ['cift', 'Çiftler'], ['aralik', 'Seçtiklerim']] },
    { id: 'aralik', ad: 'Sayfalar', tur: 'yazi', v: '1', yer: '1, 3-5', goster: a => a.hangi === 'aralik' },
  ],
  async tek(d, a) {
    const { degrees } = await pdfLib();
    const k = await pdfDuzenle(d), n = k.getPageCount();
    const secili = a.hangi === 'aralik' ? new Set(araliklar(a.aralik, n).flat()) : null;
    k.getPages().forEach((s, i) => {
      const no = i + 1;
      const uy = a.hangi === 'hepsi' || (a.hangi === 'tek' && no % 2 === 1) || (a.hangi === 'cift' && no % 2 === 0) || (secili && secili.has(no));
      if (uy) s.setRotation(degrees((s.getRotation().angle + +a.aci) % 360));
    });
    return [{ ad: yeniAd(d.name, 'dondurulmus', 'pdf'), blob: await pdfBlob(k) }];
  },
});

// ---------- Sıkıştır ----------
arac({
  id: 'pdf-sikistir', grup: 'pdf', ikon: '🗜️', ad: 'PDF sıkıştır', kisa: 'Dosya boyutunu küçült',
  aciklama: 'Sayfaları yeniden resimleyerek PDF\'in boyutunu küçültür. Özellikle taranmış ve fotoğraflı PDF\'lerde çok etkilidir.',
  girdi: ['pdf'], anahtar: 'sikistir kucult boyut azalt compress mb', boyutKarsilastir: true, dugme: 'Sıkıştır',
  secenekler: [
    { id: 'seviye', ad: 'Sıkıştırma', tur: 'secim', v: 'orta', secenek: [['az', 'Az (net)'], ['orta', 'Orta'], ['cok', 'Çok (küçük)']] },
    { id: 'gri', ad: 'Siyah-beyaz yap (daha da küçülür)', tur: 'onay', v: false },
  ],
  async tek(d, a, c) {
    const [dpi, kal] = { az: [150, 0.75], orta: [110, 0.6], cok: [80, 0.45] }[a.seviye] || [110, 0.6];
    const { PDFDocument } = await pdfLib();
    const b = await pdfOku(d), y = await PDFDocument.create();
    for (let i = 1; i <= b.numPages; i++) {
      await c.ilerle((i - 1) / b.numPages, `Sayfa ${i}/${b.numPages}`);
      const s = await b.getPage(i), g = s.getViewport({ scale: 1 });
      const t = await sayfaCiz(b, i, dpi / 72);
      if (a.gri) { const x = t.getContext('2d'); x.globalCompositeOperation = 'saturation'; x.fillStyle = '#000'; x.fillRect(0, 0, t.width, t.height); }
      const j = await y.embedJpg(new Uint8Array(await (await tuvalBlob(t, 'jpg', kal)).arrayBuffer()));
      y.addPage([g.width, g.height]).drawImage(j, { x: 0, y: 0, width: g.width, height: g.height });
    }
    b.destroy();
    const blob = await pdfBlob(y);
    if (blob.size >= d.size) return [{ ad: d.name, blob: d.slice(0, d.size, 'application/pdf'), bilgi: 'zaten yeterince küçük, aslı bırakıldı' }];
    return [{ ad: yeniAd(d.name, 'kucuk', 'pdf'), blob, bilgi: `önce ${boyutYaz(d.size)}` }];
  },
});

// ---------- Sayfa numarası ----------
arac({
  id: 'pdf-numara', grup: 'pdf', ikon: '🔢', ad: 'Sayfa numarası ekle', kisa: 'Sayfaların altına numara yaz',
  aciklama: 'Her sayfaya istediğin yerde ve biçimde sayfa numarası ekler.',
  girdi: ['pdf'], anahtar: 'sayfa numarasi numaralandir page number',
  secenekler: [
    { id: 'konum', ad: 'Yer', tur: 'secim', liste: true, v: 'alt-orta', secenek: [['alt-orta', 'Alt orta'], ['alt-sag', 'Alt sağ'], ['alt-sol', 'Alt sol'], ['ust-orta', 'Üst orta'], ['ust-sag', 'Üst sağ'], ['ust-sol', 'Üst sol']] },
    { id: 'bicim', ad: 'Biçim', tur: 'secim', liste: true, v: '{n}', secenek: [['{n}', '1'], ['Sayfa {n}', 'Sayfa 1'], ['{n} / {t}', '1 / 10'], ['Sayfa {n} / {t}', 'Sayfa 1 / 10'], ['- {n} -', '- 1 -']] },
    { id: 'bas', ad: 'İlk numara', tur: 'sayi', v: 1, min: 0 },
    { id: 'kapak', ad: 'İlk sayfaya (kapak) numara koyma', tur: 'onay', v: false },
    { id: 'boyut', ad: 'Yazı boyutu', tur: 'kaydir', v: 11, min: 7, max: 24, birim: ' pt' },
    { id: 'renk', ad: 'Renk', tur: 'renk', v: '#333333' },
  ],
  async tek(d, a) {
    const k = await pdfDuzenle(d), sayfalar = k.getPages(), n = sayfalar.length;
    const ilk = a.kapak ? 1 : 0, toplam = n - ilk + (+a.bas || 0) - 1;
    for (let i = ilk; i < n; i++) {
      const s = sayfalar[i], { width: W, height: H } = s.getSize();
      const no = i - ilk + (+a.bas || 0);
      const yazi = a.bicim.replace('{n}', no).replace('{t}', toplam);
      const t = yaziTuvali(yazi, { boyut: 40, renk: a.renk, kalin: false });
      const img = await k.embedPng(new Uint8Array(await (await tuvalBlob(t, 'png')).arrayBuffer()));
      const h = a.boyut * 1.3, w = t.width / t.height * h, m = 22;
      const [dik, yatay] = a.konum.split('-');
      const x = yatay === 'orta' ? (W - w) / 2 : yatay === 'sag' ? W - m - w : m;
      const y = dik === 'alt' ? m - 4 : H - m - h + 4;
      s.drawImage(img, { x, y, width: w, height: h });
    }
    return [{ ad: yeniAd(d.name, 'numarali', 'pdf'), blob: await pdfBlob(k) }];
  },
});

// ---------- Filigran ----------
/** (cx, cy) merkezli, aci derece döndürülmüş resim çizer */
function ortadanCiz(s, img, cx, cy, w, h, aci, saydam, degrees) {
  const r = aci * Math.PI / 180;
  const x = cx - (w / 2 * Math.cos(r) - h / 2 * Math.sin(r));
  const y = cy - (w / 2 * Math.sin(r) + h / 2 * Math.cos(r));
  s.drawImage(img, { x, y, width: w, height: h, rotate: degrees(aci), opacity: saydam });
}
arac({
  id: 'pdf-filigran', grup: 'pdf', ikon: '💧', ad: 'PDF\'e filigran ekle', kisa: '"GİZLİDİR" gibi yazı bas',
  aciklama: 'Her sayfaya yarı saydam bir yazı (ör. GİZLİDİR, ÖRNEKTİR, adın) basar.',
  girdi: ['pdf'], anahtar: 'filigran watermark damga gizli yazi',
  secenekler: [
    { id: 'yazi', ad: 'Filigran yazısı', tur: 'yazi', v: 'GİZLİDİR' },
    { id: 'yerlesim', ad: 'Yerleşim', tur: 'secim', v: 'orta', secenek: [['orta', 'Ortada tek'], ['doseli', 'Döşeli (her yere)']] },
    { id: 'aci', ad: 'Açı', tur: 'secim', v: 45, secenek: [[45, 'Çapraz'], [0, 'Yatay']] },
    { id: 'boyut', ad: 'Büyüklük', tur: 'kaydir', v: 60, min: 10, max: 100, birim: '%' },
    { id: 'saydam', ad: 'Görünürlük', tur: 'kaydir', v: 25, min: 5, max: 100, birim: '%' },
    { id: 'renk', ad: 'Renk', tur: 'renk', v: '#c8102e' },
  ],
  async tek(d, a) {
    if (!String(a.yazi || '').trim()) throw new Error('Filigran yazısını yaz.');
    const { degrees } = await pdfLib();
    const k = await pdfDuzenle(d);
    const t = yaziTuvali(a.yazi.trim(), { boyut: 60, renk: a.renk });
    const img = await k.embedPng(new Uint8Array(await (await tuvalBlob(t, 'png')).arrayBuffer()));
    const oran = t.height / t.width;
    for (const s of k.getPages()) {
      const { width: W, height: H } = s.getSize();
      if (a.yerlesim === 'orta') {
        const uzun = (+a.aci ? Math.hypot(W, H) : W) * a.boyut / 100;
        ortadanCiz(s, img, W / 2, H / 2, uzun, uzun * oran, +a.aci, a.saydam / 100, degrees);
      } else {
        const w = Math.min(W, H) * a.boyut / 100 * 0.6, h = w * oran;
        const ax = w * 1.4, ay = h * 4;
        for (let y = ay / 2; y < H + ay; y += ay) for (let x = (Math.round(y / ay) % 2) * ax / 2; x < W + ax; x += ax)
          ortadanCiz(s, img, x, y, w, h, +a.aci, a.saydam / 100, degrees);
      }
    }
    return [{ ad: yeniAd(d.name, 'filigranli', 'pdf'), blob: await pdfBlob(k) }];
  },
});

// ---------- İmza ekle ----------
arac({
  id: 'pdf-imza', grup: 'pdf', ikon: '✍️', ad: 'PDF\'e imza ekle', kisa: 'Parmağınla imzala, yerleştir',
  aciklama: 'İmzanı parmağınla ya da fareyle at (veya imza fotoğrafını yükle), sonra sayfada istediğin yere sürükle.',
  girdi: ['pdf'], mod: 'tek', enCok: 1, anahtar: 'imza imzala signature paraf', dugme: 'İmzalı PDF\'i oluştur',
  secenekler: [
    { id: 'hangi', ad: 'İmza hangi sayfalara?', tur: 'secim', v: 'bu', secenek: [['bu', 'Sadece bu sayfa'], ['hepsi', 'Bütün sayfalar'], ['son', 'Son sayfa']] },
  ],
  ozel(kutu, dosyalar, c) {
    if (!dosyalar.length) { kutu.hidden = true; return; }
    // 1) imza alanı
    kutu.append(el('b', 'kart-baslik', '1) İmzanı at'));
    const pad = tuval(700, 240);
    pad.className = 'imza-pad';
    const pc = pad.getContext('2d');
    let renk = '#0b2a8a', ciziyor = false, son = null, bos = true;
    const dugmeler = el('div', 'satir-dugmeler');
    const temizle = el('button', 'kucuk-dugme', '🧽 Temizle');
    const mavi = el('button', 'kucuk-dugme secili', '🔵 Mavi'), siyah = el('button', 'kucuk-dugme', '⚫ Siyah');
    const yukle = el('label', 'kucuk-dugme', '🖼️ İmza fotoğrafı');
    const yInput = el('input'); yInput.type = 'file'; yInput.accept = 'image/*'; yInput.hidden = true; yukle.append(yInput);
    dugmeler.append(temizle, mavi, siyah, yukle);
    kutu.append(pad, dugmeler);
    [mavi, siyah].forEach(b => b.onclick = e => { e.preventDefault(); renk = b === mavi ? '#0b2a8a' : '#111'; mavi.classList.toggle('secili', b === mavi); siyah.classList.toggle('secili', b === siyah); });
    const nokta = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; };
    pad.addEventListener('pointerdown', e => { e.preventDefault(); pad.setPointerCapture(e.pointerId); ciziyor = true; son = nokta(e); });
    pad.addEventListener('pointermove', e => {
      if (!ciziyor) return;
      const p = nokta(e);
      pc.strokeStyle = renk; pc.lineWidth = 5; pc.lineCap = 'round'; pc.lineJoin = 'round';
      pc.beginPath(); pc.moveTo(...son); pc.lineTo(...p); pc.stroke();
      son = p; bos = false;
    });
    const bitir = () => { if (ciziyor) { ciziyor = false; imzaHazirla(); } };
    pad.addEventListener('pointerup', bitir); pad.addEventListener('pointercancel', bitir);
    temizle.onclick = e => { e.preventDefault(); pc.clearRect(0, 0, pad.width, pad.height); bos = true; c.imza = null; yerlestirCiz(); };
    yInput.onchange = async () => {
      const f = yInput.files[0]; if (!f) return;
      const r = await resimAc(f);
      pc.clearRect(0, 0, pad.width, pad.height);
      const o = Math.min(pad.width / r.width, pad.height / r.height);
      pc.drawImage(r, (pad.width - r.width * o) / 2, (pad.height - r.height * o) / 2, r.width * o, r.height * o);
      // beyaz zemini saydam yap
      const v = pc.getImageData(0, 0, pad.width, pad.height), p = v.data;
      for (let i = 0; i < p.length; i += 4) { const l = (p[i] + p[i + 1] + p[i + 2]) / 3; if (l > 200) p[i + 3] = 0; else if (l > 150) p[i + 3] = Math.round(p[i + 3] * (200 - l) / 50); }
      pc.putImageData(v, 0, 0);
      bos = false; imzaHazirla();
    };
    function imzaHazirla() {
      if (bos) return;
      // boş kenarları kırp
      const v = pc.getImageData(0, 0, pad.width, pad.height).data;
      let x0 = pad.width, y0 = pad.height, x1 = 0, y1 = 0;
      for (let y = 0; y < pad.height; y++) for (let x = 0; x < pad.width; x++) if (v[(y * pad.width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 <= x0) return;
      const t = tuval(x1 - x0 + 8, y1 - y0 + 8);
      t.getContext('2d').drawImage(pad, x0 - 4, y0 - 4, t.width, t.height, 0, 0, t.width, t.height);
      c.imza = t;
      if (!c.yer) c.yer = { x: 0.6, y: 0.8, w: 0.3 };
      yerlestirCiz();
    }
    // 2) yerleştirme
    kutu.append(el('b', 'kart-baslik ara-baslik', '2) Sayfada yerini seç'), el('p', 'not', 'İmzayı sürükleyerek taşı. Büyüklüğünü aşağıdan ayarla.'));
    const gezin = el('div', 'satir-dugmeler orta');
    const onceki = el('button', 'kucuk-dugme', '◀'), sonraki = el('button', 'kucuk-dugme', '▶'), sayfaYazi = el('span', 'not', '');
    gezin.append(onceki, sayfaYazi, sonraki);
    const sahne = el('div', 'imza-sahne');
    const sayfaT = tuval(10, 10); sayfaT.className = 'imza-sayfa';
    const imzaImg = el('img', 'imza-yer'); imzaImg.alt = 'imza'; imzaImg.hidden = true;
    sahne.append(sayfaT, imzaImg);
    const boyut = el('input'); boyut.type = 'range'; boyut.min = 5; boyut.max = 80; boyut.value = 30; boyut.className = 'tam';
    kutu.append(gezin, sahne, el('span', 'not', 'İmza büyüklüğü'), boyut);
    c.sayfa = 1;
    let belge = null;
    function yerlestirCiz() {
      if (!c.imza || !c.yer) { imzaImg.hidden = true; return; }
      imzaImg.hidden = false;
      if (imzaImg.dataset.kaynak !== String(c.imza.width + 'x' + c.imza.height)) { imzaImg.src = c.imza.toDataURL(); imzaImg.dataset.kaynak = c.imza.width + 'x' + c.imza.height; }
      imzaImg.style.left = c.yer.x * 100 + '%'; imzaImg.style.top = c.yer.y * 100 + '%'; imzaImg.style.width = c.yer.w * 100 + '%';
      boyut.value = Math.round(c.yer.w * 100);
    }
    boyut.oninput = () => { if (c.yer) { c.yer.w = boyut.value / 100; yerlestirCiz(); } };
    let surukle = null;
    imzaImg.addEventListener('pointerdown', e => { e.preventDefault(); imzaImg.setPointerCapture(e.pointerId); surukle = [e.clientX, e.clientY, c.yer.x, c.yer.y]; });
    imzaImg.addEventListener('pointermove', e => {
      if (!surukle) return;
      const r = sahne.getBoundingClientRect();
      c.yer.x = Math.max(0, Math.min(1 - c.yer.w, surukle[2] + (e.clientX - surukle[0]) / r.width));
      const yH = imzaImg.offsetHeight / r.height;
      c.yer.y = Math.max(0, Math.min(1 - yH, surukle[3] + (e.clientY - surukle[1]) / r.height));
      yerlestirCiz();
    });
    imzaImg.addEventListener('pointerup', () => surukle = null);
    sahne.addEventListener('pointerdown', e => {
      if (e.target !== sayfaT || !c.imza) return;
      const r = sahne.getBoundingClientRect();
      c.yer.x = Math.max(0, Math.min(1 - c.yer.w, (e.clientX - r.left) / r.width - c.yer.w / 2));
      c.yer.y = Math.max(0, (e.clientY - r.top) / r.height - 0.03);
      yerlestirCiz();
    });
    async function sayfaGoster() {
      if (!belge) return;
      c.sayfa = Math.max(1, Math.min(belge.numPages, c.sayfa));
      sayfaYazi.textContent = `Sayfa ${c.sayfa} / ${belge.numPages}`;
      const s = await belge.getPage(c.sayfa), g = s.getViewport({ scale: 1 });
      const t = await sayfaCiz(belge, c.sayfa, 900 / Math.max(g.width, g.height));
      sayfaT.width = t.width; sayfaT.height = t.height; sayfaT.getContext('2d').drawImage(t, 0, 0);
      yerlestirCiz();
    }
    onceki.onclick = e => { e.preventDefault(); c.sayfa--; sayfaGoster(); };
    sonraki.onclick = e => { e.preventDefault(); c.sayfa++; sayfaGoster(); };
    pdfOku(dosyalar[0]).then(b => { belge = b; c.sayfa = b.numPages; sayfaGoster(); }).catch(e => kutu.append(el('p', 'uyari-yazi', e.message)));
  },
  async calistir(dosyalar, a, c) {
    if (!c.imza) throw new Error('Önce imzanı at (ya da imza fotoğrafı yükle).');
    const k = await pdfDuzenle(dosyalar[0]);
    const img = await k.embedPng(new Uint8Array(await (await tuvalBlob(c.imza, 'png')).arrayBuffer()));
    const sayfalar = k.getPages();
    const hedef = a.hangi === 'hepsi' ? sayfalar : a.hangi === 'son' ? [sayfalar[sayfalar.length - 1]] : [sayfalar[c.sayfa - 1]];
    for (const s of hedef) {
      const { width: W, height: H } = s.getSize();
      const w = c.yer.w * W, h = w * c.imza.height / c.imza.width;
      s.drawImage(img, { x: c.yer.x * W, y: H - c.yer.y * H - h, width: w, height: h });
    }
    return [{ ad: yeniAd(dosyalar[0].name, 'imzali', 'pdf'), blob: await pdfBlob(k) }];
  },
});

// ---------- Metni çıkar ----------
arac({
  id: 'pdf-metin', grup: 'pdf', ikon: '📝', ad: 'PDF\'ten yazıyı çıkar', kisa: 'İçindeki metni .txt yap',
  aciklama: 'PDF\'teki yazıları kopyalanabilir düz metin (.txt) dosyasına çıkarır.',
  girdi: ['pdf'], anahtar: 'metin yazi cikar text txt kopyala',
  async tek(d, a, c) {
    const b = await pdfOku(d);
    let yazi = '', bos = true;
    for (let i = 1; i <= b.numPages; i++) {
      await c.ilerle((i - 1) / b.numPages, `Sayfa ${i}/${b.numPages}`);
      const s = await b.getPage(i), icerik = await s.getTextContent();
      let satir = '';
      for (const p of icerik.items) { satir += p.str; if (p.hasEOL) satir += '\n'; }
      if (satir.trim()) bos = false;
      yazi += (b.numPages > 1 ? `\n——— Sayfa ${i} ———\n\n` : '') + satir.trim() + '\n';
    }
    b.destroy();
    const sonuc = [{ ad: yeniAd(d.name, '', 'txt'), blob: new Blob(['﻿' + yazi.trim()], { type: 'text/plain;charset=utf-8' }) }];
    if (bos) sonuc.not = 'Bu PDF\'te yazı katmanı yok (taranmış belge gibi). Fotoğraftaki yazıyı okuyan araç (OCR) yakında geliyor.';
    return sonuc;
  },
});
