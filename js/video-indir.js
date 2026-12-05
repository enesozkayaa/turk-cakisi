// Türk Çakısı - Video indirici (IDM gibi)
// Web sayfası başka sitelerin videosunu doğrudan çekemez (tarayıcı güvenliği). Bu yüzden:
//  1) "Yer imi düğmesi": izlediğin sayfada basınca o sayfadaki videoları bulur, köşede "İndir" paneli açar.
//  2) Doğrudan video linki yapıştırılırsa indirmeyi dener.
// Kopya korumalı (DRM) videolar indirilemez; bu araç korumayı aşmaz.

/* Yer imi düğmesinin kodu. Kendi başına çalışmalı (dışarıdan hiçbir şey kullanmaz). */
function videoBulucu() {
  var ESKI = document.getElementById('tc-vi');
  if (ESKI) { ESKI.remove(); return; }
  var gorulen = {}, liste = [];
  function ekle(u, nereden) {
    if (!u || gorulen[u]) return;
    gorulen[u] = 1;
    if (/^blob:/.test(u)) { liste.push({ u: u, blob: true, n: nereden }); return; }
    if (!/^https?:/i.test(u)) return;
    liste.push({ u: u, n: nereden, hls: /\.m3u8(\?|#|$)/i.test(u) });
  }
  document.querySelectorAll('video').forEach(function (v) {
    ekle(v.currentSrc || v.src, 'oynatıcı');
    v.querySelectorAll('source').forEach(function (s) { ekle(s.src, 'oynatıcı'); });
  });
  try {
    performance.getEntriesByType('resource').forEach(function (r) {
      if (/\.(mp4|webm|m4v|mov|mkv|m3u8)(\?|#|$)/i.test(r.name)) ekle(r.name, 'ağ');
    });
  } catch (e) { }
  var yazi = '';
  document.querySelectorAll('script:not([src])').forEach(function (s) { yazi += s.textContent + '\n'; });
  (yazi.replace(/\\\//g, '/').match(/https?:[^"'\s<>()]+?\.(mp4|webm|m4v|mov|m3u8)(\?[^"'\s<>()]*)?(?=["'\s<>()]|$)/gi) || []).forEach(function (u) { ekle(u, 'sayfa'); });
  liste.sort(function (a, b) { return (a.blob ? 1 : 0) - (b.blob ? 1 : 0); });

  var kok = document.createElement('div');
  kok.id = 'tc-vi';
  kok.style.cssText = 'position:fixed;top:12px;right:12px;z-index:2147483647;width:min(420px,calc(100vw - 24px));max-height:80vh;overflow:auto;background:#1d2024;color:#f2f2f2;border:2px solid #e30a17;border-radius:14px;box-shadow:0 10px 40px #000a;font:14px/1.45 system-ui,Segoe UI,Roboto,sans-serif;padding:12px 14px;text-align:left';
  var bas = document.createElement('div');
  bas.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:8px;font-weight:700;font-size:15px';
  bas.innerHTML = '<span>🇹🇷 Türk Çakısı · Video indir</span>';
  var kapa = document.createElement('button');
  kapa.textContent = '✕';
  kapa.style.cssText = 'margin-left:auto;background:#ffffff22;color:#fff;border:0;border-radius:8px;padding:2px 9px;cursor:pointer;font-size:15px';
  kapa.onclick = function () { kok.remove(); };
  bas.appendChild(kapa);
  kok.appendChild(bas);

  function dugme(yazi, ana) {
    var b = document.createElement('button');
    b.textContent = yazi;
    b.style.cssText = 'border:0;border-radius:9px;padding:7px 11px;margin:4px 6px 0 0;cursor:pointer;font:inherit;font-weight:600;' + (ana ? 'background:#e30a17;color:#fff' : 'background:#ffffff1f;color:#fff');
    return b;
  }
  function boyutYaz(n) { return n > 1e9 ? (n / 1e9).toFixed(2) + ' GB' : (n / 1e6).toFixed(0) + ' MB'; }
  function dosyaAdi(u) {
    var kok = decodeURIComponent(u.split('?')[0].split('/').pop() || 'video');
    var uz = (kok.match(/\.(mp4|webm|m4v|mov|mkv)$/i) || ['.mp4'])[0];
    var t = (document.title || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!t || /^[\w.-]+\.[a-z]{2,}$/i.test(t) || t.indexOf(location.hostname) >= 0) {
      t = kok.replace(/\.(mp4|webm|m4v|mov|mkv)$/i, '').replace(/[\\/:*?"<>|]+/g, ' ') || 'video';
    }
    return t + uz;
  }

  if (!liste.length) {
    var y = document.createElement('div');
    y.innerHTML = 'Bu sayfada video bulunamadı.<br><small style="color:#aaa">Videoyu önce bir kez oynat, sonra düğmeye yeniden bas. Video başka bir pencerenin (iframe) içindeyse o pencerenin sayfasını ayrı açıp dene.</small>';
    kok.appendChild(y);
  }
  liste.forEach(function (x, i) {
    var k = document.createElement('div');
    k.style.cssText = 'background:#ffffff10;border-radius:10px;padding:9px 10px;margin-top:8px';
    var ad = x.u.split('?')[0].split('/').pop() || x.u;
    var b1 = document.createElement('div');
    b1.style.cssText = 'font-weight:600;word-break:break-all';
    b1.textContent = (i + 1) + ') ' + (x.blob ? 'Akış videosu (parçalı)' : ad);
    var b2 = document.createElement('div');
    b2.style.cssText = 'color:#aaa;font-size:12px';
    b2.textContent = x.blob ? 'Bu oynatıcı videoyu parça parça yüklüyor; doğrudan indirilemez.' : x.hls ? 'Parçalı yayın (m3u8): tek dosya olarak indirilemez.' : 'Bulundu: ' + x.n;
    var durum = document.createElement('div');
    durum.style.cssText = 'font-size:13px;margin-top:4px';
    k.appendChild(b1); k.appendChild(b2);
    if (!x.blob && !x.hls) {
      fetch(x.u, { method: 'HEAD' }).then(function (r) {
        var n = +r.headers.get('content-length');
        if (n) b2.textContent += ' · ' + boyutYaz(n);
      }).catch(function () { });
      var kaydet = dugme('⬇️ Bilgisayara kaydet', true), ac = dugme('↗ Yeni sekmede aç'), kopya = dugme('📋 Linki kopyala');
      kaydet.onclick = function () { indir(x.u, durum, kaydet); };
      ac.onclick = function () { window.open(x.u, '_blank'); durum.textContent = 'Açılan sekmede videonun üstüne sağ tıkla → "Videoyu farklı kaydet" (ya da Ctrl+S).'; };
      kopya.onclick = function () { navigator.clipboard.writeText(x.u).then(function () { durum.textContent = 'Link kopyalandı.'; }); };
      k.appendChild(kaydet); k.appendChild(ac); k.appendChild(kopya);
    }
    k.appendChild(durum);
    kok.appendChild(k);
  });
  var not = document.createElement('div');
  not.style.cssText = 'color:#999;font-size:12px;margin-top:10px';
  not.textContent = 'Sadece kendi izlemeye hakkın olan videoları, kişisel kullanım için indir. Tekrar basınca bu panel kapanır.';
  kok.appendChild(not);
  document.body.appendChild(kok);

  function yedek(u, durum) {
    var a = document.createElement('a');
    a.href = u; a.download = dosyaAdi(u); a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    durum.textContent = 'Video yeni sekmede açıldıysa üstüne sağ tıkla → "Videoyu farklı kaydet" (ya da Ctrl+S).';
  }

  async function indir(u, durum, btn) {
    btn.disabled = true;
    try {
      var bas0 = Date.now(), top = 0, aralik = false;
      try {
        var t = await fetch(u, { headers: { Range: 'bytes=0-0' } });
        if (t.status === 206) { aralik = true; top = +((t.headers.get('content-range') || '').split('/')[1]) || 0; }
        else if (!t.ok) throw new Error();
      } catch (e) { durum.textContent = 'Site doğrudan indirmeye izin vermedi.'; yedek(u, durum); return; }
      var tut = null, yaz = null, parcalar = [];
      if (window.showSaveFilePicker) {
        try { tut = await window.showSaveFilePicker({ suggestedName: dosyaAdi(u), types: [{ description: 'Video', accept: { 'video/mp4': ['.mp4', '.m4v', '.mov'], 'video/webm': ['.webm'] } }] }); }
        catch (e) { durum.textContent = 'Vazgeçildi.'; return; }
        yaz = await tut.createWritable();
      }
      var gelen = 0;
      function goster() {
        var hiz = gelen / Math.max((Date.now() - bas0) / 1000, 0.1);
        durum.textContent = '⏳ ' + boyutYaz(gelen) + (top ? ' / ' + boyutYaz(top) + ' (%' + Math.floor(gelen * 100 / top) + ')' : '') + ' · ' + (hiz / 1e6).toFixed(1) + ' MB/sn' + (top ? ' · kalan ~' + Math.ceil((top - gelen) / hiz / 60) + ' dk' : '') + ' · sekmeyi kapatma';
      }
      if (aralik && top > 0) {
        var P = 8 * 1024 * 1024, sira = [];
        for (var a = 0; a < top; a += P) sira.push(a);
        var isci = async function () {
          while (sira.length) {
            var s = sira.shift(), e = Math.min(s + P, top) - 1, veri = null;
            for (var d = 0; d < 15 && !veri; d++) {
              try {
                var r = await fetch(u, { headers: { Range: 'bytes=' + s + '-' + e } });
                var b = new Uint8Array(await r.arrayBuffer());
                if (b.length === e - s + 1) veri = b; else throw new Error('eksik');
              } catch (x) { await new Promise(function (ok) { setTimeout(ok, 1500 + d * 1000); }); }
            }
            if (!veri) throw new Error('bir parça inmedi');
            if (yaz) await yaz.write({ type: 'write', position: s, data: veri }); else parcalar[s / P] = new Blob([veri]);
            gelen += veri.length; goster();
          }
        };
        var isciler = [];
        for (var i = 0; i < 6; i++) isciler.push(isci());
        await Promise.all(isciler);
      } else {
        var r2 = await fetch(u);
        top = +r2.headers.get('content-length') || 0;
        var oku = r2.body.getReader();
        for (; ;) {
          var p = await oku.read();
          if (p.done) break;
          if (yaz) await yaz.write(p.value); else parcalar.push(new Blob([p.value]));
          gelen += p.value.length; goster();
        }
      }
      if (yaz) { await yaz.close(); durum.textContent = '✅ İndirildi: ' + tut.name + ' (' + boyutYaz(gelen) + ')'; return; }
      var url = URL.createObjectURL(new Blob(parcalar, { type: 'video/mp4' }));
      var k = document.createElement('a');
      k.href = url; k.download = dosyaAdi(u);
      document.body.appendChild(k); k.click(); k.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 120000);
      durum.textContent = '✅ İndirildi: İndirilenler klasörüne bak (' + boyutYaz(gelen) + ').';
    } catch (e) {
      durum.textContent = '⚠️ İndirme yarıda kaldı: ' + (e && e.message || e) + '. Tekrar dene.';
    } finally { btn.disabled = false; }
  }
}

function yerImiKodu() {
  return 'javascript:' + encodeURIComponent('(' + videoBulucu.toString() + ')()');
}

arac({
  id: 'video-indir', grup: 'medya', ikon: '⬇️', ad: 'Video indir', kisa: 'İzlediğin videoyu bilgisayara kaydet',
  aciklama: 'IDM gibi: izlediğin sayfadaki videoyu bulur, köşede "İndir" paneli açar. Maç, ders, konferans videolarını anı olarak saklamak için. Kopya korumalı (Netflix gibi) videolarda çalışmaz.',
  girdi: [], mod: 'yok', dugmeYok: true, anahtar: 'video indir indirme download idm mac futbol hali saha kaydet mp4 link',
  ozel(kutu, d, c) {
    const b1 = el('div', 'kutu-bolum');
    b1.append(el('h3', null, '1) Düğmeyi yer imleri çubuğuna sürükle (bir kez)'));
    const yi = el('a', 'ana-dugme', '⬇️ Videoyu indir');
    yi.href = yerImiKodu();
    yi.title = 'Bunu yer imleri çubuğuna sürükle';
    yi.style.cssText = 'display:inline-block;width:auto;padding:12px 22px;cursor:grab;text-decoration:none';
    yi.onclick = e => { e.preventDefault(); bildir('Buna basma, tutup yukarıdaki yer imleri çubuğuna sürükle.'); };
    const n1 = el('div', 'not');
    n1.innerHTML = 'Yer imleri çubuğu görünmüyorsa <b>Ctrl+Shift+B</b>’ye bas. Sonra bu kırmızı düğmeyi fareyle tutup adres çubuğunun altındaki o çubuğa bırak.';
    b1.append(yi, n1);

    const b2 = el('div', 'kutu-bolum');
    b2.append(el('h3', null, '2) Videonun olduğu sayfada bu yer imine bas'));
    const n2 = el('div', 'not');
    n2.innerHTML = 'Sağ üst köşede <b>Türk Çakısı · Video indir</b> paneli açılır ve sayfadaki videoları listeler. <b>⬇️ Bilgisayara kaydet</b>’e bas, nereye kaydedileceğini seç; ilerleme ve kalan süre panelde görünür. İndirme bitene kadar o sekmeyi kapatma.<br>Video bulunamazsa önce videoyu bir kez oynat, sonra yer imine yeniden bas.';
    b2.append(n2);

    const b3 = el('div', 'kutu-bolum');
    b3.append(el('h3', null, 'Ya da doğrudan video linkini yapıştır'));
    const giris = el('input'); giris.type = 'url'; giris.placeholder = 'https://…/video.mp4'; giris.className = 'metin-giris';
    giris.style.cssText = 'width:100%;margin:6px 0';
    const git = el('button', 'ana-dugme', 'İndir'); git.type = 'button';
    const durum = el('div', 'not');
    git.onclick = async () => {
      const u = giris.value.trim();
      if (!/^https?:\/\//i.test(u)) { bildir('Linki http ile başlayacak şekilde yapıştır.'); return; }
      if (!/\.(mp4|webm|m4v|mov|mkv)(\?|#|$)/i.test(u)) {
        durum.innerHTML = 'Bu bir sayfa linki gibi görünüyor, videonun kendisi değil. Sayfayı aç ve yukarıdaki <b>⬇️ Videoyu indir</b> yer imine bas.';
        return;
      }
      durum.textContent = 'Deneniyor…';
      try {
        const r = await fetch(u, { method: 'HEAD' });
        if (!r.ok) throw new Error();
        const a = el('a'); a.href = u; a.download = u.split('?')[0].split('/').pop() || 'video.mp4'; a.target = '_blank'; a.rel = 'noopener';
        document.body.append(a); a.click(); a.remove();
        durum.textContent = 'İndirme başladı (ya da video yeni sekmede açıldı: üstüne sağ tıkla → "Videoyu farklı kaydet").';
      } catch {
        window.open(u, '_blank', 'noopener');
        durum.innerHTML = 'Site buradan indirmeye izin vermiyor. Video yeni sekmede açıldı: üstüne sağ tıkla → <b>Videoyu farklı kaydet</b>. Açılmadıysa videonun sayfasında <b>⬇️ Videoyu indir</b> yer imini kullan.';
      }
    };
    b3.append(giris, git, durum);

    const uy = el('div', 'not');
    uy.innerHTML = '📱 Telefonda yer imi düğmesi zor çalışır; bilgisayarda Chrome ya da Edge ile kullan.<br>🔒 Kopya korumalı (DRM) videolar indirilemez. Sadece izleme hakkın olan videoları kişisel kullanım için indir.';
    kutu.append(b1, b2, b3, uy);
  },
});
