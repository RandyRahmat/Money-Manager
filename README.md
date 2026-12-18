<div align="center">
  <img src="./assets/icon.png" alt="Money Manager Logo" width="108" height="108" />

  # Money Manager

  **Aplikasi pencatat keuangan pribadi yang cepat, privat, dan 100% offline — bantu kamu mengontrol arus kas harian tanpa ribet.**

  ![Version](https://img.shields.io/badge/version-0.9.0-4F46E5?style=for-the-badge)
  ![Expo](https://img.shields.io/badge/Expo-~58.1-000020?style=for-the-badge&logo=expo&logoColor=white)
  ![React Native](https://img.shields.io/badge/React_Native-0.88-61DAFB?style=for-the-badge&logo=react&logoColor=black)
  ![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
  ![License](https://img.shields.io/badge/License-MIT-16A34A?style=for-the-badge)
</div>

---

<div align="center">
  <img src="https://i.postimg.cc/HxfLD7TT/iphone-showcase.png" alt="Pratinjau Antarmuka Money Manager pada iPhone" width="100%" />
  <p><em>Tampilan antarmuka Money Manager: Ringkasan Saldo, Catat Transaksi dengan Kalkulator Kustom, dan Laporan Kategori.</em></p>
</div>

---

## Kenapa Memilih Money Manager?

Mengelola uang harian sering gagal bukan karena tidak ada niat, tapi karena aplikasinya lambat, terlalu rumit, atau mewajibkan login. **Money Manager** dirancang untuk membuat pencatatan keuangan terasa ringan, instan, dan sepenuhnya berada di kendalimu:

- **100% Offline & Privat:** Seluruh transaksi, dompet, anggaran, dan preferensi tersimpan lokal di perangkatmu — tanpa akun, tanpa server pihak ketiga, dan tanpa pelacakan.
- **Catat dalam Hitungan Detik:** Alur pencatatan bertahap (**Nominal → Kategori → Dompet**) dengan keypad kalkulator kustom (`+`, `-`, `×`, `÷`, `=`, `00`, `000`) serta tombol pintasan dari panel notifikasi Android.
- **Mengikuti Siklus Gajianmu:** Tanggal awal periode bulanan bisa diatur bebas (`1–31`), bukan terpaku pada tanggal `1`.
- **Analisis Fleksibel:** Lihat laporan berdasarkan **Harian**, **Mingguan**, **Bulanan**, **Tahunan**, **Periode Kustom**, atau **Semua Waktu** dalam format **Grafik Donut** maupun **Kalender Harian**.

---

## Fitur Utama

### 1. Ringkasan Keuangan (*Dashboard*) & Navigasi Gestur
- **Kartu Ringkasan Interaktif:** Memantau **Total Saldo**, **Pemasukan Bulan Ini**, **Pengeluaran Bulan Ini** (ketuk untuk langsung membuka laporan bulanan terkait), dan **Pengeluaran Hari Ini**.
- **Rata-Rata Pengeluaran Harian Pintar:** Pada periode pertama sejak instalasi dihitung mulai dari hari pertama pemakaian agar angka harian tetap realistis sebelum reset siklus berikutnya, serta bisa diganti antara **Bulan ini**, **7 hari terakhir**, **Setahun terakhir**, atau **Selamanya** (lengkap dengan perbandingan tren periode lalu).
- **Navigasi Geser Antar Halaman & Scroll-to-Top:** Pindah mulus antar tab **Ringkasan**, **Transaksi**, dan **Laporan** lewat gestur geser horizontal maupun navigasi bawah, ketuk ulang tab aktif untuk kembali ke atas dengan umpan balik getar halus, serta dukungan tarik ke bawah untuk menutup modal form.
- **Panduan Awal & Mode Privasi:** Pengingat ringkas untuk mengisi saldo awal dompet bagi pengguna baru, serta tombol mata untuk menyembunyikan nominal di Ringkasan dan Laporan.

### 2. Pencatatan Transaksi Bertahap & Kalkulator Kustom
- **Alur Dipandu & Panel Seragam:** Mengisi transaksi baru berjalan bertahap (**Nominal → Kategori → Dompet**) dengan panel bawah bertinggi seragam agar tampilan tetap stabil tanpa lompat-lompat.
- **Kalkulator Nominal Terintegrasi:** Hitung total belanja langsung di aplikasi menggunakan keypad kalkulator bawaan (`+`, `-`, `×`, `÷`, `=`, `00`, `000`) — juga digunakan pada Anggaran Bulanan, Saldo Awal Dompet, Penyesuaian Saldo, dan Template Rutin.
- **Pengeluaran, Pemasukan & Transfer Antar Dompet:** Mendukung transfer dua dompet dengan kartu asal/tujuan simetris dan validasi saldo sumber.
- **Sub-Kategori Opsional, Catat Lagi & Saran Otomatis:** Dukungan sub-kategori dapat dinyalakan atau dimatikan secara terpisah untuk **Pengeluaran** dan **Pemasukan** di Kelola Kategori; tersedia tombol **Catat Lagi** saat edit transaksi untuk duplikasi cepat ke hari ini serta saran otomatis dari riwayat catatan.
- **Geser Kartu Transaksi (Opsional):** Dapat diaktifkan melalui Pengaturan untuk edit cepat atau hapus transaksi langsung dengan menggeser item ke kiri.

### 3. Laporan Visual: Grafik & Kalender
- **6 Rentang Waktu:** **Harian**, **Mingguan**, **Bulanan** *(mengikuti siklus awal gajian)*, **Tahunan**, **Periode** *(rentang tanggal kustom)*, dan **Semua Waktu**.
- **2 Mode Tampilan:** Beralih kapan saja antara tampilan **Grafik** (*Donut Chart + Rincian per Kategori & Sub-Kategori*) dan **Kalender** (*ringkasan arus kas harian langsung di kalender*).

### 4. Multi-Dompet, Penyesuaian Saldo, Kategori, Anggaran & Rutin
- **Multi-Dompet & Sesuaikan Saldo Cepat:** Tambah, ubah, urutkan dengan *drag-and-drop*, dan gunakan fitur **Sesuaikan Saldo** pada dompet untuk menyamakan saldo aktual (otomatis mencatat selisih sebagai transaksi penyesuaian hari ini atau langsung memperbarui saldo awal).
- **Kategori Default Lengkap & Fleksibel:** Sudah dilengkapi kategori keseharian siap pakai (Makan & Minum, Transportasi, Belanja, Kesehatan, Hiburan, Pendidikan, Tagihan, Sosial, dan lainnya), dapat diubah termasuk mengganti jenis kategorinya serta disusun ulang dengan *drag-and-drop*.
- **Anggaran Bulanan:** Pasang batas pengeluaran per kategori dengan kalkulator kustom, pantau progresnya lewat bilah indikator di Ringkasan & Laporan, serta lihat proyeksi sisa anggaran langsung saat mencatat transaksi.
- **Template Rutin:** Otomatis mencatat gaji atau tagihan bulanan (internet, kos, listrik, dll.) saat tanggal jatuh tempo tiba.

### 5. Pengingat & Notifikasi Shortcut Pintar
- **Pengingat Catat Harian:** Jadwalkan notifikasi harian dengan input jam manual format 24 jam (default `21:00`).
- **Notifikasi Shortcut Selalu Ada (Android):** Akses cepat tombol `+ Tambah` langsung dari panel notifikasi dengan pratinjau ringkas, warna tombol otomatis mengikuti **Warna Aksen**, dan teks kustom dengan variabel dinamis:
  - `{pengeluaran}` — Pengeluaran hari ini
  - `{pemasukan}` — Pemasukan hari ini
  - `{tanggal}` — Tanggal hari ini
  - `{saldo}` — Total saldo seluruh dompet
  - `{pengeluaran_bulan}` — Pengeluaran periode bulan ini

### 6. Keamanan, Tema, & Backup Data
- **Kunci Aplikasi:** Perlindungan **PIN 6 digit** (disimpan terenkripsi via `expo-secure-store`) dan dukungan **Biometrik** (Sidik Jari / Face ID).
- **Personalisasi Tampilan:** 3 mode tema (**Terang**, **Gelap**, **OLED**) dan **8 palet warna aksen** (default **Indigo**).
- **Ekspor & Pulihkan:** Backup penuh dalam format `.json` dan ekspor laporan transaksi ke `.csv` yang siap dibuka di Excel atau Google Sheets.

## Lisensi

Proyek ini dirilis di bawah lisensi [MIT](./LICENSE).
