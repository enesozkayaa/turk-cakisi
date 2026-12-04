// =============================================================
// Türk Çakısı - belge tarayıcı: belge tara, taranmış görünüm, OCR
// =============================================================

// ---------- Görüntü işleme yardımcıları ----------
const parlaklik = (d, i) => d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;

/** Fotoğraftaki kâğıdın 4 köşesini tahmin eder (0-1 arası). Bulamazsa kenarlara yakın bir çerçeve döner. */
function koseBul(r) {
  const o = Math.min(1, 320 / Math.max(r.width, r.height));
  const w = Math.max(8, Math.round(r.width * o)), h = Math.max(8, Math.round(r.height * o));
  const t = resimTuvale(r, w, h), d = t.getContext('2d').getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h), hist = new Array(256).fill(0);
  for (let i = 0; i < w * h; i++) { g[i] = parlaklik(d, i * 4); }
  // 3×3 yumuşatma (yazılar kâğıdı bölmesin)
  const y = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let s = 0, n = 0;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const x = i + a, z = j + b; if (x >= 0 && z >= 0 && x < w && z < h) { s += g[z * w + x]; n++; } }
    y[j * w + i] = s / n; hist[y[j * w + i]]++;
  }
  // Otsu eşiği
  const N = w * h; let top = 0; for (let i = 0; i < 256; i++) top += i * hist[i];
  let sB = 0, wB = 0, enIyi = 0, esik = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i]; if (!wB) continue; const wF = N - wB; if (!wF) break;
    sB += i * hist[i]; const mB = sB / wB, mF = (top - sB) / wF, v = wB * wF * (mB - mF) ** 2;
    if (v > enIyi) { enIyi = v; esik = i; }
  }
  // en büyük parlak bölge
  const etiket = new Int32Array(N).fill(-1), yigin = new Int32Array(N);
  let enB = -1, enAlan = 0, no = 0;
  for (let s = 0; s < N; s++) {
    if (y[s] <= esik || etiket[s] !== -1) continue;
    let alan = 0, u = 0; yigin[u++] = s; etiket[s] = no;
    while (u) {
      const p = yigin[--u]; alan++;
      const px = p % w, py = (p - px) / w;
      if (px > 0 && y[p - 1] > esik && etiket[p - 1] === -1) { etiket[p - 1] = no; yigin[u++] = p - 1; }
      if (px < w - 1 && y[p + 1] > esik && etiket[p + 1] === -1) { etiket[p + 1] = no; yigin[u++] = p + 1; }
      if (py > 0 && y[p - w] > esik && etiket[p - w] === -1) { etiket[p - w] = no; yigin[u++] = p - w; }
      if (py < h - 1 && y[p + w] > esik && etiket[p + w] === -1) { etiket[p + w] = no; yigin[u++] = p + w; }
    }
    if (alan > enAlan) { enAlan = alan; enB = no; }
    no++;
  }
  const varsayilan = [[0.04, 0.04], [0.96, 0.04], [0.96, 0.96], [0.04, 0.96]];
  if (enB < 0 || enAlan < N * 0.12 || enAlan > N * 0.97) return varsayilan;
  // uç noktalar: sol-üst (x+y en küçük), sağ-üst (x-y en büyük), sağ-alt (x+y en büyük), sol-alt (x-y en küçük)
  let k = [null, null, null, null], v = [Infinity, -Infinity, -Infinity, Infinity];
  for (let p = 0; p < N; p++) {
    if (etiket[p] !== enB) continue;
    const px = p % w, py = (p - px) / w, t1 = px + py, t2 = px - py;
    if (t1 < v[0]) { v[0] = t1; k[0] = [px, py]; }
    if (t2 > v[1]) { v[1] = t2; k[1] = [px, py]; }
    if (t1 > v[2]) { v[2] = t1; k[2] = [px, py]; }
    if (t2 < v[3]) { v[3] = t2; k[3] = [px, py]; }
  }
  const sonuc = k.map(([px, py]) => [px / (w - 1), py / (h - 1)]);
  // dörtgen çok küçük ya da bozuksa vazgeç
  const alan = Math.abs(sonuc.reduce((s, p, i) => { const q = sonuc[(i + 1) % 4]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  return alan < 0.1 ? varsayilan : sonuc;
}

/** 8 bilinmeyenli denklem: hedef dikdörtgen noktası → kaynak noktası */
function homografi(kaynak, hedef) {
  const A = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = hedef[i], [u, v] = kaynak[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let m = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
    [A[c], A[m]] = [A[m], A[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
    }
  }
  return A.map((r, i) => r[8] / r[i]).concat(1);
}

/** Eğik çekilmiş kâğıdı düz dikdörtgene çevirir. kose: 0-1 arası 4 nokta (sol-üst, sağ-üst, sağ-alt, sol-alt) */
async function perspektifDuzelt(r, kose, enCok = 2600) {
  const [sw, sh] = sinirla(r.width, r.height, 4200, 16e6);
  const kaynak = resimTuvale(r, sw, sh), kd = kaynak.getContext('2d').getImageData(0, 0, sw, sh).data;
  const p = kose.map(([x, y]) => [x * (sw - 1), y * (sh - 1)]);
  const u = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let W = Math.max(u(p[0], p[1]), u(p[3], p[2])), H = Math.max(u(p[0], p[3]), u(p[1], p[2]));
  const o = Math.min(1, enCok / Math.max(W, H)); W = Math.max(1, Math.round(W * o)); H = Math.max(1, Math.round(H * o));
  const m = homografi(p, [[0, 0], [W - 1, 0], [W - 1, H - 1], [0, H - 1]]);
  const t = tuval(W, H), c = t.getContext('2d'), img = c.createImageData(W, H), od = img.data;
  for (let y = 0; y < H; y++) {
    if (y % 400 === 0) await nefes();
    for (let x = 0; x < W; x++) {
      const z = m[6] * x + m[7] * y + 1;
      let sx = (m[0] * x + m[1] * y + m[2]) / z, sy = (m[3] * x + m[4] * y + m[5]) / z;
      sx = Math.max(0, Math.min(sw - 1.001, sx)); sy = Math.max(0, Math.min(sh - 1.001, sy));
      const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4, j = (y * W + x) * 4;
      for (let k = 0; k < 3; k++) {
        const a = kd[i00 + k] + (kd[i10 + k] - kd[i00 + k]) * fx, b = kd[i01 + k] + (kd[i11 + k] - kd[i01 + k]) * fx;
        od[j + k] = a + (b - a) * fy;
      }
      od[j + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  return t;
}

/** Işık farkını ve gölgeyi giderir: kâğıdı bembeyaz yapar. stil: 'renkli' | 'gri' | 'sb' */
function tarayiciFiltre(t, stil, { kontrast = 1.15 } = {}) {
  if (stil === 'orijinal') return t;
  const W = t.width, H = t.height, c = t.getContext('2d'), img = c.getImageData(0, 0, W, H), d = img.data;
  // 1) kâğıt rengi tahmini: küçük hücrelerde en parlak renk
  const hc = Math.max(8, Math.round(Math.max(W, H) / 48));
  const gw = Math.ceil(W / hc), gh = Math.ceil(H / hc);
  const ark = new Float32Array(gw * gh * 3);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    // hücredeki piksellerin parlaklığa göre üst %10'unun ortalaması (gürültüye dayanıklı "en parlak")
    const pl = [];
    for (let y = gy * hc; y < Math.min(H, (gy + 1) * hc); y += 2) for (let x = gx * hc; x < Math.min(W, (gx + 1) * hc); x += 2) pl.push((y * W + x) * 4);
    pl.sort((a, b) => parlaklik(d, b) - parlaklik(d, a));
    const n = Math.max(1, Math.round(pl.length * 0.1));
    let r = 0, g = 0, b = 0; for (let i = 0; i < n; i++) { r += d[pl[i]]; g += d[pl[i] + 1]; b += d[pl[i] + 2]; }
    const k = (gy * gw + gx) * 3; ark[k] = r / n; ark[k + 1] = g / n; ark[k + 2] = b / n;
  }
  // 2) ızgarayı yumuşat (fotoğraf/koyu alanlar yüzünden lekelenmesin diye çevresinin en parlağıyla karıştır)
  const yum = new Float32Array(ark.length);
  for (let tur = 0; tur < 2; tur++) {
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) for (let k = 0; k < 3; k++) {
      let s = 0, n = 0, en = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const x = gx + a, y = gy + b; if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
        const v = ark[(y * gw + x) * 3 + k]; s += v; n++; if (v > en) en = v;
      }
      yum[(gy * gw + gx) * 3 + k] = (s / n + en) / 2;
    }
    ark.set(yum);
  }
  // 3) her pikseli kâğıt rengine böl (ızgarayı çift doğrusal ara değerle büyüt)
  for (let y = 0; y < H; y++) {
    const fy = Math.max(0, Math.min(gh - 1.001, (y + 0.5) / hc - 0.5)), y0 = fy | 0, ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.max(0, Math.min(gw - 1.001, (x + 0.5) / hc - 0.5)), x0 = fx | 0, tx = fx - x0;
      const i = (y * W + x) * 4, a = (y0 * gw + x0) * 3, b = a + 3, cc = a + gw * 3, dd = cc + 3;
      let ort = 0;
      for (let k = 0; k < 3; k++) {
        const p = ark[a + k] + (ark[b + k] - ark[a + k]) * tx, q = ark[cc + k] + (ark[dd + k] - ark[cc + k]) * tx;
        const bg = Math.max(40, p + (q - p) * ty);
        let v = d[i + k] / bg * 255;
        v = 255 - (255 - v) * kontrast; // yazıyı koyulaştır
        d[i + k] = v; ort += v;
      }
      if (stil !== 'renkli') {
        let g = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        if (stil === 'sb') g = g < 150 ? 0 : g > 205 ? 255 : (g - 150) / 55 * 255; // yumuşak kenarlı siyah-beyaz
        d[i] = d[i + 1] = d[i + 2] = g;
      }
    }
  }
  c.putImageData(img, 0, 0);
  return t;
}

/** Fotokopi havası: hafif eğiklik, kumlanma, kenarda gri gölge */
function fotokopiEfekti(t, { egim = true, kum = true } = {}) {
  const W = t.width, H = t.height;
  const y = tuval(W, H), c = y.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  if (egim) {
    const a = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.5) * Math.PI / 180;
    c.translate(W / 2, H / 2); c.rotate(a); c.scale(0.985, 0.985); c.drawImage(t, -W / 2, -H / 2); c.setTransform(1, 0, 0, 1, 0, 0);
  } else c.drawImage(t, 0, 0);
  const img = c.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    let v = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    if (kum) v += (Math.random() - 0.5) * 22 * (v > 128 ? 0.5 : 1);
    v = v * 0.96 + 4; // toner: siyah tam siyah değil, beyaz hafif gri
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  c.putImageData(img, 0, 0);
  // kenar gölgesi (fotokopi makinesinin kapağı)
  const gr = c.createLinearGradient(0, 0, W * 0.04, 0);
  gr.addColorStop(0, '#0003'); gr.addColorStop(1, '#0000');
  c.fillStyle = gr; c.fillRect(0, 0, W * 0.04, H);
  return y;
}

/** Resmi PDF'e ekle (tuvalden) */
async function tuvalSayfasiEkle(pdf, t, ad, sayfa, bicim = 'jpg') {
  const b = await tuvalBlob(t, bicim, 0.85);
  await resimSayfasiEkle(pdf, new File([b], ad, { type: b.type }), { sayfa, bosluk: 0, kalite: 0.85 });
}

// ---------- Belge tara ----------
arac({
  id: 'tara', grup: 'tarayici', ikon: '📷', ad: 'Belge tara', kisa: 'Kamerayla çek, PDF yap',
  aciklama: 'Kâğıdın fotoğrafını çek; köşeleri düzeltilsin, gölgesi silinsin, temiz bir PDF olsun. Birden çok sayfa çekebilirsin.',
  girdi: ['resim'], mod: 'birlestir', anahtar: 'tara tarayici scanner kamera fotograf belge kagit pdf camscanner kenar duzelt', dugme: 'Taramayı bitir',
  dosyaNotu: 'Telefonda kamera açılır · birden çok sayfa ekleyebilirsin',
  secenekler: [
    { id: 'filtre', ad: 'Görünüm', tur: 'secim', v: 'renkli', secenek: [['renkli', 'Renkli'], ['gri', 'Gri'], ['sb', 'Siyah-beyaz'], ['orijinal', 'Olduğu gibi']], not: 'Renkli / Gri / Siyah-beyaz gölgeleri siler, kâğıdı beyazlatır.' },
    { id: 'cikti', ad: 'Sonuç', tur: 'secim', v: 'pdf', secenek: [['pdf', 'Tek PDF'], ['jpg', 'Ayrı resimler (JPG)']] },
    { id: 'sayfa', ad: 'Sayfa boyutu', tur: 'secim', v: 'oto', secenek: [['oto', 'A4'], ['resim', 'Çekildiği boyut']], goster: a => a.cikti === 'pdf' },
    { id: 'ad', ad: 'PDF\'in adı', tur: 'yazi', v: 'tarama', goster: a => a.cikti === 'pdf' },
  ],
  ozel(kutu, dosyalar, c) {
    c.kose = c.kose || new Map(); c.don = c.don || new Map();
    const cek = el('label', 'ana-dugme kamera-dugme', dosyalar.length ? '📷 Bir sayfa daha çek' : '📷 Fotoğraf çek');
    const g = el('input'); g.type = 'file'; g.accept = 'image/*'; g.capture = 'environment'; g.hidden = true;
    g.onchange = () => { dosyaEkle(g.files); g.value = ''; };
    cek.append(g);
    kutu.append(cek);
    if (!dosyalar.length) { kutu.append(el('p', 'not orta', 'Kâğıdı düz ve aydınlık bir yere koy, üstten çek. Koyu bir zemin köşeleri bulmayı kolaylaştırır.')); return; }
    kutu.append(el('p', 'not', 'Kırmızı köşeleri kâğıdın köşelerine sürükle. Uygulama köşeleri kendisi bulmaya çalışır.'));
    const iz = el('div', 'tara-izgara');
    dosyalar.forEach((d, i) => iz.append(taramaKarti(d, i, c)));
    kutu.append(iz);
  },
  async calistir(dosyalar, a, c) {
    const { PDFDocument } = await pdfLib();
    const pdf = a.cikti === 'pdf' ? await PDFDocument.create() : null;
    const cikti = [], hane = String(dosyalar.length).length;
    for (let i = 0; i < dosyalar.length; i++) {
      const d = dosyalar[i];
      await c.ilerle(i / dosyalar.length, `Sayfa ${i + 1}: köşeler düzeltiliyor`);
      const r = await resimAc(d);
      const kose = c.kose && c.kose.get(d) || koseBul(r);
      let t = await perspektifDuzelt(r, kose);
      r.close && r.close();
      await c.ilerle((i + 0.6) / dosyalar.length, `Sayfa ${i + 1}: temizleniyor`);
      t = tarayiciFiltre(t, a.filtre);
      const don = c.don && c.don.get(d) || 0;
      if (don) t = tuvalDondur(t, don);
      const bicim = a.filtre === 'sb' ? 'png' : 'jpg';
      if (pdf) await tuvalSayfasiEkle(pdf, t, d.name, a.sayfa, a.filtre === 'sb' ? 'jpg' : 'jpg');
      else cikti.push({ ad: `tarama-${String(i + 1).padStart(hane, '0')}.${bicim}`, blob: await tuvalBlob(t, bicim, 0.88), bilgi: `${t.width}×${t.height}` });
    }
    if (pdf) return [{ ad: (a.ad || 'tarama').trim().replace(/\.pdf$/i, '') + '.pdf', blob: await pdfBlob(pdf), bilgi: pdf.getPageCount() + ' sayfa' }];
    return cikti;
  },
});

function tuvalDondur(t, aci) {
  const yan = aci % 180 !== 0, y = tuval(yan ? t.height : t.width, yan ? t.width : t.height), c = y.getContext('2d');
  c.translate(y.width / 2, y.height / 2); c.rotate(aci * Math.PI / 180); c.drawImage(t, -t.width / 2, -t.height / 2);
  return y;
}

/** Bir sayfanın köşe düzenleme kartı */
function taramaKarti(d, no, c) {
  const kart = el('div', 'tara-kart');
  const sahne = el('div', 'tara-sahne');
  const t = tuval(10, 10);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.classList.add('tara-cizgi');
  const cok = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
  svg.append(cok);
  const tut = [0, 1, 2, 3].map(k => { const e = el('i', 'tara-tutamak'); e.dataset.k = k; return e; });
  sahne.append(t, svg, ...tut);
  const alt = el('div', 'tara-alt');
  const dn = el('button', 'kucuk-dugme', '↻'); dn.type = 'button'; dn.title = 'Sonucu döndür';
  const sifirla = el('button', 'kucuk-dugme', '⛶ Tamamı'); sifirla.type = 'button'; sifirla.title = 'Fotoğrafın tamamını al';
  const etiket = el('b', null, `Sayfa ${no + 1}`);
  alt.append(etiket, dn, sifirla);
  kart.append(sahne, alt);
  const ciz = () => {
    const k = c.kose.get(d); if (!k) return;
    cok.setAttribute('points', k.map(([x, y]) => `${x * 100},${y * 100}`).join(' '));
    k.forEach(([x, y], i) => Object.assign(tut[i].style, { left: x * 100 + '%', top: y * 100 + '%' }));
    t.style.transform = '';
    etiket.textContent = `Sayfa ${no + 1}` + ((c.don.get(d) || 0) ? ` · ${c.don.get(d)}°` : '');
  };
  dn.onclick = () => { c.don.set(d, ((c.don.get(d) || 0) + 90) % 360); ciz(); };
  sifirla.onclick = () => { c.kose.set(d, [[0, 0], [1, 0], [1, 1], [0, 1]]); ciz(); };
  resimAc(d).then(r => {
    const o = Math.min(1, 700 / Math.max(r.width, r.height));
    t.width = Math.round(r.width * o); t.height = Math.round(r.height * o);
    t.getContext('2d').drawImage(r, 0, 0, t.width, t.height);
    if (!c.kose.has(d)) c.kose.set(d, koseBul(r));
    r.close && r.close();
    ciz();
  }).catch(e => kart.append(el('p', 'uyari-yazi', e.message)));
  let s = null;
  tut.forEach(e => {
    e.addEventListener('pointerdown', v => { v.preventDefault(); e.setPointerCapture(v.pointerId); s = +e.dataset.k; e.classList.add('tutuldu'); });
    e.addEventListener('pointermove', v => {
      if (s === null) return;
      const r = sahne.getBoundingClientRect(), k = c.kose.get(d); if (!k) return;
      k[s] = [Math.max(0, Math.min(1, (v.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (v.clientY - r.top) / r.height))];
      ciz();
    });
    const bitir = () => { s = null; e.classList.remove('tutuldu'); };
    e.addEventListener('pointerup', bitir); e.addEventListener('pointercancel', bitir);
  });
  return kart;
}

// ---------- Taranmış görünüm ----------
arac({
  id: 'taranmis', grup: 'tarayici', ikon: '🧾', ad: 'Taranmış görünüm', kisa: 'Fotoğrafı fotokopi gibi yap',
  aciklama: 'Telefonla çekilmiş belge fotoğrafını tarayıcıdan ya da fotokopiden çıkmış gibi gösterir: beyaz kâğıt, net yazı.',
  girdi: ['resim', 'pdf'], anahtar: 'taranmis tarama fotokopi scan gorunum siyah beyaz belge kagit',
  secenekler: [
    { id: 'stil', ad: 'Görünüm', tur: 'secim', v: 'gri', secenek: [['sb', 'Siyah-beyaz'], ['gri', 'Gri tarama'], ['renkli', 'Renkli tarama']] },
    { id: 'duzelt', ad: 'Eğik çekildiyse düz dikdörtgene çevir', tur: 'onay', v: true, not: 'Kâğıdın köşelerini kendisi bulur. Köşeleri elle ayarlamak istersen "Belge tara" aracını kullan.' },
    { id: 'fotokopi', ad: 'Fotokopi havası (hafif eğik, kumlu)', tur: 'onay', v: false },
    { id: 'cikti', ad: 'Sonuç', tur: 'secim', v: 'ayni', secenek: [['ayni', 'Resim'], ['pdf', 'PDF']] },
  ],
  async tek(d, a, c) {
    const sayfalar = [];
    if (dosyaTuru(d) === 'pdf') {
      const b = await pdfOku(d);
      for (let i = 1; i <= b.numPages; i++) { await c.ilerle((i - 1) / b.numPages, `Sayfa ${i}`); sayfalar.push(await sayfaCiz(b, i, 2)); }
      b.destroy();
    } else {
      const r = await resimAc(d);
      if (a.duzelt) sayfalar.push(await perspektifDuzelt(r, koseBul(r)));
      else { const [w, h] = sinirla(r.width, r.height, 3500, 12e6); sayfalar.push(resimTuvale(r, w, h, '#fff')); }
      r.close && r.close();
    }
    const islenmis = [];
    for (let i = 0; i < sayfalar.length; i++) {
      await c.ilerle((i + 0.5) / sayfalar.length, sayfalar.length > 1 ? `Sayfa ${i + 1} işleniyor` : 'İşleniyor');
      let t = tarayiciFiltre(sayfalar[i], a.stil);
      if (a.fotokopi) t = fotokopiEfekti(t);
      islenmis.push(t);
    }
    if (a.cikti === 'pdf' || dosyaTuru(d) === 'pdf') {
      const { PDFDocument } = await pdfLib(), p = await PDFDocument.create();
      for (const t of islenmis) await tuvalSayfasiEkle(p, t, d.name, 'oto');
      return [{ ad: yeniAd(d.name, 'taranmis', 'pdf'), blob: await pdfBlob(p), bilgi: p.getPageCount() + ' sayfa' }];
    }
    const t = islenmis[0];
    return [{ ad: yeniAd(d.name, 'taranmis', 'jpg'), blob: await tuvalBlob(t, 'jpg', 0.88), bilgi: `${t.width}×${t.height}` }];
  },
});

// ---------- OCR: resimdeki yazıyı oku ----------
let _ocr = null;
async function ocrIsci(dil, ilerle) {
  await scriptYukle('lib/ocr/tesseract.min.js');
  if (_ocr && _ocr.dil === dil) { _ocr.ilerle = ilerle; return _ocr.isci; }
  if (_ocr) { const eski = _ocr.isci; _ocr = null; eski.terminate().catch(() => { }); }
  const kok = new URL('lib/ocr/', document.baseURI).href;
  const kayit = { dil, ilerle };
  kayit.isci = await Tesseract.createWorker(dil, 1, {
    workerPath: kok + 'worker.min.js', corePath: kok, langPath: kok, gzip: true,
    logger: m => { if (kayit.ilerle && m.status === 'recognizing text') kayit.ilerle(m.progress); },
  });
  _ocr = kayit;
  return kayit.isci;
}

arac({
  id: 'ocr', grup: 'tarayici', ikon: '🔍', ad: 'Fotoğraftaki yazıyı oku (OCR)', kisa: 'Resimden metne, Türkçe',
  aciklama: 'Fotoğraftaki, taranmış belgedeki ya da PDF\'teki yazıyı okuyup kopyalanabilir metne çevirir. Türkçe harfleri tanır.',
  girdi: ['resim', 'pdf'], mod: 'tek', enCok: 30, anahtar: 'ocr yazi oku metin cikar kopyala resimden metne fotograf text tanima',
  dugme: 'Yazıyı oku',
  secenekler: [
    { id: 'dil', ad: 'Dil', tur: 'secim', v: 'tur', secenek: [['tur', 'Türkçe'], ['tur+eng', 'Türkçe + İngilizce'], ['eng', 'İngilizce']] },
    { id: 'cikti', ad: 'Sonuç', tur: 'secim', v: 'txt', secenek: [['txt', 'Metin (TXT)'], ['docx', 'Word'], ['pdf', 'Aranabilir PDF']], not: 'Aranabilir PDF: görüntü aynı kalır, ama içinde arama yapabilir, yazıyı seçip kopyalayabilirsin.' },
    { id: 'iyilestir', ad: 'Fotoğrafı önce temizle (gölge, ışık)', tur: 'onay', v: true },
  ],
  async calistir(dosyalar, a, c) {
    const cikti = [];
    let isci;
    await c.ilerle(0, 'Okuma motoru hazırlanıyor (ilk seferde biraz sürer)…');
    try {
      for (let f = 0; f < dosyalar.length; f++) {
        const d = dosyalar[f], pay = 1 / dosyalar.length;
        // okunacak sayfaları hazırla
        const sayfalar = [];
        if (dosyaTuru(d) === 'pdf') {
          const b = await pdfOku(d);
          for (let i = 1; i <= b.numPages; i++) sayfalar.push(await sayfaCiz(b, i, 2.6));
          b.destroy();
        } else {
          const r = await resimAc(d); const [w, h] = sinirla(r.width, r.height, 4000, 14e6);
          sayfalar.push(resimTuvale(r, w, h, '#fff')); r.close && r.close();
        }
        const metinler = [], pdfler = [];
        for (let i = 0; i < sayfalar.length; i++) {
          const yazi = `${dosyalar.length > 1 ? `${f + 1}/${dosyalar.length} · ` : ''}${sayfalar.length > 1 ? `Sayfa ${i + 1}/${sayfalar.length} · ` : ''}okunuyor`;
          const ilerle = o => c.ilerle((f + (i + o) / sayfalar.length) * pay, yazi + ` %${Math.round(o * 100)}`);
          isci = await ocrIsci(a.dil, ilerle);
          await ilerle(0);
          let t = sayfalar[i];
          if (a.iyilestir && dosyaTuru(d) !== 'pdf') t = tarayiciFiltre(t, 'gri');
          const { data } = await isci.recognize(t, {}, { text: true, pdf: a.cikti === 'pdf' });
          metinler.push(duzMetin(data.text));
          if (a.cikti === 'pdf') pdfler.push(data.pdf);
        }
        const metin = metinler.join('\n\n').trim();
        const bos = !metin;
        if (a.cikti === 'txt') cikti.push({ ad: yeniAd(d.name, 'metin', 'txt'), blob: new Blob(['﻿' + metin.replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' }), bilgi: kelimeSay(metin), metin });
        else if (a.cikti === 'docx') {
          const govde = metinler.map(m => m.split(/\n{2,}/).map(pg => `<w:p><w:r><w:t xml:space="preserve">${xmlKac(pg.replace(/\n/g, ' '))}</w:t></w:r></w:p>`).join('')).join(SAYFA_SONU) + SAYFA_AYAR(1134);
          cikti.push({ ad: yeniAd(d.name, 'metin', 'docx'), blob: await docxYap({ govde }), bilgi: kelimeSay(metin), metin });
        } else {
          const { PDFDocument } = await pdfLib(), p = await PDFDocument.create();
          for (const b of pdfler) { const k = await PDFDocument.load(new Uint8Array(b)); (await p.copyPages(k, k.getPageIndices())).forEach(s => p.addPage(s)); }
          cikti.push({ ad: yeniAd(d.name, 'aranabilir', 'pdf'), blob: await pdfBlob(p), bilgi: `${p.getPageCount()} sayfa · ${kelimeSay(metin)}`, metin });
        }
        if (bos) cikti.not = 'Bazı dosyalarda okunabilir yazı bulunamadı. Fotoğraf net ve düz mü? Yazı çok küçükse yakından çekmeyi dene.';
      }
    } finally {
      // motor bellekte çok yer tutar; iş bitince kapat
      if (_ocr) { const k = _ocr.isci; _ocr = null; k.terminate().catch(() => { }); }
    }
    return cikti;
  },
});
const kelimeSay = m => (m.match(/\S+/g) || []).length + ' kelime';
/** OCR çıktısını toparla: satır sonu tirelerini birleştir, fazla boşlukları sil */
function duzMetin(s) {
  return String(s || '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/([a-zçğıöşü])-\n([a-zçğıöşü])/g, '$1$2').replace(/\n{3,}/g, '\n\n').trim();
}
