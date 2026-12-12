# Aurora-26 · Eve Dönüş (Jingle Web Jam 2026)

🎮 Canlı oyun: https://aurora-26.netlify.app

Aurora-26 kapsülünde dört astronot mahsur kaldı: kontrol paneli bozuk, oksijen azalıyor. Noel Baba kızağıyla kurtarmaya gelir; tamirleri oyuncu yönetir. Veri setindeki sensörleri ve kayıtları okuyarak arızayı teşhis eder, tamir sırasını ve robotları seçersin. Bütün koşullar sağlanınca kapsül kalkar, Dünya'ya iner ve ekip Türkiye'nin üstünde halay çeker.

## Özellikler
- **Teşhis:** Olay kaydını okuyup arızanın yerini bul (yanlış cevap kaynak harcamaz, hata sayılır).
- **Önceliklendirme:** Her seçenek kalkışta ne kadar oksijen/enerji kalacağını önceden gösterir; hızlı/eko onarım takası.
- **Kurallar:** Yetenek, süre, robot pili, stok ve bağımlılık kontrolleri; geçersiz işlem Türkçe açıklanır.
- **Robot seçimi:** Görevi hangi robotun yapacağını oyuncu seçer.
- **🎲 Yeni görev:** Arıza nedeni ve başlangıç kaynakları değişen rastgele görevler.
- **Karar raporu:** Oyuncunun planı en iyi planla süre, oksijen ve enerji olarak karşılaştırılır.
- Simülasyon saati, oksijen geri sayımı, sıfırlama, giriş ekranı yok, mobil uyumlu.

## Çalıştırma
```
npm install
npm run dev      # geliştirme
npm test         # simülasyon motoru testleri (referans çözüm: 190 dk, 70 enerji, 190 oksijen)
npm run build    # dist/ klasörü oluşur
```

## Yapı
- `src/engine.js` — VERI_SETI kurallarının uygulaması (saf fonksiyonlar, testli)
- `src/world3d.js` — Three.js sahnesi: kapsül, Noel Baba, tamir animasyonları, Dünya ve halay
- `src/App.jsx` — oyun akışı, teşhis, robot seçimi, kalkış kontrolleri
- `src/Home.jsx` — varış ekranı ve karar raporu
- `src/audio.js` — müzik ve efektler (WebAudio)
- `public/space_station.json` — veri seti

## Kaynaklar
- Dünya haritası: Natural Earth (kamu malı)
- "Ho ho ho" ve halay müziği: Pixabay (telifsiz lisans)
- Three.js, React, Vite
