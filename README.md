# HIPPAM Tirta Kencana - Deploy 44 (Netlify)

Situs statis ini dibuat dari template Blogger `HIPPAM-44.xml`, sudah bersih dari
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

## Yang baru di deploy-44 (dibanding deploy-43)
- Menu Akun (anggota): bagian "Hubungi CS / FAQ" kini punya kotak tersendiri (latar putih, border, sudut melengkung, bayangan) yang konsisten dengan Kartu Anggota/Tarif Air/Keamanan Akun.
- Memperbaiki bug tampilan desktop: ikon Hubungi CS/FAQ sebelumnya terlihat meluap dan kotaknya menyatu dengan kotak menu Keluar di bawahnya - sekarang terpisah rapi, berlaku untuk mode HP maupun desktop.
