# Rencana Peningkatan Tema RSI Gondanglegi

Tujuan: wallpaper ini menjadi satu tema saja, RSI Gondanglegi, dengan kualitas visual sinematik dan identitas rumah sakit Islam yang kuat. 25 tema lain dihapus.

## 1. Kondisi sekarang

Dinilai dari tangkapan layar 1920×1080 (siang, senja, malam hujan) dan pembacaan kode.

**Sudah bagus, dipertahankan:** jam dan cuaca live, langit prosedural, papan nama neon hijau, pantulan jalan basah, lampu lalu lintas, ambulans, pejalan kaki, dan satpam.

| # | Masalah | Lokasi |
|---|---|---|
| 1 | Lampu malam kusam: jendela abu-abu rata, lantai dasar seperti tertutup kabut krem dengan tepi kabur | `emission()` di `shaders.ts`, `masks_b.png`, `glow.png` |
| 2 | Kendaraan dan orang bergaya kartun datar, tidak menyatu dengan foto | `sprites.ts` |
| 3 | Senja tanpa cahaya matahari yang terasa, awan tampak seperti sapuan kabur | `skyColor()`, `atmosphere.ts` |
| 4 | Bulan tampil sebagai cakram abu-abu di depan awan hujan | `skyColor()` |
| 5 | Widget bawaan menutupi papan nama dan sayap kiri gedung | posisi awal di `ipc.ts` dan `storage.rs` |
| 6 | Kucing duduk di tengah jalan raya | `PetCat.svelte`, `catZoneYPercent` |
| 7 | Foto 1659×948 terlihat lembut di layar Full HD ke atas | `photo.webp` |
| 8 | Saat Ramadhan dan Tahun Baru, tema RSI diganti tema lain | `seasonal.rs`, `hijri.ts` |

## 2. Arah visual

- **Siang:** jernih dan segar, bayangan awan bergerak pelan di fasad.
- **Senja:** momen paling indah. Cahaya emas dari satu sisi, langit jingga ke ungu, lampu menyala satu per satu.
- **Malam:** langit biru tua, jendela kuning hangat, papan nama hijau sebagai pusat perhatian.
- **Hujan:** aspal mengilap memantulkan papan nama dan lampu kendaraan.
- **Warna widget:** hijau logo, putih, dan aksen oranye gedung.

## 3. Tahapan

### Tahap 1: Hapus tema lain (SELESAI, 24 Desember 2026)
- Sisakan `rsi_gondanglegi` di `themes.ts`. Hapus gambar tema lain di `ThemeScene.svelte` dan pemilih tema di `DockPanel.svelte`.
- Jadikan RSI tema bawaan di `ipc.ts` dan `storage.rs`. Pengaturan lama yang menunjuk tema terhapus dialihkan ke RSI, tanpa menyentuh to-do, catatan, jurnal, dan agenda.
- Hapus dropdown tema di `LivelyProperties.json` beserta penanganan `themeId` di `App.svelte`.
- Ubah `seasonal.rs` dan `hijri.ts`: musim tidak lagi mengganti tema, hanya mengirim status musim. Perbarui tesnya.
- Hapus partikel yang tidak dipakai lagi.

**Selesai jika:** hanya RSI yang tampil, data lama tetap ada, `npm run check`, `npm run build`, dan `cargo test` lolos.

### Tahap 2: Cahaya dan langit (SELESAI, 24 Desember 2026)
- Buat ulang masker jendela dan lantai dasar dengan tepi tajam. Jendela mendapat kedalaman: lampu plafon, tirai, dan siluet orang sesekali.
- Lampu hangat yang jenuh, bloom halus pada papan nama, lampu kanopi, dan lampu kendaraan.
- Senja: arah cahaya matahari pada fasad, tepi awan menyala, berkas cahaya lembut.
- Awan lebih bervolume. Bulan tertutup awan saat mendung atau hujan.
- Color grading berbeda untuk pagi, siang, sore, senja, dan malam.

**Selesai jika:** enam kondisi (pagi, siang, senja, malam cerah, malam hujan, kabut) dibandingkan sebelum dan sesudah, dan masalah 1, 3, 4 hilang.

### Tahap 3: Kendaraan, orang, dan kehidupan (SELESAI, 24 Desember 2026)
- Gambar ulang kendaraan: gradasi bodi, pantulan langit di kaca, bayangan kontak, proporsi motor yang benar.
- Ambulans RSI Gondanglegi, digambar mengikuti foto unit aslinya.
- Orang dengan proporsi dan bayangan lebih alami, termasuk perawat dan dokter.
- Daun pohon bergoyang, burung melintas pagi dan sore, pintu kaca otomatis terbuka.
- Kucing pindah ke trotoar atau tembok taman.

**Selesai jika:** objek tidak lagi tampak seperti tempelan di atas foto, dan kucing tidak berada di jalan.

### Tahap 4: Widget dan tata letak (SELESAI, 24 Desember 2026)
- Tata letak bawaan yang membiarkan papan nama dan pintu utama terlihat: jam di kiri atas, agenda di kanan, widget lain diciutkan. Posisi yang sudah diatur pengguna tidak diubah.
- Widget kaca tipis dengan warna RSI dan logo kecil.
- Mode Tenang: satu klik menyembunyikan semua widget.
- **Widget jadwal salat Gondanglegi** dengan hitung mundur, dihitung lokal tanpa internet, plus koreksi menit agar cocok dengan jadwal resmi.

**Selesai jika:** papan nama terlihat utuh pada 1366×768, 1920×1080, dan 2560×1440, dan jadwal salat cocok dengan jadwal Kemenag.

### Tahap 5: Suasana musiman di gedung RSI (SELESAI, 24 Desember 2026)
- **Tahun Baru (31 Des sampai 2 Jan), SELESAI 24 Desember 2026:** kembang api di atas gedung yang terpantul di jalan.
- **Ramadhan:** lentera di kanopi, lampu hias, bulan sabit.
- **Idul Fitri dan Idul Adha:** ornamen ketupat dan ucapan.
- **17 Agustus:** umbul-umbul merah putih, terpasang sepanjang Agustus.
- **HUT RSI Gondanglegi (14 September, ke-42 pada 2027):** angka HUT menyala, balon, bendera hias, spanduk, dan kembang api malam. Terpasang 7 sampai 21 September.
- **Hari Kesehatan Nasional (12 November):** pencahayaan dan ucapan khusus.

Tanggal Hijriah dihitung perkiraan dan bisa dikoreksi ±2 hari di panel Suasana.

**Selesai jika:** tiap suasana bisa dipratinjau manual dan aktif otomatis sesuai tanggal.

### Tahap 6: Ketajaman, performa, dan rilis (selesai, kecuali foto)
- **Menunggu RSI:** foto asli resolusi lebih tinggi. Foto tidak dibesarkan otomatis karena bisa mengubah detail bangunan.
- Pilihan kualitas di panel Suasana dan di Lively: Hemat (20 fps, 1,2 MP), Seimbang (30 fps, 2 MP, bawaan), Tinggi (60 fps, 4 MP).
- Animasi berhenti saat aplikasi lain layar penuh atau dimaksimalkan, dan jalan lagi begitu wallpaper terlihat.
- Hasil ukur (Intel UHD 730, 1080p): waktu gambar per frame Seimbang 11 ms siang dan 15 ms malam hujan, sama dengan versi sebelumnya; Hemat 7 dan 9 ms. Saat jeda GPU 0% dan CPU 0,4%. Memori aplikasi sekitar 470 MB.
- Pratinjau baru, paket Lively, dan installer Windows versi 0.2.2 dengan pilihan menyala otomatis bersama Windows (`npx tauri build`, hasil di `src-tauri/target/release/bundle`).

## 4. Prioritas

1. **Wajib:** Tahap 1 dan 2.
2. **Sangat disarankan:** Tahap 3 dan 4.
3. **Pembeda:** Tahap 5. Tahun Baru dikerjakan lebih dulu karena tanggalnya paling dekat.
4. **Penutup:** Tahap 6.

## 5. Yang sengaja tidak dimasukkan

- Data pasien, antrean, atau jadwal dokter dari sistem rumah sakit, karena layar desktop mudah terlihat orang lain.
- Model 3D penuh gedung: jauh lebih berat, dan hasilnya belum tentu lebih mirip aslinya daripada foto.

## 6. Yang dibutuhkan dari RSI

- Foto gedung asli minimal 3840 px, bila ada, dengan sudut yang sama.
- Logo versi vektor (SVG, AI, atau PDF), bila ada.
- Foto ambulans RSI sebagai acuan gambar (sudah diterima).

Semua tahap bisa dimulai tanpa bahan ini.
