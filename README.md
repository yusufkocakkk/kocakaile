# Koçak Aile Müzesi — Tam Sürüm

Bu klasör GitHub Pages için hazırlanmış **tam aile sürümüdür**: 42 kişi, 30 zaman tüneli kaydı, 8 hikâye sayfası, etkileşimli aile ağacı, akrabalık hesaplayıcı, 2B harita, 3B küre ve Aşama 1 araştırma raporu.

## Yayınlama

Bu klasörün içindekileri GitHub deposunun köküne yükleyin; **Settings → Pages → Build and deployment → Deploy from a branch → main / (root)** seçin.

## Aile Modu

- Aile Modu parolası: `kocak2026`
- Aile Modu yalnızca ağaç ve zaman tünelindeki canlı kişi ayrıntılarını gizler; **gerçek bir güvenlik önlemi değildir**. Hikâye sayfaları ve `data/family.json` canlı kişilere ait bilgileri içerir.
- Bu sürüm kamuya açıktır; bağlantıyı bilen herkes görüntüleyebilir.

## Dosyalar

- `index.html` — ana sayfa
- `hayat/` — 8 hikâye sayfası
- `data/family.json`, `data/family.ged`, `data/stories.json` — kaynak veriler
- `arastirma/Stage1_Arastirma_Raporu.md` — araştırma raporu
- `tools/build.py` — veri doğrulama ve statik çıktı üretici

Yeniden üretmek için:

```powershell
python -X utf8 tools/build.py
```
