// =============================================================
// Türk Çakısı - sonraki aşamalarda gelecek araçlar (listede "Yakında" görünür)
// Bir araç yapılınca buradan silinip kendi dosyasına taşınır.
// =============================================================
[
  // Aşama 2: Word / Excel
  { id: 'word-pdf', grup: 'donustur', ikon: '📘', ad: 'Word\'den PDF\'e', kisa: 'DOCX → PDF', girdi: ['word'] },
  { id: 'pdf-word', grup: 'donustur', ikon: '📝', ad: 'PDF\'ten Word\'e', kisa: 'PDF → DOCX', girdi: ['pdf'] },
  { id: 'excel-pdf', grup: 'donustur', ikon: '📗', ad: 'Excel\'den PDF\'e', kisa: 'XLSX → PDF', girdi: ['excel'] },
  { id: 'pdf-sifre', grup: 'pdf', ikon: '🔐', ad: 'PDF şifrele / şifre kaldır', kisa: 'Parola koy ya da aç', girdi: ['pdf'] },
  // Aşama 3: tarayıcı, OCR, QR
  { id: 'tara', grup: 'tarayici', ikon: '📷', ad: 'Belge tara', kisa: 'Kamerayla çek, PDF yap', girdi: ['resim'] },
  { id: 'taranmis', grup: 'tarayici', ikon: '🧾', ad: 'Taranmış görünüm', kisa: 'Fotoğrafı fotokopi gibi yap', girdi: ['resim'] },
  { id: 'ocr', grup: 'tarayici', ikon: '🔍', ad: 'Fotoğraftaki yazıyı oku (OCR)', kisa: 'Resimden metne, Türkçe', girdi: ['resim', 'pdf'] },
  { id: 'qr-yap', grup: 'qr', ikon: '🔳', ad: 'QR kod oluştur', kisa: 'Link, Wi-Fi, kartvizit', girdi: [] },
  { id: 'qr-oku', grup: 'qr', ikon: '📲', ad: 'QR kod oku', kisa: 'Kamerayla ya da resimden', girdi: ['resim'] },
  // Aşama 4: ses/video, metin, hesap
  { id: 'video-ses', grup: 'medya', ikon: '🎵', ad: 'Videodan sesi çıkar', kisa: 'MP4 → MP3', girdi: ['video'] },
  { id: 'video-kirp', grup: 'medya', ikon: '🎞️', ad: 'Video kırp / küçült', kisa: 'Kes, sıkıştır', girdi: ['video'] },
  { id: 'ses-cevir', grup: 'medya', ikon: '🎧', ad: 'Ses dönüştür', kisa: 'WAV, M4A, OGG → MP3', girdi: ['ses'] },
  { id: 'metin-say', grup: 'metin', ikon: '🔢', ad: 'Kelime / karakter say', kisa: 'Ödev, makale sınırı', girdi: [] },
  { id: 'metin-harf', grup: 'metin', ikon: '🔠', ad: 'Büyük-küçük harf', kisa: 'Türkçe İ/ı doğru', girdi: [] },
  { id: 'metin-turkce', grup: 'metin', ikon: '🇹🇷', ad: 'Türkçe karakter düzelt', kisa: 'sicak → sıcak', girdi: [] },
  { id: 'metin-fark', grup: 'metin', ikon: '⚖️', ad: 'İki metni karşılaştır', kisa: 'Farkları göster', girdi: [] },
  { id: 'birim', grup: 'hesap', ikon: '📏', ad: 'Birim dönüştürücü', kisa: 'Uzunluk, ağırlık, döviz…', girdi: [] },
  { id: 'kdv', grup: 'hesap', ikon: '🧾', ad: 'KDV ve yüzde hesabı', kisa: 'KDV dahil/hariç', girdi: [] },
  { id: 'tarih', grup: 'hesap', ikon: '📅', ad: 'Tarih ve yaş hesabı', kisa: 'İki tarih arası gün', girdi: [] },
].forEach(a => arac(Object.assign({ yakinda: true, aciklama: a.kisa }, a)));
