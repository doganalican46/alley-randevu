# Yol haritası

## Faz durumu

| Faz                      | Durum      | Tamamlanma özeti                                                                                                                                                                  |
| ------------------------ | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Temel mimari          | Tamamlandı | Uygulama kabuğu, auth, tenant/RLS, RBAC temeli ve genel ekran izin guard'ları hazır. Bağımsız Frankfurt production Supabase projesi kuruldu.                                      |
| 2. İşletme yönetimi      | Tamamlandı | Onboarding, katalog, ekip, çalışma saatleri, işletme/rezervasyon ayarları, yayınlama ve PNG/SVG QR paylaşımı production şemasında doğrulandı.                                     |
| 3. Randevu sistemi       | Tamamlandı | Canlı slot üretimi, müşteri rezervasyonu, transaction RPC, çakışma koruması, yaşam döngüsü, iptal/yeniden planlama ve müşteri paneli production işlem testiyle doğrulandı.        |
| 4. Super Admin           | Tamamlandı | Veritabanı tabanlı platform admin yetkisi, güvenli bootstrap, işletme/plan/feature flag yönetimi, audit ekranı ve production RLS doğrulaması hazır.                               |
| 5. İşletme operasyonları | Tamamlandı | CRM, otomatik müşteri profili, bildirim outbox'ı, aylık raporlama, tahsilat kayıtları ve doğrulanmış randevu değerlendirmeleri production RLS ile hazır.                          |
| 6. PWA                   | Tamamlandı | Manifest, service worker, kurulum istemi, offline uyarısı, güvenli cache sınırı, güncelleme deneyimi ve masaüstü/mobil/offline Playwright doğrulaması hazır.                      |
| 7. Gelişmiş özellikler   | Tamamlandı | Sadakat hesabı ve hareketleri, izinli hedef kitle kampanyaları, güvenli bildirim kuyruğu ve müşteri CSV dışa aktarımı production RLS ile hazır.                                   |
| 8. Production hazırlığı  | Tamamlandı | Public GitHub deposu, korumalı `main`, uygulama/veritabanı kalite kapıları, şifreli backup workflow'u, release runbook'ları ve doğrulanmış final Netlify production yayını hazır. |

## Çalışan

- Temel React/Vite/Tailwind mimarisi
- Responsive public ve işletme arayüzleri
- Supabase Auth session provider ve repository katmanı
- Korumalı rotalar ve tenant üyelik guard'ı
- Transactional işletme onboarding akışı
- Şube ve hizmet kataloğu yönetimi
- Şube/hizmet işlemlerinde rol ve özel izin kontrolleri
- Personel, hizmet ataması ve çalışma saati yönetimi
- İşletme rezervasyon kuralları, yayınlama ve QR/paylaşım araçları
- Public işletme profili ve rezervasyon seçimlerinde gerçek tenant kataloğu
- Personel çalışma saatlerinden çakışmasız slot üreten müsaitlik RPC'si
- Doğrulanmış müşteri için transaction tabanlı rezervasyon, iptal ve yeniden planlama
- İşletme randevu yaşam döngüsü ve müşteri randevuları ekranları
- Super Admin işletme, abonelik, feature flag ve audit yönetimi
- Tenant izoleli müşteri CRM'i, otomatik randevu profili, etiket ve ekip notları
- Bildirim outbox'ı, aylık operasyon raporu, tahsilat ve müşteri değerlendirmeleri
- Sadakat puanı hareketleri, etiket hedefli kampanya taslakları ve izinli müşteri kuyruğu
- İşletme müşterileri için tarayıcıdan çalışan CSV dışa aktarımı
- PWA kurulum, çevrimdışı durum ve yeni sürüm güncelleme deneyimi
- Multi-tenant/RBAC veritabanı temeli
- PWA build ve Netlify yapılandırması
- Durum makinesi unit testleri
- Public GitHub deposu, PR zorunluluğu ve başarılı `application`/`database` kontrolleri
- Haftalık şifreli veritabanı backup workflow'u ve checksum doğrulama aracı
- Netlify production yayını ve otomatik production health doğrulaması

## Sıradaki

1. GitHub Actions backup secret'larını tanımlayıp ilk şifreli artifact/restore provasını yapmak
2. Harici e-posta/SMS ve ödeme sağlayıcısı entegrasyonları
3. Gerçek cihaz PWA QA'sı ve ihtiyaç halinde Capacitor native paketleri

## Henüz geliştirilmedi

Harici ödeme/bildirim sağlayıcıları, gerçek cihaz PWA QA'sı, Capacitor native projeleri ve gelişmiş entegrasyonlar.

## Teknik borç ve yayın koşulları

| Öncelik | Borç | Kapatma ölçütü |
| --- | --- | --- |
| Yüksek | Yayındaki yorumlardan müşteri ve randevu kimliklerinin okunabilmesi | Anonim erişim yalnızca gerekli yorum alanlarına izin verir. Kimlik alanları için erişim reddi veritabanı testiyle doğrulanır. |
| Yüksek | Kayıt ve rezervasyonda KVKK aydınlatması | Veri sorumlusu rolleri ve veri envanteri netleşir. Aydınlatma, veri alınırken erişilebilir olur. Varsa mağaza beyanları aynı envanterle karşılaştırılır. |
| Yüksek | Hizmet sağlayıcı bölgeleri ve yurt dışı aktarımının doğrulanması | Supabase, Netlify, GitHub yedekleri ve e-posta için bölgeler, veri türleri, alt işleyenler, saklama ve KVKK m.9 dayanağı belgelenir. |
| Orta | Telif ve hukuka aykırı içerik başvuruları | Başvuru kanalı, inceleme ve yayından kaldırma kayıtları oluşturulur. 5651 kapsamı, BTK bildirim durumu ve trafik bilgisi saklama yükümlülüğü doğrulanır. |
| Orta | Ticari elektronik ileti | Gönderim açılmadan önce kanal bazlı izin kanıtı, uygulanabilir İYS akışı, gönderici bilgileri ve ret sonrası gönderim engeli doğrulanır. |
| Orta | Deneme ve ücretli abonelik koşulları | Deneme sonu davranışı kayıt öncesinde açıklanır. Ücretli akış açılırsa fiyat, yenileme, iptal, cayma ve ödeme onayı doğrulanır. |

Çalışan daveti ve kişisel çalışma saatleri için doğrulanmış hesap eşleştirmesi, veritabanında çalışan profiline bağlı yazma yetkisi ve iki ayrı çalışan hesabıyla izin testi gerekiyor.
