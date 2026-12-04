// =============================================================
// Türk Çakısı - cihaz içi depo (IndexedDB)
// Hem sayfa hem servis çalışanı (sw.js) kullanır.
//   gecmis : son işlemler (sonuç dosyalarıyla birlikte, en çok 20)
//   kv     : küçük şeyler (paylaşılan dosyalar vb.)
// =============================================================
const Depo = (() => {
  let _db = null;
  function ac() {
    if (!_db) _db = new Promise((ok, hata) => {
      const r = indexedDB.open('turkCakisi', 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('gecmis')) db.createObjectStore('gecmis', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => hata(r.error);
    });
    return _db;
  }
  async function islem(depo, kip, f) {
    const db = await ac();
    return new Promise((ok, hata) => {
      const t = db.transaction(depo, kip), s = t.objectStore(depo);
      let sonuc;
      const r = f(s);
      if (r) r.onsuccess = () => { sonuc = r.result; };
      t.oncomplete = () => ok(sonuc);
      t.onerror = () => hata(t.error);
      t.onabort = () => hata(t.error);
    });
  }
  const GECMIS_SINIR = 20;
  return {
    al: k => islem('kv', 'readonly', s => s.get(k)),
    koy: (k, v) => islem('kv', 'readwrite', s => s.put(v, k)),
    sil: k => islem('kv', 'readwrite', s => s.delete(k)),
    gecmis: async () => ((await islem('gecmis', 'readonly', s => s.getAll())) || []).sort((a, b) => b.zaman - a.zaman),
    async gecmiseEkle(kayit) {
      await islem('gecmis', 'readwrite', s => s.put(kayit));
      const hepsi = await this.gecmis();
      for (const k of hepsi.slice(GECMIS_SINIR)) await islem('gecmis', 'readwrite', s => s.delete(k.id));
    },
    gecmisSil: id => islem('gecmis', 'readwrite', s => id ? s.delete(id) : s.clear()),
  };
})();
