# Koçak Aile Müzesi — Kamuya Açık Sürüm

Bu klasör GitHub Pages'te yayımlanmak üzere hazırlanmış statik dijital aile müzesidir: sinematik ana sayfa, zaman tüneli, etkileşimli aile ağacı, akrabalık hesaplayıcı, 2B harita, 3B küre ve hikâye sayfaları.

## Yayınlama

Bu klasörün içindekileri bir GitHub deposunun köküne yükleyin; **Settings → Pages → Build and deployment → Deploy from a branch → main / (root)** seçin. Site `https://<kullanıcı>.github.io/<depo>/` adresinde açılır.

## Mahremiyet

- Canlı aile üyeleri bu sürümde **anonimleştirilmiştir**: adları, doğum tarihleri, yerleri ve hikâye bağlantıları yer almaz; ağaçta “Yaşayan üye I–V” olarak görünürler.
- Özel Aşama 1 raporu, ayrıntılı aile verileri ve canlı kişilere ait bilgiler bu klasörde **yoktur**; özel arşivde saklanır.
- Site statiktir; form, çerez, izleme veya dış servis çağrısı yoktur.

## Kaynaklar

İçerik; 1591/1642 tahrir ve avarız kayıtları, 1835 ve 1847–48 nüfus defterlerinin yayımlanmış transkripsiyonları, Cumhuriyet nüfus sayımları ve resmî kurum yayınlarına dayanır. Ayrıntılı kaynakça site içindeki “Kaynaklar” bölümündedir.

## Teknik

Statik HTML/CSS/JavaScript; harici bağımlılık yoktur. Veri `js/family-data.js` içine gömülüdür; `data/family.json` ve `data/family.ged` (GEDCOM 5.5.1) kaynak veridir. Yeniden üretmek için: `python -X utf8 tools/build.py`.
