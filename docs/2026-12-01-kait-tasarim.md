# KAIT — Tasarım

## Amaç
Kullanıcının iki Claude aboneliğini (Ultra ve Pro) tek bir Claude Code oturumunda otomatik ve kesintisiz kullanmak. Ultra ana hesap, Pro yedek. Pro idareli kullanılır.

## Kararlar (kullanıcının seçimleri)
- Sıra varsayılanı: Ultra → Pro. Ultra sıfırlanınca hemen Ultra'ya dönülür.
- Eşik %95. 5 saatlik ve haftalık pencere aynı şekilde sayılır.
- İki hesap da doluysa ilk sıfırlanacak hesap beklenir, sonra o hesapla otomatik "devam et".
- Her şey `/kait` menüsünden ayarlanır (özel arayüz, efektli).
- Overdrive: ağır işler Ultra'da, hafif işler Pro'da, aynı anda.
- Overdrive açıkken ekranın altından yükselen siyah-kırmızı, stilize ateş parçacıkları.
- Bütün Claude Code siyah-kırmızı tema (menüden kapatılabilir).
- Tek plugin, ayrı başlatıcı yok. (2026-12-05: arkadaşla ortak geliştirme için GitHub'a kondu.)

## Yaklaşımlar
1. **Başlatıcı + yeniden başlatma**: Claude'u kapatıp diğer hesapla `--resume` ile açmak. Kullanıcı ayrı komut istemedi, reddedildi.
2. **Kimlik dosyasını değiştirmek** (`.credentials.json`): belgesiz, tüm pencereleri etkiler, reddedildi.
3. **Seçilen: Mod içinde istek bazlı yönlendirme.** Claude Code'un mod API'sindeki `http.fetch` kancası motorun her model isteğinde `Authorization` başlığını değiştirmeye izin veriyor. Her istek o an seçilen hesabın `claude setup-token` koduyla gider. Gece canlı test edildi: geçersiz kodla 401, aynı kancada ikinci gönderim geçerli kodla 200 döndü ve motor ikinci cevabı kullandı.

## Nasıl çalışır
- **Hesaplar**: `%USERPROFILE%\.kaitis\ultra.txt` ve `pro.txt` (her biri `claude setup-token` çıktısı). Kod dosyası yoksa o hesap kullanılmaz. Hiç kod yoksa plugin sadece izler ve "bekle" modunda çalışır.
- **Kullanım**: Her cevabın `anthropic-ratelimit-unified-<pencere>-utilization/-reset` başlıklarından hesap başına okunur ve tüm oturumlarla paylaşılır (`$.store`).
- **Seçim**: Her istekte sıradaki ilk uygun hesap. Uygun = hiçbir pencere eşiği aşmamış (sıfırlama zamanı geçmişse pencere 0 sayılır).
- **429 / reddedilme**: Aynı kanca içinde isteği diğer hesapla anında tekrar gönderir. Motor hatayı hiç görmez.
- **Geçersiz kod (401)**: O hesap "kod hatalı" işaretlenir, istek diğer hesapla ya da oturumun kendi girişiyle tekrar gider. Oturum asla kilitlenmez.
- **İkisi de dolu**: `turn.step` kancası istek göndermeden adımı kendisi kısa bir mesajla bitirir. İlk sıfırlanma +60 sn'de `$.prompt.submit("devam et")`.
- **Overdrive**: `kait:hafif` alt ajanı (Sonnet) kaydedilir. Sistem istemine "hafif işleri bu ajana paralel devret" bölümü eklenir. Sistem isteminde `KAIT-HAFIF-ISCI` işareti olan istekler Pro'ya, kalanlar Ultra'ya gider. Biri doluysa öbürüne düşer.
- **Arayüz**: `/kait` paneli (piksel logo, hesap çubukları, numaralı ayarlar), durum satırında KAIT bölümü, Overdrive'da Underlay katmanında ateş (Client modülü, kendi zamanlayıcısıyla), terminal teması `custom:kait` (`settings.read` kancası + `~/.claude/themes/kait.json`).

## Hedef dışı
- claude.ai web/masaüstü sohbetleri. Sadece Claude Code terminali.
- Free plan.

## Riskler
- Hesaplar arası kod değişimi Anthropic tarafından belgelenmiş bir kullanım değil. Kullanıcı riski kabul etti.
- Hesap değişince istem önbelleği sıfırlanır. İlk istek biraz daha fazla kullanım harcar.
