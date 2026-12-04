// =============================================================
// Türk Çakısı - Word / Excel / PDF dönüştürme ve PDF şifre
// =============================================================

async function html2canvasYukle() { await scriptYukle('lib/html2canvas.min.js'); return window.html2canvas; }
async function docxYukle() { await jszip(); await scriptYukle('lib/docx-preview.min.js'); return window.docx; }
async function xlsxYukle() { await scriptYukle('lib/xlsx.full.min.js'); return window.XLSX; }
/** Şifreleme bilen pdf-lib (ayrı kopya; asıl pdf-lib'i bozmaz) */
let _pdfLibSifre = null;
async function pdfLibSifre() {
  if (_pdfLibSifre) return _pdfLibSifre;
  const asil = await pdfLib();
  delete _yuklenen['lib/pdf-lib-sifre.min.js'];
  await scriptYukle('lib/pdf-lib-sifre.min.js');
  _pdfLibSifre = window.PDFLib;
  window.PDFLib = asil;
  return _pdfLibSifre;
}

/** Görünmez çalışma alanı (html2canvas'ın çizebilmesi için sayfada ama ekran dışında) */
function calismaAlani(genislik) {
  const d = document.createElement('div');
  d.className = 'calisma-alani';
  d.style.cssText = `position:fixed;left:-20000px;top:0;width:${genislik}px;background:#fff;color:#000;z-index:-1;`;
  document.body.append(d);
  return d;
}

/**
 * Bir HTML öğesini sayfa sayfa resme çevirir. Sayfa sonlarını paragraf/satır aralarından seçer.
 * sayfaW/sayfaH: sayfa ölçüsü (CSS px), kenar: {u, a, s, g} boşluklar (px), olcek: netlik
 */
async function htmlSayfala(kok, { sayfaW, sayfaH, kenar = { u: 40, a: 40, s: 40, g: 40 }, olcek = 2, ilerle }) {
  const h2c = await html2canvasYukle();
  const W = Math.max(kok.scrollWidth, 1), H = Math.max(kok.scrollHeight, 1);
  const icW = sayfaW - kenar.s - kenar.g, icH = sayfaH - kenar.u - kenar.a;
  const oran = Math.min(1, icW / W); // geniş tabloları sayfaya sığdır
  // büyük öğelerde tarayıcı sınırını aşma
  const o = Math.min(olcek, Math.sqrt(100e6 / (W * H)), 16000 / H);
  const resim = await h2c(kok, { scale: o, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: W, width: W, height: H });
  // sayfa sonu adayları: blokların alt kenarları
  const ust = kok.getBoundingClientRect().top;
  const adaylar = new Set([H]);
  kok.querySelectorAll('p, tr, li, h1, h2, h3, h4, h5, h6, img, table, br, div, section > *').forEach(e => {
    const r = e.getBoundingClientRect();
    if (r.height > 0 && r.height < icH / oran) adaylar.add(Math.round(r.bottom - ust));
  });
  const liste = [...adaylar].filter(y => y > 0 && y <= H).sort((a, b) => a - b);
  const sayfaIc = icH / oran;
  const sayfalar = [];
  let bas = 0;
  while (bas < H - 1) {
    let son = bas + sayfaIc;
    if (son >= H) son = H;
    else {
      const uygun = liste.filter(y => y > bas + sayfaIc * 0.4 && y <= son);
      if (uygun.length) son = uygun[uygun.length - 1];
    }
    const t = tuval(sayfaW * olcek, sayfaH * olcek), g = t.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, t.width, t.height);
    g.drawImage(resim, 0, bas * o, W * o, (son - bas) * o, kenar.s * olcek, kenar.u * olcek, W * oran * olcek, (son - bas) * oran * olcek);
    sayfalar.push(t);
    if (ilerle) await ilerle(son / H);
    bas = son;
  }
  return sayfalar;
}

/** Sayfa resimlerini PDF yapar (1 CSS px = 0.75 pt) */
async function sayfalardanPdf(sayfalar, pxGen) {
  const { PDFDocument } = await pdfLib();
  const p = await PDFDocument.create();
  for (const t of sayfalar) {
    const j = await p.embedJpg(new Uint8Array(await (await tuvalBlob(t, 'jpg', 0.9)).arrayBuffer()));
    const w = pxGen * 0.75, h = w * t.height / t.width;
    p.addPage([w, h]).drawImage(j, { x: 0, y: 0, width: w, height: h });
  }
  return p;
}

/** Hazır HTML'i yazdırma penceresinde açar (kullanıcı "PDF olarak kaydet" seçer; yazılar seçilebilir kalır) */
async function yazdir(htmlKur) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.append(f);
  const d = f.contentDocument;
  d.open(); d.write('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>'); d.close();
  await htmlKur(d);
  await bekle(400);
  f.contentWindow.focus();
  f.contentWindow.print();
  setTimeout(() => f.remove(), 60000);
}

// ---------- Word → PDF ----------
const DOCX_AYAR = { inWrapper: false, ignoreWidth: false, ignoreHeight: false, breakPages: true, renderHeaders: true, renderFooters: true, renderFootnotes: true, renderEndnotes: true, useBase64URL: true, experimental: true };
function docxKontrol(d) {
  const u = uzanti(d.name);
  if (u !== 'docx') throw new Error(`"${d.name}": sadece .docx desteklenir. Eski .doc / .odt / .rtf dosyasını Word'de açıp "Farklı Kaydet → Word Belgesi (.docx)" yap.`);
}
arac({
  id: 'word-pdf', grup: 'donustur', ikon: '📘', ad: 'Word\'den PDF\'e', kisa: 'DOCX → PDF',
  aciklama: 'Word belgesini (.docx) PDF\'e çevirir. Basit belgeler iyi çıkar; çok karmaşık sayfa düzenleri birebir tutmayabilir.',
  girdi: ['word'], anahtar: 'word docx pdf cevir donustur belge', dugme: 'PDF\'e çevir',
  secenekler: [
    { id: 'yontem', ad: 'Nasıl?', tur: 'secim', v: 'pdf', secenek: [['pdf', 'PDF dosyası indir'], ['yazdir', 'Yazdır ile kaydet']], not: '"Yazdır ile kaydet"te açılan pencerede yazıcı olarak "PDF olarak kaydet"i seç; yazılar seçilebilir/aranabilir kalır (bilgisayarda en iyi sonuç).' },
  ],
  async tek(d, a, c) {
    docxKontrol(d);
    const docx = await docxYukle();
    if (a.yontem === 'yazdir') {
      await yazdir(async doc => {
        await docx.renderAsync(d, doc.body, doc.head, DOCX_AYAR);
        const s = doc.createElement('style');
        s.textContent = '@page{margin:0} body{margin:0;background:#fff} section.docx{box-shadow:none!important;margin:0!important;page-break-after:always;break-after:page}';
        doc.head.append(s);
      });
      const r = [];
      r.not = 'Yazdır penceresi açıldı. Yazıcı olarak "PDF olarak kaydet"i seç. (Pencere açılmadıysa "PDF dosyası indir"i kullan.)';
      return r;
    }
    await c.ilerle(0.05, 'Belge okunuyor…');
    const alan = calismaAlani(1200);
    const stil = document.createElement('div');
    alan.append(stil);
    const govde = document.createElement('div');
    alan.append(govde);
    try {
      await docx.renderAsync(d, govde, stil, DOCX_AYAR);
      await bekle(200);
      const bolumler = [...govde.querySelectorAll('section.docx')];
      if (!bolumler.length) throw new Error('Belgede içerik bulunamadı.');
      const sayfalar = [];
      let pxGen = 794;
      for (let i = 0; i < bolumler.length; i++) {
        const b = bolumler[i], cs = getComputedStyle(b);
        const kenar = { u: parseFloat(cs.paddingTop) || 0, a: parseFloat(cs.paddingBottom) || 0, s: parseFloat(cs.paddingLeft) || 0, g: parseFloat(cs.paddingRight) || 0 };
        const sayfaW = b.offsetWidth;
        // docx-preview yüksekliği "841.9pt" gibi yazar: px'e çevir
        const mh = b.style.minHeight, mhSayi = parseFloat(mh);
        let sayfaH = mhSayi ? (/pt$/.test(mh) ? mhSayi * 4 / 3 : /mm$/.test(mh) ? mhSayi * 96 / 25.4 : /cm$/.test(mh) ? mhSayi * 96 / 2.54 : /in$/.test(mh) ? mhSayi * 96 : mhSayi) : sayfaW * 1.4142;
        if (cs.boxSizing !== 'border-box' && b.style.minHeight) sayfaH += kenar.u + kenar.a;
        pxGen = sayfaW;
        b.style.padding = '0'; b.style.minHeight = '0'; b.style.width = (sayfaW - kenar.s - kenar.g) + 'px'; b.style.boxShadow = 'none'; b.style.margin = '0';
        const s = await htmlSayfala(b, { sayfaW, sayfaH, kenar, ilerle: o => c.ilerle(0.1 + 0.8 * (i + o) / bolumler.length, `Sayfalar hazırlanıyor…`) });
        sayfalar.push(...s);
      }
      await c.ilerle(0.92, 'PDF yazılıyor…');
      const p = await sayfalardanPdf(sayfalar, pxGen);
      const r = [{ ad: yeniAd(d.name, '', 'pdf'), blob: await pdfBlob(p), bilgi: p.getPageCount() + ' sayfa' }];
      r.not = 'PDF\'teki yazılar resim olarak kaydedildi (seçilemez). Seçilebilir yazı istersen "Yazdır ile kaydet"i dene.';
      return r;
    } finally { alan.remove(); }
  },
});

// ---------- Excel → PDF ----------
const EXCEL_CSS = `
  .tc-excel { font-family: Calibri, "Segoe UI", Arial, sans-serif; font-size: 13px; color: #000; padding: 0; }
  .tc-excel h2 { font-size: 16px; margin: 0 0 8px; }
  .tc-excel table { border-collapse: collapse; }
  .tc-excel td, .tc-excel th { padding: 3px 6px; vertical-align: top; white-space: nowrap; }
  .tc-excel.cizgili td { border: 1px solid #b7b7b7; }
  .tc-excel .ayrac { height: 24px; }`;
arac({
  id: 'excel-pdf', grup: 'donustur', ikon: '📗', ad: 'Excel\'den PDF\'e', kisa: 'XLSX → PDF',
  aciklama: 'Excel tablosunu (.xlsx, .xls, .ods, .csv) PDF\'e çevirir. Geniş tablolar sayfaya sığdırılır.',
  girdi: ['excel'], anahtar: 'excel xlsx xls csv tablo pdf cevir donustur', dugme: 'PDF\'e çevir',
  secenekler: [
    { id: 'hangi', ad: 'Sayfalar (sekmeler)', tur: 'secim', v: 'hepsi', secenek: [['hepsi', 'Hepsi'], ['ilk', 'Sadece ilki']] },
    { id: 'yon', ad: 'Kâğıt yönü', tur: 'secim', v: 'oto', secenek: [['oto', 'Otomatik'], ['dikey', 'Dikey'], ['yatay', 'Yatay']] },
    { id: 'cizgi', ad: 'Hücre çizgileri', tur: 'onay', v: true },
    { id: 'baslik', ad: 'Sekme adını üste yaz', tur: 'onay', v: true },
  ],
  async tek(d, a, c) {
    const X = await xlsxYukle();
    await c.ilerle(0.05, 'Tablo okunuyor…');
    let kitap;
    try { kitap = X.read(new Uint8Array(await d.arrayBuffer()), { type: 'array', cellDates: true, codepage: 1254 }); }
    catch (e) { throw new Error(`"${d.name}" okunamadı. Dosya bozuk ya da şifreli olabilir.`); }
    const adlar = a.hangi === 'ilk' ? kitap.SheetNames.slice(0, 1) : kitap.SheetNames;
    const sayfalar = [];
    let pxGen = 794;
    const stil = document.createElement('style'); stil.textContent = EXCEL_CSS; document.head.append(stil);
    try {
      for (let i = 0; i < adlar.length; i++) {
        const ws = kitap.Sheets[adlar[i]];
        if (!ws || !ws['!ref']) continue;
        const alan = calismaAlani(4000);
        alan.style.width = 'auto';
        const kap = document.createElement('div');
        kap.className = 'tc-excel' + (a.cizgi ? ' cizgili' : '');
        kap.style.display = 'inline-block';
        if (a.baslik && adlar.length > 1) { const h = document.createElement('h2'); h.textContent = adlar[i]; kap.append(h); }
        const tablo = document.createElement('div');
        tablo.innerHTML = X.utils.sheet_to_html(ws, { header: '', footer: '' });
        // boş satırları sona doğru kırp
        tablo.querySelectorAll('tr').forEach(tr => { if (!tr.textContent.trim()) tr.classList.add('bos'); });
        let son = [...tablo.querySelectorAll('tr')].reverse();
        for (const tr of son) { if (tr.classList.contains('bos')) tr.remove(); else break; }
        kap.append(tablo);
        alan.append(kap);
        await bekle(30);
        const w = kap.scrollWidth;
        const yatay = a.yon === 'yatay' || (a.yon === 'oto' && w > 794 - 76);
        const sayfaW = yatay ? 1123 : 794, sayfaH = yatay ? 794 : 1123;
        pxGen = sayfaW;
        try {
          sayfalar.push(...await htmlSayfala(kap, { sayfaW, sayfaH, kenar: { u: 38, a: 38, s: 38, g: 38 }, ilerle: o => c.ilerle(0.1 + 0.8 * (i + o) / adlar.length, `"${adlar[i]}" hazırlanıyor…`) }));
        } finally { alan.remove(); }
      }
    } finally { stil.remove(); }
    if (!sayfalar.length) throw new Error('Tabloda veri bulunamadı.');
    await c.ilerle(0.93, 'PDF yazılıyor…');
    // yönleri karışık olabilir: her sayfayı kendi ölçüsünde ekle
    const { PDFDocument } = await pdfLib();
    const p = await PDFDocument.create();
    for (const t of sayfalar) {
      const j = await p.embedJpg(new Uint8Array(await (await tuvalBlob(t, 'jpg', 0.9)).arrayBuffer()));
      const w = t.width / 2 * 0.75, h = t.height / 2 * 0.75;
      p.addPage([w, h]).drawImage(j, { x: 0, y: 0, width: w, height: h });
    }
    return [{ ad: yeniAd(d.name, '', 'pdf'), blob: await pdfBlob(p), bilgi: p.getPageCount() + ' sayfa' }];
  },
});

// ---------- PDF → Word ----------
const xmlKac = s => String(s).replace(/[&<>"]/g, h => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[h]).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

/** pdf.js metin parçalarından paragraflar çıkarır */
function paragraflar(items) {
  const parca = items.filter(p => p.str && p.str.trim() !== '' || p.hasEOL).map(p => ({ s: p.str, x: p.transform[4], y: p.transform[5], b: Math.hypot(p.transform[2], p.transform[3]) || 10, w: p.width, f: p.fontName || '' }));
  const yaziliar = parca.filter(p => p.s.trim());
  if (!yaziliar.length) return [];
  // satırlara ayır (y'ye göre)
  yaziliar.sort((a, b) => b.y - a.y || a.x - b.x);
  const satirlar = [];
  for (const p of yaziliar) {
    const s = satirlar[satirlar.length - 1];
    if (s && Math.abs(s.y - p.y) < Math.max(s.b, p.b) * 0.5) s.p.push(p);
    else satirlar.push({ y: p.y, b: p.b, p: [p] });
  }
  satirlar.forEach(s => {
    s.p.sort((a, b) => a.x - b.x);
    let yazi = '', sonX = null;
    for (const p of s.p) {
      if (sonX !== null && p.x - sonX > p.b * 0.15 && !yazi.endsWith(' ') && !p.s.startsWith(' ')) yazi += ' ';
      yazi += p.s; sonX = p.x + p.w;
    }
    s.yazi = yazi.replace(/\s+/g, ' ').trim();
    s.x = s.p[0].x;
    s.b = Math.max(...s.p.map(p => p.b));
    s.kalin = s.p.filter(p => /bold|black|heavy|semibold/i.test(p.f)).length > s.p.length / 2;
  });
  // ortalama satır aralığı
  const araliklar = [];
  for (let i = 1; i < satirlar.length; i++) araliklar.push(satirlar[i - 1].y - satirlar[i].y);
  araliklar.sort((a, b) => a - b);
  const tipik = araliklar[Math.floor(araliklar.length / 2)] || 14;
  const boylar = satirlar.map(s => s.b).sort((a, b) => a - b), normal = boylar[Math.floor(boylar.length / 2)] || 11;
  const sonuc = [];
  let pg = null;
  satirlar.forEach((s, i) => {
    const onceki = satirlar[i - 1];
    const yeni = !pg || !onceki || (onceki.y - s.y) > tipik * 1.45 || Math.abs(s.b - onceki.b) > 1.5 || s.kalin !== onceki.kalin;
    if (yeni) { pg = { yazi: s.yazi, b: s.b, kalin: s.kalin, baslik: s.b > normal * 1.25 }; sonuc.push(pg); }
    else pg.yazi = pg.yazi.endsWith('-') ? pg.yazi.slice(0, -1) + s.yazi : pg.yazi + ' ' + s.yazi;
  });
  return sonuc;
}

async function docxYap({ govde, resimler = [] }) {
  const Z = await jszip(), z = new Z();
  z.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  z.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  z.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${resimler.map((r, i) => `<Relationship Id="rIdR${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/r${i + 1}.jpeg"/>`).join('')}</Relationships>`);
  resimler.forEach((r, i) => z.file(`word/media/r${i + 1}.jpeg`, r));
  z.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${govde}</w:body></w:document>`);
  return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
const SAYFA_AYAR = kenar => `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${kenar}" w:right="${kenar}" w:bottom="${kenar}" w:left="${kenar}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
const SAYFA_SONU = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

arac({
  id: 'pdf-word', grup: 'donustur', ikon: '📝', ad: 'PDF\'ten Word\'e', kisa: 'PDF → DOCX',
  aciklama: 'PDF\'i Word belgesine (.docx) çevirir. "Düzenlenebilir" seçeneği yazıları paragraf olarak alır; "Görünüm aynı" her sayfayı resim olarak koyar.',
  girdi: ['pdf'], anahtar: 'pdf word docx cevir donustur duzenle', dugme: 'Word\'e çevir',
  secenekler: [
    { id: 'yontem', ad: 'Nasıl?', tur: 'secim', v: 'metin', secenek: [['metin', 'Düzenlenebilir yazı'], ['resim', 'Görünüm aynı (resim)']], not: 'Düzenlenebilir yazıda tablo ve resimler aktarılmaz, yalnızca yazılar gelir.' },
  ],
  async tek(d, a, c) {
    const b = await pdfOku(d);
    try {
      if (a.yontem === 'metin') {
        let govde = '', bos = true;
        for (let i = 1; i <= b.numPages; i++) {
          await c.ilerle((i - 1) / b.numPages, `Sayfa ${i}/${b.numPages}`);
          const s = await b.getPage(i);
          const pl = paragraflar((await s.getTextContent()).items);
          if (pl.length) bos = false;
          govde += pl.map(p => {
            const pt = Math.round(Math.min(48, Math.max(8, p.b)) * 2); // yarım punto
            return `<w:p><w:pPr><w:spacing w:after="${p.baslik ? 160 : 120}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>${p.kalin || p.baslik ? '<w:b/>' : ''}<w:sz w:val="${pt}"/><w:szCs w:val="${pt}"/></w:rPr><w:t xml:space="preserve">${xmlKac(p.yazi)}</w:t></w:r></w:p>`;
          }).join('');
          if (i < b.numPages) govde += SAYFA_SONU;
        }
        if (!bos) {
          const r = [{ ad: yeniAd(d.name, '', 'docx'), blob: await docxYap({ govde: govde + SAYFA_AYAR(1134) }), bilgi: b.numPages + ' sayfa' }];
          return r;
        }
        // yazı yok (taranmış): resim yöntemine geç
      }
      const resimler = [];
      let govde = '';
      for (let i = 1; i <= b.numPages; i++) {
        await c.ilerle((i - 1) / b.numPages, `Sayfa ${i}/${b.numPages}`);
        const t = await sayfaCiz(b, i, 150 / 72);
        resimler.push(new Uint8Array(await (await tuvalBlob(t, 'jpg', 0.85)).arrayBuffer()));
        // A4 içine (1 cm kenar) sığdır: EMU
        const enW = 19 * 360000, enH = 27.7 * 360000;
        const o = Math.min(enW / t.width, enH / t.height);
        const w = Math.round(t.width * o), h = Math.round(t.height * o);
        govde += `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${w}" cy="${h}"/><wp:docPr id="${i}" name="Sayfa ${i}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${i}" name="sayfa${i}.jpeg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdR${i}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
        if (i < b.numPages) govde += SAYFA_SONU;
      }
      const r = [{ ad: yeniAd(d.name, '', 'docx'), blob: await docxYap({ govde: govde + SAYFA_AYAR(567), resimler }), bilgi: b.numPages + ' sayfa (resim)' }];
      if (a.yontem === 'metin') r.not = 'Bu PDF\'te yazı katmanı yok (taranmış belge gibi), sayfalar resim olarak kondu. Yazıyı okuyan araç (OCR) yakında geliyor.';
      return r;
    } finally { b.destroy(); }
  },
});

// ---------- PDF şifre ----------
arac({
  id: 'pdf-sifre', grup: 'pdf', ikon: '🔐', ad: 'PDF şifrele / şifre kaldır', kisa: 'Parola koy ya da aç',
  aciklama: 'PDF\'e açılış parolası koyar ya da parolasını bildiğin PDF\'ten parolayı kaldırır.',
  girdi: ['pdf'], anahtar: 'sifre parola kilit sifrele sifre kaldir ac koruma password',
  secenekler: [
    { id: 'islem', ad: 'Ne yapılsın?', tur: 'secim', v: 'koy', secenek: [['koy', '🔒 Şifre koy'], ['kaldir', '🔓 Şifreyi kaldır']] },
    { id: 'sifre', ad: 'Parola', tur: 'sifre', v: '', kaydetme: true },
    { id: 'tekrar', ad: 'Parola (tekrar)', tur: 'sifre', v: '', kaydetme: true, goster: a => a.islem === 'koy' },
    { id: 'yazdirma', ad: 'Yazdırmaya izin ver', tur: 'onay', v: true, goster: a => a.islem === 'koy' },
    { id: 'kopya', ad: 'Yazı kopyalamaya izin ver', tur: 'onay', v: true, goster: a => a.islem === 'koy' },
  ],
  async tek(d, a) {
    const L = await pdfLibSifre();
    const bayt = await baytlar(d);
    if (!a.sifre) throw new Error('Parolayı yaz.');
    if (a.islem === 'koy') {
      if (a.sifre !== a.tekrar) throw new Error('İki parola aynı değil.');
      let p;
      try { p = await L.PDFDocument.load(bayt); }
      catch (e) { throw new Error(`"${d.name}" açılamadı. Zaten şifreli olabilir; önce şifresini kaldır.`); }
      // sahip parolası rastgele: izinleri sadece sen değiştirebil diye değil, kimse değiştiremesin diye
      const sahip = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
      p.encrypt({ userPassword: a.sifre, ownerPassword: sahip, permissions: { printing: a.yazdirma ? 'highResolution' : false, copying: !!a.kopya, modifying: false, annotating: false, fillingForms: true, contentAccessibility: true, documentAssembly: false } });
      const r = [{ ad: yeniAd(d.name, 'sifreli', 'pdf'), blob: new Blob([await p.save()], { type: 'application/pdf' }), bilgi: 'AES-256' }];
      r.not = 'Parolayı unutma! Unutursan bu dosya açılamaz; Türk Çakısı da açamaz.';
      return r;
    }
    const kontrol = await L.PDFDocument.load(bayt, { ignoreEncryption: true }).catch(() => null);
    if (kontrol && !kontrol.isEncrypted) throw new Error('Bu PDF zaten şifresiz.');
    let p;
    try { p = await L.PDFDocument.load(bayt, { password: a.sifre }); }
    catch (e) { throw new Error('Parola yanlış.'); }
    return [{ ad: yeniAd(d.name, 'sifresiz', 'pdf'), blob: new Blob([await p.save()], { type: 'application/pdf' }) }];
  },
});
