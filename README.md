# HIPPAM Tirta Kencana

Portal anggota, pencatat meter (Admin 2/3), dan bendahara (Admin 1). Berkas statis: `index.html` (struktur), `style.css` (tampilan), `app.js` (logika).

## Deploy ke Netlify lewat GitHub
1. Buat repositori GitHub, lalu unggah `index.html`, `style.css`, `app.js`, `netlify.toml`, dan `README.md` ke cabang `main`.
2. Di Netlify: Add new site, Import an existing project, GitHub, pilih repositori ini.
3. Build command dikosongkan; Publish directory: `.` (sudah diatur di `netlify.toml`). Klik Deploy.
4. Setiap commit baru ke `main` otomatis dipublikasikan ulang.

Data dibaca dari Google Apps Script. URL-nya ada di awal `app.js`
(`URL_BASE_ANGGOTA`, `URL_ADMIN23`, `URL_ADMIN1`, `URL_PW_ADMIN123`).
