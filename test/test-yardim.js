// Tarayıcı konsolunda deneme için: const s=document.createElement('script'); s.src='test/test-yardim.js'; document.head.append(s);
// Sonra: await testHazirla(); await dene('pdf-bol', [testPdf], {yontem:'her'})
async function testHazirla() {
  const { PDFDocument, StandardFonts, rgb } = await pdfLib();
  const p = await PDFDocument.create(); const f = await p.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 5; i++) { const s = p.addPage([595, 842]); s.drawText('Test sayfasi ' + i, { x: 60, y: 760, size: 28, font: f }); s.drawRectangle({ x: 60, y: 200, width: 300, height: 300, color: rgb(0.2, 0.4, 0.8) }); }
  window.testPdf = new File([await p.save()], 'deneme.pdf', { type: 'application/pdf' });
  const t = tuval(1600, 1200), g = t.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1600, 1200);
  for (let i = 0; i < 200; i++) { g.fillStyle = `hsl(${i * 7},70%,50%)`; g.fillRect((i * 97) % 1500, (i * 53) % 1100, 100, 100); }
  g.fillStyle = '#000'; g.font = 'bold 80px sans-serif'; g.fillText('2026-12-04', 1100, 1150);
  window.testJpg = new File([await tuvalBlob(t, 'jpg', 0.95)], 'foto.jpg', { type: 'image/jpeg' });
  window.testPng = new File([await tuvalBlob(t, 'png')], 'resim.png', { type: 'image/png' });
  return 'hazır';
}
async function dene(id, dosyalar, ayarlar = {}, bekleMs = 50) {
  const a = ARACLAR.find(x => x.id === id); aracAc(a, dosyalar); Object.assign(ayar, ayarlar); await bekle(bekleMs);
  const t0 = performance.now(); $('#calistir').click(); await bekle(20);
  while (calisiyor && performance.now() - t0 < 30000) await bekle(100);
  return id + (calisiyor ? ' TAKILDI ' : '') + ': ' + ($('#aracUyari').hidden ? sonuclar.map(x => x.ad + ' ' + boyutYaz(x.blob.size) + (x.bilgi ? ' (' + x.bilgi + ')' : '')).join(' | ') + (sonuclar.not ? ' NOT:' + sonuclar.not : '') : 'HATA ' + $('#aracUyari').textContent) + ' ' + Math.round(performance.now() - t0) + 'ms';
}
