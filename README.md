# HIPPAM Tirta Kencana — Deploy Netlify

Dashboard anggota, petugas pencatat meter (Admin 2/3), dan bendahara (Admin 1)
HIPPAM Tirta Kencana, Dusun Karangtalun, Desa Gedompol, Donorojo. Hasil
konversi dari template Blogger (HIPPAM-40.xml), sudah dibersihkan dari skrip
`b:skin`/`b:widget`/CDATA khusus Blogger — murni HTML + CSS + JS biasa.

## Isi folder

- `index.html` — struktur halaman
- `style.css` — seluruh gaya (dipisah dari `index.html`)
- `app.js` — seluruh logika aplikasi (login, dashboard anggota, pencatatan
  meter, bendahara, pengaturan, dsb.)
- `netlify.toml` — konfigurasi build & header keamanan dasar untuk Netlify

## Cara deploy via GitHub + Netlify

1. Commit ketiga file di atas (`index.html`, `style.css`, `app.js`) beserta
   `netlify.toml` ke repository GitHub Anda.
2. Di Netlify: **Add new site → Import an existing project → GitHub**, pilih
   repository ini.
3. Build command: kosongkan. Publish directory: `.` (root repo, atau
   sesuaikan bila file-file ini diletakkan di subfolder).
4. Deploy. Tidak perlu proses build apa pun — situs statis murni.

## Yang baru di versi ini (dibanding deploy-38)

- Tab Struk & Rekap anggota: pilihan tahun kini dibatasi otomatis ke tahun
  berjalan dan 1 tahun sebelumnya (bergeser otomatis tiap pergantian tahun).
- Admin 1 › Pembayaran: selain "Tandai Lunas", kini ada opsi "Simpan
  Cicilan" (entri nominal pembayaran sebagian).
- Admin 1 › Pembayaran: tab baru "Laporan Tunggakan" (rekap tunggakan semua
  anggota, bisa difilter per area, cetak & export).
- Tab Status anggota: tabel rincian per bulan dirapikan (label "bulan ini"
  pindah ke kolom Status, progress bar pembayaran lebih jelas), dan
  keterangan "Apa arti status?" dipindah ke bawah tabel.
- Header dashboard anggota & petugas: ikon tetes air di posisi logo utama
  dihapus (menunggu logo resmi); di tampilan HP, nama "HIPPAM TIRTA KENCANA"
  tetap muncul (ukuran kecil) sebagai gantinya.

## Yang perlu dicek setelah deploy

- Backend tetap dua Google Apps Script terpisah (GAS1 untuk anggota, GAS2
  untuk admin/petugas/bendahara) yang mengarah ke satu spreadsheet Google
  Sheets yang sama.
- Gambar `og:image` menunjuk ke file PNG yang di-hosting di GitHub
  (`ikon_hippam.png`) — pastikan file itu tetap ada/publik di repo yang sama.
- Tidak ada nomor telepon/WA yang ditanam langsung di `app.js`; semua nomor
  WA admin diambil dari sheet `UserAdmin` setelah login, demi privasi saat
  halaman dibuka lewat "View Source" sebelum login.
