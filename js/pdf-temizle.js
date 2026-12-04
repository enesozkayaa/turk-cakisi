// =============================================================
// Türk Çakısı - PDF'ten filigran kaldır
// Sayfanın çizim komutlarını (içerik akışı) okur; filigran olarak işaretlenmiş,
// verilen yazıyı içeren ya da yarı saydam çizilmiş parçaları siler. Gerisi bayt bayt aynı kalır.
// =============================================================

// ---------- İçerik akışı çözümleyici ----------
const PDF_BOSLUK = '\0\t\n\f\r ', PDF_AYRAC = '()<>[]{}/%';
/** İçerik akışını (latin1 dizgi) komutlara ayır: [{op, arg, b, e}] — b: ilk işlenenin başı, e: komutun sonu */
function pdfIslemler(s) {
  const n = s.length, islemler = [];
  let i = 0, yigin = [], ilkB = -1;
  const bosMu = c => PDF_BOSLUK.includes(c), ayracMi = c => PDF_AYRAC.includes(c);
  const atla = () => { for (;;) { while (i < n && bosMu(s[i])) i++; if (s[i] === '%') { while (i < n && s[i] !== '\n' && s[i] !== '\r') i++; } else break; } };
  function deger() { // bir değer oku (dizi ve sözlük iç içe)
    atla();
    const c = s[i];
    if (c === '(') {
      let d = 1, j = i + 1, y = '';
      while (j < n && d) {
        const k = s[j];
        if (k === '\\') {
          const m = s[j + 1];
          const es = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' };
          if (m in es) { y += es[m]; j += 2; }
          else if (/[0-7]/.test(m)) { const o = /^[0-7]{1,3}/.exec(s.slice(j + 1, j + 4))[0]; y += String.fromCharCode(parseInt(o, 8) & 255); j += 1 + o.length; }
          else if (m === '\r') { j += s[j + 2] === '\n' ? 3 : 2; }
          else if (m === '\n') j += 2;
          else { j++; }
          continue;
        }
        if (k === '(') d++; else if (k === ')') { d--; if (!d) break; }
        y += k; j++;
      }
      i = j + 1; return { s: y };
    }
    if (c === '<' && s[i + 1] === '<') {
      i += 2; const o = {};
      for (;;) { atla(); if (s[i] === '>' && s[i + 1] === '>') { i += 2; break; } if (i >= n) break; const k = deger(); const v = deger(); if (k && k.n) o[k.n] = v; }
      return { d: o };
    }
    if (c === '<') { const j = s.indexOf('>', i); let h = s.slice(i + 1, j < 0 ? n : j).replace(/[^0-9a-fA-F]/g, ''); if (h.length % 2) h += '0'; i = j < 0 ? n : j + 1; let y = ''; for (let k = 0; k < h.length; k += 2) y += String.fromCharCode(parseInt(h.substr(k, 2), 16)); return { s: y }; }
    if (c === '[') { i++; const a = []; for (;;) { atla(); if (s[i] === ']' || i >= n) { i++; break; } a.push(deger()); } return a; }
    if (c === '/') { let j = i + 1; while (j < n && !bosMu(s[j]) && !ayracMi(s[j])) j++; const ad = s.slice(i + 1, j).replace(/#([0-9a-fA-F]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16))); i = j; return { n: ad }; }
    let j = i; while (j < n && !bosMu(s[j]) && !ayracMi(s[j])) j++;
    if (j === i) { i++; return null; } // tek başına ayraç (bozuk akış)
    const k = s.slice(i, j); i = j;
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(k)) return +k;
    return { op: k };
  }
  while (i < n) {
    atla(); if (i >= n) break;
    const b = i, v = deger();
    if (v && v.op) {
      if (v.op === 'BI') { // satır içi resim: ID'den sonra ikili veri, EI'ye kadar
        const id = s.indexOf('ID', i); let son = id < 0 ? n : id + 3;
        const r = /[\0\t\n\f\r ]EI(?=[\0\t\n\f\r \/\[<(]|$)/g; r.lastIndex = son; const m = r.exec(s);
        i = m ? m.index + 3 : n;
        islemler.push({ op: 'BI', arg: [], b: ilkB >= 0 ? ilkB : b, e: i });
      } else islemler.push({ op: v.op, arg: yigin, b: ilkB >= 0 ? ilkB : b, e: i });
      yigin = []; ilkB = -1;
    } else { if (ilkB < 0) ilkB = b; yigin.push(v); }
  }
  return islemler;
}

/** ToUnicode CMap → {kod → yazı}, kod uzunluğu */
function toUnicodeOku(y) {
  const m = new Map(); let uz = 1;
  const hexYazi = h => { let r = ''; for (let k = 0; k + 3 < h.length + 1; k += 4) r += String.fromCharCode(parseInt(h.substr(k, 4), 16)); return r; };
  const cs = /begincodespacerange([\s\S]*?)endcodespacerange/g.exec(y);
  if (cs) { const h = /<([0-9a-fA-F]+)>/.exec(cs[1]); if (h) uz = h[1].length / 2; }
  for (const blok of y.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const x of blok[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) m.set(parseInt(x[1], 16), hexYazi(x[2]));
  for (const blok of y.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
    for (const x of blok[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<([0-9a-fA-F]*)>|\[([^\]]*)\])/g)) {
      const a = parseInt(x[1], 16), b = parseInt(x[2], 16);
      if (b - a > 65535) continue;
      if (x[4] != null) { const t = x[4]; const bas = parseInt(t.slice(-4) || '0', 16), on = hexYazi(t.slice(0, -4)); for (let k = a; k <= b; k++) m.set(k, on + String.fromCharCode(bas + k - a)); }
      else { const l = [...x[5].matchAll(/<([0-9a-fA-F]*)>/g)].map(z => hexYazi(z[1])); for (let k = a; k <= b && k - a < l.length; k++) m.set(k, l[k - a]); }
    }
  return { m, uz };
}

/** pdf-lib akışının çözülmüş baytları */
function akisBaytlari(P, a) {
  if (!a) return new Uint8Array(0);
  if (a.getUnencodedContents) return a.getUnencodedContents();
  try { return P.decodePDFRawStream(a).decode(); } catch { return a.getContents ? a.getContents() : new Uint8Array(0); }
}
const latin1 = b => { let y = ''; for (let i = 0; i < b.length; i += 32768) y += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return y; };
const latin1Bayt = y => { const b = new Uint8Array(y.length); for (let i = 0; i < y.length; i++) b[i] = y.charCodeAt(i) & 255; return b; };
const filigranAd = y => /water\s*mark|filigran|wasserzeichen|filigrane|marca de agua|wm\b/i.test(y || '');
const yaziSadele = y => (y || '').toLocaleLowerCase('tr').replace(/[\s .,·\-_*'"]/g, '');

/**
 * Bir içerik akışını temizle. Döner: {yeni (latin1 dizgi), sayac}
 * kip: { yazi: 'aranan', saydam: bool }
 */
function akisTemizle(P, belge, s, kaynak, kip, durum) {
  const { PDFName, PDFDict, PDFRef } = P;
  const isl = pdfIslemler(s), sil = [], sayac = { isaret: 0, yazi: 0, saydam: 0 };
  const al = (d, ad) => { try { return d && d.lookup(PDFName.of(ad)); } catch { return undefined; } };
  const kaynakAl = (tur, ad) => { const d = al(kaynak, tur); return d instanceof PDFDict ? { ham: d.get(PDFName.of(ad)), obje: al(d, ad) } : {}; };
  const fontlar = new Map();
  const fontCoz = ad => {
    if (fontlar.has(ad)) return fontlar.get(ad);
    const f = kaynakAl('Font', ad).obje; let c = { uz: 1, m: null };
    if (f instanceof PDFDict) {
      const tip = String(al(f, 'Subtype') || ''); if (tip === '/Type0') c.uz = 2;
      const tu = al(f, 'ToUnicode');
      if (tu && !(tu instanceof PDFName)) { try { const r = toUnicodeOku(latin1(akisBaytlari(P, tu))); c = { uz: r.uz || c.uz, m: r.m }; } catch { } }
    }
    fontlar.set(ad, c); return c;
  };
  const coz = (bayt, f) => {
    if (!f || (!f.m && f.uz === 1)) return bayt; // basit yazı tipi: latin1 yaklaşık
    let y = ''; for (let i = 0; i + f.uz <= bayt.length; i += f.uz) { let k = 0; for (let j = 0; j < f.uz; j++) k = k * 256 + bayt.charCodeAt(i + j); y += f.m ? (f.m.get(k) ?? '') : ''; } return y;
  };
  const gsAlfa = ad => { const g = kaynakAl('ExtGState', ad).obje; if (!(g instanceof PDFDict)) return null; const ca = al(g, 'ca'), CA = al(g, 'CA'); return { ca: ca ? ca.asNumber() : null, CA: CA ? CA.asNumber() : null }; };
  const ozellikOCG = ad => { const r = kaynakAl('Properties', ad).ham; return r instanceof PDFRef && durum.ocg.has(r.toString()); };
  let gs = { ca: 1, CA: 1, font: null }; const gsY = [], mc = [];
  let bt = null;
  const aranan = yaziSadele(kip.yazi);
  for (const o of isl) {
    switch (o.op) {
      case 'q': gsY.push({ ...gs }); break;
      case 'Q': if (gsY.length) gs = gsY.pop(); break;
      case 'gs': { const a = o.arg[0] && gsAlfa(o.arg[0].n); if (a) { if (a.ca != null) gs.ca = a.ca; if (a.CA != null) gs.CA = a.CA; } if (bt) bt.alfa = Math.min(bt.alfa, gs.ca); break; }
      case 'BMC': mc.push({ b: o.b, sil: false }); break;
      case 'BDC': {
        const [etiket, oz] = o.arg; let s_ = false;
        if (etiket && etiket.n === 'Artifact' && oz && oz.d && oz.d.Subtype && oz.d.Subtype.n === 'Watermark') s_ = true;
        if (etiket && etiket.n === 'OC' && oz && oz.n && ozellikOCG(oz.n)) s_ = true;
        mc.push({ b: o.b, sil: s_ }); break;
      }
      case 'EMC': { const m = mc.pop(); if (m && m.sil) { sil.push([m.b, o.e]); sayac.isaret++; } break; }
      case 'BT': bt = { b: o.b, y: '', alfa: gs.ca }; break;
      case 'Tf': if (o.arg[0] && o.arg[0].n) gs.font = fontCoz(o.arg[0].n); break;
      case 'Tj': case "'": if (bt && o.arg[0] && o.arg[0].s != null) bt.y += coz(o.arg[0].s, gs.font); break;
      case '"': if (bt && o.arg[2] && o.arg[2].s != null) bt.y += coz(o.arg[2].s, gs.font); break;
      case 'TJ': if (bt && Array.isArray(o.arg[0])) for (const p of o.arg[0]) if (p && p.s != null) bt.y += coz(p.s, gs.font); break;
      case 'ET':
        if (bt) {
          const y = yaziSadele(bt.y);
          if (aranan && y && y.includes(aranan)) { sil.push([bt.b, o.e]); sayac.yazi++; }
          else if (kip.saydam && y && bt.alfa < 0.95) { sil.push([bt.b, o.e]); sayac.saydam++; }
          bt = null;
        }
        break;
      case 'Do': {
        const ad = o.arg[0] && o.arg[0].n; if (!ad) break;
        if (kip.saydam && gs.ca < 0.95) { sil.push([o.b, o.e]); sayac.saydam++; break; }
        const x = kaynakAl('XObject', ad);
        if (x.obje && x.ham instanceof PDFRef && String(al(x.obje.dict, 'Subtype')) === '/Form') formTemizle(P, belge, x.ham, x.obje, kaynak, kip, durum);
        break;
      }
    }
  }
  if (!sil.length) return { yeni: null, sayac };
  sil.sort((a, b) => a[0] - b[0]);
  let y = '', son = 0;
  for (const [b, e] of sil) { if (e <= son) continue; y += s.slice(son, Math.max(son, b)) + ' '; son = Math.max(son, e); }
  y += s.slice(son);
  return { yeni: y, sayac };
}
/** Form XObject (sayfalar arasında paylaşılabilir) — bir kez temizle */
function formTemizle(P, belge, ref, akis, ustKaynak, kip, durum) {
  const k = ref.toString();
  if (durum.formlar.has(k) || durum.formlar.size > 2000) return;
  durum.formlar.add(k);
  const { PDFName, PDFDict } = P;
  let kaynak = akis.dict.lookup(PDFName.of('Resources')); if (!(kaynak instanceof PDFDict)) kaynak = ustKaynak;
  const r = akisTemizle(P, belge, latin1(akisBaytlari(P, akis)), kaynak, kip, durum);
  for (const a in r.sayac) durum.sayac[a] += r.sayac[a];
  if (r.yeni == null) return;
  const yeni = belge.context.flateStream(latin1Bayt(r.yeni));
  for (const [ad, v] of akis.dict.entries()) { const n = ad.asString(); if (!['/Length', '/Filter', '/DecodeParms'].includes(n)) yeni.dict.set(ad, v); }
  belge.context.assign(ref, yeni);
}

arac({
  id: 'pdf-filigran-sil', grup: 'pdf', ikon: '🧽', ad: 'PDF\'ten filigran kaldır', kisa: '"TASLAK", "ÖRNEK" gibi yazıları sil',
  aciklama: 'PDF\'teki filigranı (arka plandaki "TASLAK", "GİZLİDİR", "ÖRNEK" gibi yazı ya da logo) siler; belgenin geri kalanı aynen kalır. Kendi belgelerin içindir. Not: Taranmış (fotoğraf) PDF\'lerde filigran resmin parçasıdır; onlar için sayfayı resme çevirip "Silme fırçası"nı kullan.',
  girdi: ['pdf'], anahtar: 'filigran kaldir sil watermark remove taslak ornek gizlidir damga logo temizle', dugme: 'Filigranı kaldır',
  secenekler: [
    { id: 'yontem', ad: 'Nasıl bulunsun?', tur: 'secim', v: 'yazi', secenek: [['oto', 'Filigran olarak işaretlenmiş olanlar'], ['yazi', 'Filigranın yazısına göre'], ['saydam', 'Yarı saydam her şey']],
      not: 'İşaretli filigranlar (Acrobat, Word) her seçenekte silinir. Yazı ile bulunamazsa "Yarı saydam her şey"i dene.' },
    { id: 'yazi', ad: 'Filigranda ne yazıyor?', tur: 'yazi', v: '', yer: 'ör. TASLAK', kaydetme: true, goster: a => a.yontem === 'yazi' },
  ],
  async tek(d, a, c) {
    if (a.yontem === 'yazi' && !yaziSadele(a.yazi)) throw new Error('Filigranda ne yazdığını yaz (ör. TASLAK) ya da başka bir yöntem seç.');
    const P = await pdfLib(), { PDFName, PDFArray, PDFDict } = P;
    const belge = await pdfDuzenle(d);
    if (belge.isEncrypted) throw new Error(`"${d.name}" şifreli. Önce "PDF şifresi" aracıyla şifresini kaldır.`);
    const kip = { yazi: a.yontem === 'yazi' ? a.yazi : '', saydam: a.yontem === 'saydam' };
    const durum = { ocg: new Set(), formlar: new Set(), sayac: { isaret: 0, yazi: 0, saydam: 0, not: 0 } };
    // adında "watermark/filigran" geçen isteğe bağlı katmanlar
    try {
      const ocp = belge.catalog.lookup(PDFName.of('OCProperties'));
      const l = ocp && ocp.lookup(PDFName.of('OCGs'));
      if (l instanceof PDFArray) for (let i = 0; i < l.size(); i++) {
        const r = l.get(i), g = l.lookup(i); const ad = g && g.lookup(PDFName.of('Name'));
        if (ad && filigranAd(ad.decodeText ? ad.decodeText() : String(ad))) durum.ocg.add(r.toString());
      }
    } catch { }
    const sayfalar = belge.getPages();
    for (let i = 0; i < sayfalar.length; i++) {
      if (i % 5 === 0) await c.ilerle(0.05 + 0.85 * i / sayfalar.length, `Sayfa ${i + 1}/${sayfalar.length}`);
      const s = sayfalar[i], dugum = s.node;
      // filigran notları (annotation)
      const notlar = dugum.lookup(PDFName.of('Annots'));
      if (notlar instanceof PDFArray) {
        for (let k = notlar.size() - 1; k >= 0; k--) {
          const n = notlar.lookup(k);
          if (n instanceof PDFDict && String(n.lookup(PDFName.of('Subtype'))) === '/Watermark') { notlar.remove(k); durum.sayac.not++; }
        }
      }
      // içerik akışları (birden çoksa birleştir)
      const ic = dugum.lookup(PDFName.of('Contents'));
      const akislar = ic instanceof PDFArray ? Array.from({ length: ic.size() }, (_, k) => ic.lookup(k)) : ic ? [ic] : [];
      if (!akislar.length) continue;
      const metin = akislar.map(x => latin1(akisBaytlari(P, x))).join('\n');
      let kaynak = dugum.Resources ? dugum.Resources() : null;
      if (!(kaynak instanceof PDFDict)) { try { kaynak = dugum.normalizedEntries().Resources; } catch { } }
      const r = akisTemizle(P, belge, metin, kaynak, kip, durum);
      for (const x in r.sayac) durum.sayac[x] += r.sayac[x];
      if (r.yeni != null) dugum.set(PDFName.of('Contents'), belge.context.register(belge.context.flateStream(latin1Bayt(r.yeni))));
    }
    const S = durum.sayac, top = S.isaret + S.yazi + S.saydam + S.not;
    if (!top) {
      throw new Error(a.yontem === 'yazi'
        ? `"${d.name}" içinde "${a.yazi}" yazılı bir filigran bulunamadı. Yazıyı tam olarak sayfadaki gibi yaz ya da "Yarı saydam her şey" yöntemini dene. Belge taranmışsa (fotoğrafsa) filigran resmin parçasıdır.`
        : `"${d.name}" içinde ${a.yontem === 'saydam' ? 'yarı saydam bir şey' : 'işaretli bir filigran'} bulunamadı. ${a.yontem === 'oto' ? '"Filigranın yazısına göre" ya da "Yarı saydam her şey" yöntemini dene.' : 'Belge taranmışsa (fotoğrafsa) filigran resmin parçasıdır.'}`);
    }
    await c.ilerle(0.95, 'Kaydediliyor…');
    const p = [];
    if (S.isaret + S.not) p.push(`${S.isaret + S.not} işaretli filigran`);
    if (S.yazi) p.push(`${S.yazi} yazı`);
    if (S.saydam) p.push(`${S.saydam} yarı saydam parça`);
    const r = [{ ad: yeniAd(d.name, 'filigransiz', 'pdf'), blob: await pdfBlob(belge), bilgi: p.join(' + ') + ' silindi' }];
    if (a.yontem === 'saydam') r.not = 'Yarı saydam her şey silindi; sayfada başka soluk yazı/resim varsa onlar da gitmiş olabilir. Sonucu bir göz gezdir.';
    return r;
  },
});
