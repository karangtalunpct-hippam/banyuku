# HIPPAM Tirta Kencana — Deploy Netlify

Dashboard anggota, petugas pencatat meter (Admin 2/3), dan bendahara (Admin 1)
HIPPAM Tirta Kencana, Dusun Karangtalun, Desa Gedompol, Donorojo. Hasil
konversi dari template Blogger (HIPPAM-38.xml), sudah dibersihkan dari skrip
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

## Yang perlu dicek setelah deploy

- Backend tetap dua Google Apps Script terpisah (GAS1 untuk anggota, GAS2
  untuk admin/petugas/bendahara) yang mengarah ke satu spreadsheet Google
  Sheets yang sama — URL keduanya diisi lewat layar "Pengaturan URL" saat
  pertama kali membuka situs (tersimpan di `localStorage` browser).
- Gambar `og:image` menunjuk ke file PNG yang di-hosting di GitHub
  (`ikon_hippam.png`) — pastikan file itu tetap ada/publik di repo yang sama.
- Tidak ada nomor telepon/WA yang ditanam langsung di `app.js`; semua nomor
  WA admin diambil dari sheet `UserAdmin` setelah login, demi privasi saat
  halaman dibuka lewat "View Source" sebelum login.
