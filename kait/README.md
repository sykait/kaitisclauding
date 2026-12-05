# KAIT

Claude Code için iki hesap motoru. Ultra ve Pro aboneliklerini tek oturumda, sen dokunmadan kullanır.

## Ne yapar
- Her model isteği o an uygun olan hesaptan gider. Önce Ultra, Ultra %95'e gelince Pro. Ultra sıfırlanınca hemen Ultra'ya döner.
- 5 saatlik ve haftalık limitler aynı şekilde sayılır.
- İki hesap da doluysa durur, ilk sıfırlanan hesabı bekler, sonra kendisi "devam et" yazar.
- Bir istek reddedilirse (429) aynı istek diğer hesapla anında tekrar gider. Hatalı kodda (401) diğer hesaba geçer.
- Overdrive: ağır işler Ultra'da, hafif işler `kait:hafif` alt ajanıyla Pro'da, aynı anda çalışır. Açıkken ekranın altından siyah-kırmızı ateş yükselir.
- Siyah-kırmızı terminal teması (`custom:kait`).

## Plugin'i kurma

```
/plugin install kait --marketplace sykait/kaitisclauding
```

## Hesap kodları (bir kerelik)
Her hesap için yeni bir PowerShell penceresinde:

```
claude setup-token
```

Tarayıcıda doğru hesapla onayla. Çıkan `sk-ant-oat01-...` kodunu şuraya kaydet:

- Ultra: `%USERPROFILE%\.kaitis\ultra.txt`
- Pro: `%USERPROFILE%\.kaitis\pro.txt`

Kodlar 30 saniye içinde kendiliğinden okunur. `/kait` menüsünde 9'a basarak hemen de okutabilirsin.

## Kullanım
- `/kait`: menü. 1-9 tuşları ayarları değiştirir, Esc kapatır.
- `/kait overdrive`: Overdrive'ı aç/kapat.
- `/kait durum`: hesapların durumunu metin olarak yazar.

## Notlar
- Ateş, Claude Code'un tam ekran düzeninde bütün pencereye yayılır (`CLAUDE_CODE_NO_FLICKER=1`). Normal düzende komut satırının üstünde 3 satırlık bir ateş bandı olarak görünür.
- Tema, Claude Code açılırken okunur. Açıp kapattıktan sonra Claude'u yeniden başlat.
- Kod dosyası yoksa KAIT sadece izler ve oturumun kendi hesabıyla çalışır.
