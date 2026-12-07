// Türk Çakısı - çevrimdışı çalışma ve "Paylaş → Türk Çakısı"
// Güncelleme yüklerken ONBELLEK numarasını 1 artır.
importScripts('js/depo.js');
const ONBELLEK = 'turk-cakisi-v11';
const TEMEL = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/cekirdek.js', 'js/depo.js', 'js/pdf-araclar.js', 'js/resim-araclar.js', 'js/donusturucu.js', 'js/ofis.js', 'js/tarayici.js', 'js/qr.js', 'js/medya.js', 'js/metin.js', 'js/hesap.js', 'js/cad.js', 'js/model3d.js', 'js/pdf-temizle.js', 'js/arsiv.js', 'js/yapayzeka.js', 'js/cevirmen.js', 'js/video-indir.js', 'js/sticker.js', 'js/app.js',
  'lib/pdf-lib.min.js', 'lib/jszip.min.js', 'lib/pdfjs/pdf.min.mjs', 'lib/pdfjs/pdf.worker.min.mjs',
  'ikonlar/ikon-192.png', 'ikonlar/ikon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(ONBELLEK).then(c => c.addAll(TEMEL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('turk-cakisi-v') && k !== ONBELLEK).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // Telefonun paylaş menüsünden gelen dosyalar
  if (e.request.method === 'POST' && u.pathname.endsWith('/paylas')) {
    e.respondWith((async () => {
      try {
        const fd = await e.request.formData();
        const dosyalar = fd.getAll('dosyalar').filter(f => f && typeof f !== 'string');
        await Depo.koy('paylasilan', dosyalar);
      } catch (h) { /* dosya gelmedi */ }
      return Response.redirect('./?paylasim=1', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Önce önbellek, yoksa ağ (ve sonrası için sakla: heic2any, cmaps gibi büyük dosyalar ilk kullanımda iner)
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(o => o || fetch(e.request).then(c => {
    if (c.ok) { const k = c.clone(); caches.open(ONBELLEK).then(x => x.put(e.request, k)); }
    return c;
  }).catch(() => caches.match('index.html'))));
});
