# HIPPAM Tirta Kencana - Deploy 53 (Netlify)

Situs statis ini dibuat dari template Blogger `HIPPAM-53.xml`, sudah bersih dari
skrip/markup khusus Blogger (`b:skin`, `b:widget`, `b:section`, `CDATA`, `expr:`).
Tidak ada ketergantungan ke Blogger sama sekali - murni HTML + CSS + JS.

## Isi folder
- `index.html` - halaman tunggal (portal masuk, dashboard anggota, dashboard admin 2/3 - semua tab di-load sekaligus, ditampilkan/disembunyikan lewat JS)
- `style.css` - seluruh gaya (diekstrak dari `<b:skin>`)
- `app.js` - seluruh logika aplikasi (login, GAS, cetak struk/rekap/kartu, dll)
- `netlify.toml` - konfigurasi publish + header keamanan dasar
- Pustaka eksternal dimuat lewat CDN: QRCodeJS (kartu anggota & verifikasi struk) dan html2canvas (unduh kartu/struk sebagai gambar)

## Cara deploy ke Netlify lewat GitHub
1. Push folder ini (isinya, bukan folder pembungkusnya) ke root sebuah repo GitHub.
2. Di Netlify: "Add new site" -> "Import an existing project" -> pilih repo tsb.
3. Build command: kosongkan. Publish directory: `.` (root).
4. Deploy. Tidak perlu proses build apa pun, semua file sudah statis.

## Yang baru di deploy-53 (dibanding deploy-44)
- Menu Status anggota: kartu besar merinci tunggakan per tahun; tab Belum Lunas dikelompokkan per tahun, tab Semua memuat rincian dan rekap; pemilih tab berbentuk kontrol segmen; tahun yang diakumulasi (2025) diatur di `TAHUN_AKUMULASI`.
- Dashboard Admin 1: kartu Total Tunggakan = tahun lalu + tahun berjalan, dengan rincian per tahun.
- Admin 2/3: menu HP berlabel Catat - Rekap - Profil; tahun tampil di pilihan bulan dan header; peringatan "dibuka tanggal 15"; spanduk peralihan tahun; judul cetak memakai tahun sheet.
- Pembersihan kode tak terpakai (popover Bantuan, konstanta dan CSS sisa).
- Pasangan GAS: GAS2-39 (peralihan ke sheet tahun depan mulai 15 Desember).
- Anti-cache: `style.css?v=53` dan `app.js?v=53` di index.html, serta Cache-Control `must-revalidate` di netlify.toml, supaya browser tidak memakai app.js lama dengan index.html baru. Naikkan angka v setiap deploy.
