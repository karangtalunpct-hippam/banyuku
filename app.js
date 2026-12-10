
/* =====================================================================
   BAGIAN A : PENGATURAN
   Semua data anggota, akun, dan BKU diambil dari server (Google Apps Script).
   Tidak ada data contoh atau sandi yang tertanam di file ini.
   ===================================================================== */
const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
/* Tarif air per m³ menurut awalan ID anggota (dicocokkan dari atas ke bawah) */
const TARIF_KELOMPOK = [
  { awalan:/^(JBK|JBE)/i, tarif:5000 },   // Jlubang JBK & JBE (dicatat Admin 3)
  { awalan:/^JBM/i,       tarif:3000 }    // Jlubang JBM       (dicatat Admin 3)
];
const TARIF_REGULER = 4000;               // ID selain JBK/JBE/JBM (dicatat Admin 2)
const tarifUntuk = id => { const k = TARIF_KELOMPOK.find(x => x.awalan.test(String(id || ''))); return k ? k.tarif : TARIF_REGULER; };
const DENDA = 0;      // denda keterlambatan per bulan (contoh: 0, atur bila ada aturan)
const ADMIN = 0;          // biaya admin bila ada pemakaian (contoh, sesuaikan)
let ALAMAT_KOP = 'Dusun Karangtalun, Desa Gedompol, Kec. Donorojo', ALAMAT_KUSTOM = false, NAMA_BENDAHARA = '';   // dapat diubah Admin 1 lewat menu Pengaturan
const HOTLINE_WA = '';                   // cadangan terakhir bila WA Bendahara belum diisi - SENGAJA DIKOSONGKAN, jangan isi nomor asli di sini (demi privasi, nomor hanya boleh ada di sheet UserAdmin, bukan di kode/template yang bisa dibaca lewat "view source")
let WA_ADMIN1 = HOTLINE_WA;              // nomor WhatsApp Bendahara (Admin 1), tampil sebagai Hotline di struk - diisi dari sheet UserAdmin saat memuat pengaturan
let WA_ADMIN2 = '';                      // nomor WhatsApp Admin 2 - diisi dari sheet UserAdmin saat memuat pengaturan
let WA_ADMIN3 = '';                      // nomor WhatsApp Admin 3 - diisi dari sheet UserAdmin saat memuat pengaturan
const PER_HALAMAN = 38;   // 1 halaman = 38 baris, mengikuti buku kontrol (kuarto kecil 38 baris)
/* ===== Daftar pilihan KETERANGAN transaksi BKU (silakan ubah, tambah, atau hapus baris) =====
   ket = teks yang muncul pada pilihan;  kat = kategori yang otomatis terpilih:
   Air | Operasional | Lainnya | Saldo Awal.  Daftar pemasukan dan pengeluaran dipisah.
   Contoh isi di bawah hanyalah contoh. Jangan lupa koma di akhir tiap baris kecuali baris terakhir. */
const KET_PEMASUKAN = [
  { ket:'Setoran iuran air Karangtalun',                 kat:'Air' },
  { ket:'Setoran iuran air Jlubang',               kat:'Air' },
  { ket:'Biaya pemasangan sambungan baru',   kat:'Lainnya' },
  { ket:'Denda keterlambatan',               kat:'Lainnya' },
  { ket:'Bantuan / hibah',                   kat:'Lainnya' },
  { ket:'Bunga bank',                        kat:'Lainnya' },
  { ket:'Saldo awal',                        kat:'Saldo Awal' }
];
const KET_PENGELUARAN = [
  { ket:'Pembayaran listrik pompa air',                     kat:'Operasional' },
  { ket:'Honor Pengurus HIPPAM',            kat:'Operasional' },
  { ket:'Perbaikan pipa / kebocoran',        kat:'Operasional' },
  { ket:'Pembelian bahan / sparepart pipa',       kat:'Operasional' },
  { ket:'Pembelian ATK / cetak struk',       kat:'Operasional' },
  { ket:'Rapat / konsumsi',                  kat:'Lainnya' },
  { ket:'Sumbangan ',              kat:'Lainnya' }
];
const bulanBerjalan = new Date().getMonth();
/* Pengontrolan meter dilakukan di akhir bulan untuk tagihan bulan berikutnya (dirilis tanggal 1).
   Mulai tanggal ini, pilihan bulan awal di halaman pencatat otomatis bulan depan. Isi 32 untuk menonaktifkan. */
const HARI_CATAT_BULAN_DEPAN = 25;
let tahunCatat = new Date().getFullYear();     // tahun sheet DataPetugas yang dipakai (server memilih; akhir Desember bisa tahun depan)
const bulanCatatAwal = () => { const d = new Date(); if (tahunCatat > d.getFullYear()) return 0; return (d.getDate() >= HARI_CATAT_BULAN_DEPAN && d.getMonth() < 11) ? d.getMonth() + 1 : d.getMonth(); };

// Pembagian tugas pencatat
const AWAL_JLUBANG = /^(JBK|JBE|JBM)/i;
const PETUGAS = {
  2: { nama:'Admin 2', wilayah:'DUSUN KARANGTALUN', pendek:'Karangtalun', area:'kontrol meter air di lingkungan Karangtalun', cocok: id => !AWAL_JLUBANG.test(id) },
  3: { nama:'Admin 3', wilayah:'AREA JLUBANG', pendek:'Jlubang', area:'kontrol meter air di lingkungan Jlubang', cocok: id => AWAL_JLUBANG.test(id) }
};

// Data anggota (diisi dari server setelah login): { id, nama, awalJan, akhir:[12], rp:[12], dibayar:[12] }
let ANGGOTA_SEMUA = [];
let kredAdmin = null;     // { user, sandi } admin yang sedang login (hanya di memori, hilang saat keluar/refresh)

/*====================================================================
   KONFIGURASI SERVER (Google Apps Script Web App)
   Isi dengan URL Web App (akhiran /exec) hasil Terapkan > Deployment baru di Apps Script.
   ===================================================================== */
URL_BASE_ANGGOTA = 'https://script.google.com/macros/s/AKfycbwO5Dwego9RRSbSauuDocP3eRupgxYx6Pb3QMJfVwyzsbBzLIp3wPM7iKgNFkUmC9zIJw/exec';   // login anggota (action login_warga), ganti password (action ganti_password)
const URL_ADMIN = 'https://script.google.com/macros/s/AKfycbwfd4iLdd3edKPWfpPdZuafjw-Ulh5WOx1QTXrT6MfOBuFdsb2V1_FWFEhwlxA0kXlaKA/exec';
const URL_ADMIN23 = URL_ADMIN, URL_ADMIN1 = URL_ADMIN, URL_PW_ADMIN123 = URL_ADMIN;
/* Alamat situs untuk tautan di QR struk (halaman verifikasi). Kosong = alamat situs yang sedang dibuka anggota.
   Isi alamat tetap (mis. 'https://hippam-tirtakencana.netlify.app/') agar QR pada struk lama tetap berlaku. */
const URL_VERIFIKASI = '';

// Memanggil GAS lewat GET + parameter. Mengembalikan null bila URL kosong.
async function panggilGAS(url, data){
  if (!url) return null;
  const q = Object.keys(data).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(data[k])).join('\u0026');
  url = String(url).trim();
  let r;
  try{ r = await fetch(url + (url.indexOf('?') >= 0 ? '\u0026' : '?') + q, { method:'GET' }); }
  catch(e){ throw new Error('Tidak bisa menjangkau URL GAS. Pastikan URL berakhiran /exec dan akses deployment = Siapa saja.'); }
  if (!r.ok) throw new Error('Server GAS membalas HTTP ' + r.status + '. Periksa URL deployment.');
  const t = await r.text();
  try{ return JSON.parse(t); }
  catch(e){ throw new Error('Jawaban server bukan JSON (biasanya deployment belum diset Siapa saja, atau script belum diizinkan).'); }
}
const sukesGAS = r => !!r && (r.ok === true || r.success === true || r.sukses === true ||
  r.status === 'ok' || r.status === 'success' || r.status === 'sukses');

// Menambahkan user & password admin pada panggilan yang butuh login admin
const tambahKred = d => Object.assign({}, d, kredAdmin ? { user:kredAdmin.user, password:kredAdmin.sandi } : {});

// Ubah 1 anggota dari respons GAS (DataAnggota) ke format yang dipakai template
/* 'yyyy-mm-dd' -> '20 Nov 2026' (panjang = true: '20 November 2026') */
function tglBayarTeks(iso, panjang){
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const n = BULAN[Number(iso.slice(5, 7)) - 1] || '';
  return Number(iso.slice(8, 10)) + ' ' + (panjang ? n : n.slice(0, 3)) + ' ' + iso.slice(0, 4);
}
/* tanggal hari ini (jam perangkat) dalam bentuk yyyy-mm-dd */
function hariIni(){
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function adaptAnggota(g){
  const b = g.bulan || [];
  const ada = x => x.label === 'lunas' || x.label === 'kurang' || x.label === 'belum_bayar';
  const tagih = b.map(x => ada(x) ? (Number(x.rp) || 0) : 0);                       // bulan 0 / belum ada tagihan => 0
  const dibayar = b.map((x, i) => ada(x) ? Math.min(Number(x.dibayar) || 0, tagih[i]) : 0);   // dihitung server
  return { id:g.id, nama:g.nama, awalJan:(b[0] && b[0].awal != null) ? b[0].awal : 0,
           awalBulan:b.map(x => x.awal == null ? null : x.awal),      // stan awal apa adanya dari sheet
           statusRaw:b.map(x => (x.status === undefined || x.status === null) ? '' : x.status), label:b.map(x => x.label),   // isi sel status (untuk validasi bendahara)
           akhir:b.map(x => x.akhir === undefined ? null : x.akhir), rp:tagih, dibayar,
           tgl:b.map(x => x.tgl ? String(x.tgl).slice(0, 10) : '') };          // tanggal pelunasan dari sheet LogBayar
}
// Ubah 1 baris dari respons GAS (DataPetugas / stan_list)
function adaptStan(g){
  return { id:g.id, nama:g.nama, awalJan:(g.awal && g.awal[0] != null) ? g.awal[0] : 0,
           awalBulan:(g.awal || []).map(v => v == null ? null : v),   // stan awal apa adanya dari sheet (read-only)
           akhir:(g.akhir || []).map(v => v === undefined ? null : v), rp:[], dibayar:Array(12).fill(0) };
}

/* ---------- Fungsi bantu umum ---------- */
const rp  = n => 'Rp ' + Number(n).toLocaleString('id-ID');
const K_AMP = String.fromCharCode(38);   // karakter dan, dibuat lewat kode agar aman di Blogger
const PETA_ESC = { '<':K_AMP + 'lt;', '>':K_AMP + 'gt;', '"':K_AMP + 'quot;', "'":K_AMP + '#39;' };
const esc = s => String(s).split(K_AMP).join(K_AMP + 'amp;').replace(/[<>"']/g, c => PETA_ESC[c]);

/* =====================================================================
   BAGIAN B : NAVIGASI LAYAR, LOGIN, LOGOUT
   ===================================================================== */
/* Tombol mata (tampil/sembunyikan) untuk semua kolom password */
function pasangMataSandi(){
  document.querySelectorAll('input[type=password]').forEach(function(inp){
    if (inp.parentNode.classList.contains('kolom-sandi')) return;
    const bungkus = document.createElement('span');
    bungkus.className = 'kolom-sandi';
    inp.parentNode.insertBefore(bungkus, inp);
    bungkus.appendChild(inp);
    inp.classList.add('in-sandi');
    const tb = document.createElement('button');
    tb.type = 'button';
    tb.className = 'mata-sandi';
    tb.setAttribute('aria-label', 'Tampilkan password');
    tb.setAttribute('aria-pressed', 'false');
    tb.textContent = 'Lihat';
    tb.addEventListener('click', function(){
      const tampil = inp.type === 'password';
      inp.type = tampil ? 'text' : 'password';
      tb.classList.toggle('buka', tampil);
      tb.textContent = tampil ? 'Tutup' : 'Lihat';
      tb.setAttribute('aria-pressed', tampil ? 'true' : 'false');
      tb.setAttribute('aria-label', tampil ? 'Sembunyikan password' : 'Tampilkan password');
      inp.focus();
    });
    bungkus.appendChild(tb);
  });
}
function sembunyikanSandi(){
  document.querySelectorAll('.kolom-sandi input').forEach(function(i){ i.type = 'password'; });
  document.querySelectorAll('.mata-sandi').forEach(function(b){
    b.classList.remove('buka');
    b.textContent = 'Lihat';
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', 'Tampilkan password');
  });
}
pasangMataSandi();

let sudahPanas = false;
function pemanasanServer(){      // bangunkan GAS lebih dulu agar login tidak menunggu cold start
  if (sudahPanas) return; sudahPanas = true;
  [URL_PW_ADMIN123, URL_BASE_ANGGOTA, URL_ADMIN1].forEach(u => { if (u) fetch(String(u).trim() + '?action=ping', { mode:'no-cors' }).catch(() => {}); });
}
function pindahLayar(id){
  if (id === 'v-admin') pemanasanServer();
  tutupInfo();
  sembunyikanSandi();
  tutupBantuan();
  document.querySelectorAll('.layar').forEach(l => l.classList.remove('aktif'));
  document.getElementById(id).classList.add('aktif');
  document.body.dataset.layar = id;
  document.querySelectorAll('.pesan-login').forEach(p => p.textContent = '');
  document.querySelectorAll('form.kartu').forEach(f => f.reset());
  window.scrollTo(0, 0);
}

const JUDUL_TAB_HP = { status:'Status Pembayaran', struk:'Struk', rekap:'Rekap', akun:'Akun' };
function aktifkanTab(layarId, tab){
  document.querySelectorAll(`#${layarId} .menu button`).forEach(b => b.classList.toggle('aktif', b.dataset.tab === tab));
  document.querySelectorAll(`#${layarId} .tab`).forEach(t => t.classList.toggle('aktif', t.dataset.tab === tab));
  document.getElementById(layarId).dataset.tabAktif = tab;
  if (layarId === 'v-dash'){
    const jt = document.getElementById('hdr-judul-tab');
    if (jt) jt.textContent = JUDUL_TAB_HP[tab] || '';
    if (tab === 'pemakaian') animasiPemakaian();
  }
}
document.querySelectorAll('.menu').forEach(menu => {
  menu.addEventListener('click', e => {
    const tombol = e.target.closest('button[data-tab]');
    if (!tombol) return;
    const layarId = menu.closest('.layar').id;
    aktifkanTab(layarId, tombol.dataset.tab);
    if (layarId === 'v-dash') gulirKePanel();
    if (layarId === 'v-catat' && tombol.dataset.tab === 'rekap') renderRekapCatat();
    if (layarId === 'v-catat' && tombol.dataset.tab === 'profil') renderProfil('c');
  });
});

// Login anggota: username = ID_Anggota (kolom A DataAnggota), sandi = kolom C
document.getElementById('form-login-anggota').addEventListener('submit', async e => {
  e.preventDefault();
  const user = document.getElementById('login-user-anggota').value.trim();
  const sandi = document.getElementById('login-sandi-anggota').value;
  const pesan = document.getElementById('pesan-anggota');
  if (!URL_BASE_ANGGOTA){ pesan.textContent = 'Server belum dikonfigurasi (URL_BASE_ANGGOTA kosong).'; return; }
  pesan.textContent = 'Memeriksa...';
  try{
    const r = await panggilGAS(URL_BASE_ANGGOTA, { action:'login_warga', username:user, password:sandi });
    if (!sukesGAS(r)){ pesan.textContent = (r && r.error) || 'ID atau password salah.'; return; }
    mulaiDash(adaptTahunan(r));
    terapkanPengaturan(r.pengaturan);
    siapkanInfo(r.pengumuman);
  }catch(err){ pesan.textContent = (err && err.message) || 'Server tidak dapat dihubungi. Coba lagi.'; }
});

// Login admin: akun & peran dibaca dari sheet UserAdmin (Admin 1 = bendahara, 2/3 = pencatat)
document.getElementById('form-login-admin').addEventListener('submit', async e => {
  e.preventDefault();
  const user = document.getElementById('login-user-admin').value.trim();
  const sandi = document.getElementById('login-sandi-admin').value;
  const pesan = document.getElementById('pesan-admin');
  if (!URL_PW_ADMIN123){ pesan.textContent = 'Server belum dikonfigurasi (URL_PW_ADMIN123 kosong).'; return; }
  pesan.textContent = 'Memeriksa...';
  try{
    const r = await panggilGAS(URL_PW_ADMIN123, { action:'login_admin', username:user, password:sandi });
    if (!sukesGAS(r)){ pesan.textContent = (r && r.error) || 'Username atau sandi admin salah.'; return; }
    kredAdmin = { user: r.user || user, sandi: sandi, nama: String(r.nama || '').trim() };   // nama dari kolom B UserAdmin
    pesan.textContent = 'Memuat data...';
    muatPengaturanServer();   // latar belakang: kop, tanda tangan, nomor WA dari sheet PengaturanApp
    if (r.role === 1) await mulaiBendahara();
    else if (r.role === 2 || r.role === 3) await mulaiCatat(r.role);
    else { kredAdmin = null; pesan.textContent = 'Peran akun belum diatur di sheet UserAdmin (kolom D).'; }
  }catch(err){
    kredAdmin = null;
    pesan.textContent = 'Gagal: ' + (err && err.message ? err.message : 'server tidak dapat dihubungi.');
  }
});

function keluar(){
  tutupBantuan();
  tutupInfo();
  if (Object.keys(draft).length && !confirm('Ada perubahan yang belum disimpan. Tetap keluar?')) return;
  anggotaLogin = null;
  petugas = null;
  ANGGOTA = [];
  ANGGOTA_SEMUA = [];
  kredAdmin = null;
  DATA = { nama:'', id:'', bulan:[], tahunan:[] };
  Object.keys(draft).forEach(k => delete draft[k]);
  pindahLayar('v-portal');
}

/* =====================================================================
   BAGIAN C : DASHBOARD ANGGOTA
   ===================================================================== */
const SINGKAT = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
let anggotaLogin = null;
let DATA = { nama:'', id:'', bulan:[], tahunan:[] };

/* respons login_warga -> daftar objek per tahun (urut naik); respons lama tanpa daftar tahun dianggap satu tahun */
function adaptTahunan(r){
  const daftar = (r.tahun && r.tahun.length) ? r.tahun : [{ tahun:new Date().getFullYear(), bulan:r.bulan }];
  return daftar.map(t => Object.assign(adaptAnggota({ id:r.id, nama:r.nama, bulan:t.bulan }), { tahun:t.tahun }));
}
let tahunPem = new Date().getFullYear(), tahunRekap = new Date().getFullYear(), tahunStruk = new Date().getFullYear();
let filterStatus = 'belum', filterAwalDiatur = false;
/* Struk & Rekap anggota: tahun yang boleh dipanggil hanya tahun berjalan dan 1 tahun sebelumnya (mis. 2027 masih bisa buka 2026, tidak 2025) */
const tahunStrukRekap = () => { const kal = new Date().getFullYear(); return DATA.tahunan.map(t => t.tahun).filter(y => y >= kal - 1 && y <= kal).sort((a, b) => b - a); };

function bangunBulan(a, mode){      // mode: 'berjalan' (tahun kalender) | 'lalu' (semua bulan sudah dirilis) | 'depan'
  let stan = a.awalJan;
  return BULAN.map((nama, i) => {
    const awal = (a.awalBulan && a.awalBulan[i] != null) ? a.awalBulan[i] : stan;   // dari sheet
    const akhir = a.akhir[i] === null ? awal : a.akhir[i];
    stan = akhir;
    const pakai = akhir - awal;
    const tarif = pakai > 0 ? tarifUntuk(a.id) : 0;
    const admin = pakai > 0 ? ADMIN : 0;
    return { nama, tahun:a.tahun, awal, akhir, tarif, admin, tagihan: (a.rp && a.rp[i] != null) ? Number(a.rp[i]) : pakai * tarif + admin, dibayar: a.dibayar[i], dicatat: a.akhir[i] !== null, tgl:(a.tgl && a.tgl[i]) || '',
             berjalan: mode === 'berjalan' && i === bulanBerjalan,                       // tagihan bulan berjalan sudah keluar (rilis tanggal 1)
             depan: mode === 'depan' || (mode === 'berjalan' && i > bulanBerjalan) };    // bulan depan belum ada tagihan
  });
}

function mulaiDash(th){
  if (!Array.isArray(th)) th = [Object.assign({ tahun:new Date().getFullYear() }, th)];
  const kal = new Date().getFullYear();
  anggotaLogin = th[th.length - 1];
  DATA = { nama: anggotaLogin.nama, id: anggotaLogin.id, bulan:[], tahunAktif:kal,
    tahunan: th.map(a => ({ tahun:a.tahun, bulan:bangunBulan(a, a.tahun === kal ? 'berjalan' : (a.tahun < kal ? 'lalu' : 'depan')) })) };
  const utama = DATA.tahunan.filter(t => t.tahun === kal)[0] || DATA.tahunan[DATA.tahunan.length - 1];
  DATA.bulan = utama.bulan; DATA.tahunAktif = utama.tahun;
  tahunPem = utama.tahun; tahunRekap = utama.tahun; tahunStruk = utama.tahun; filterAwalDiatur = false;
  document.getElementById('form-pin').reset();
  document.getElementById('pesan-pin').textContent = '';
  bukaLipat('keamanan', false);
  aktifkanTab('v-dash', 'pemakaian');
  renderSemua();
  pindahLayar('v-dash');
}

const pakaiDari = b => b.akhir - b.awal;
const tunggakanDari = b => Math.max(b.tagihan - b.dibayar, 0);
function statusDari(b){
  if (b.tagihan === 0) return { teks:'Tidak ada tagihan', kelas:'nol' };
  if (b.dibayar >= b.tagihan) return { teks:'Lunas', kelas:'lunas' };
  return b.dibayar > 0 ? { teks:'Kurang Bayar', kelas:'kurang' } : { teks:'Belum Bayar', kelas:'belum' };
}
const badge = s => `<span class="status ${s.kelas}">${s.teks}</span>`;

function renderPemakaian(){
  const fmt = n => n.toLocaleString('id-ID', { maximumFractionDigits:1 });
  const thnObj = DATA.tahunan.filter(t => t.tahun === tahunPem)[0] || { bulan:DATA.bulan };
  const semua = thnObj.bulan.slice(0, 12);
  const ada = b => b && b.dicatat && !b.depan;                       // bulan yang sudah dicatat dan sudah dirilis
  const baris = semua.filter(ada);
  const nilai = baris.map(pakaiDari);
  const maks = nilai.reduce((m, p) => Math.max(m, p), 0);
  const mini = nilai.reduce((m, p) => Math.min(m, p), Infinity);
  const adaMaks = baris.length > 1 && maks > mini;                  // tandai tertinggi hanya bila ada variasi
  const box = document.getElementById('isi-pemakaian');
  box.innerHTML = baris.length ? `<div class="pg-kolom" role="list">${semua.map((b, i) => {
      const ok = ada(b), p = ok ? pakaiDari(b) : 0;
      const h = ok ? (maks > 0 ? Math.max(p / maks * 100, p > 0 ? 4 : 0) : 0) : 3;
      const kls = !ok ? 'kosong' : (b.berjalan ? 'ini' : '') + (adaMaks && p === maks ? ' maks' : '');
      return `<button type="button" class="pg-bar ${kls}" role="listitem" data-i="${i}" ${ok ? '' : 'disabled'} aria-label="${b.nama}: ${ok ? fmt(p) + ' meter kubik' : 'belum ada data'}">
        <span class="pg-nilai">${ok ? fmt(p) : ''}</span><span class="pg-batang" data-h="${h.toFixed(1)}"></span><span class="pg-bulan">${String(b.nama).slice(0, 3)}</span></button>`;
    }).join('')}</div>
    <div class="pg-info" id="pg-info" aria-live="polite"></div>
    <div class="pg-legenda"><span><i style="background:#0B63D1"></i>Pemakaian</span><span><i style="background:#0FB97B"></i>Bulan ini</span><span><i style="background:#C25E00"></i>Tertinggi</span></div>`
    : '<div class="kosong pk-kosong">Belum ada data pemakaian.</div>';
  const info = document.getElementById('pg-info');
  const pilih = i => {
    const b = semua[i]; if (!ada(b)) return;
    box.querySelectorAll('.pg-bar').forEach(x => x.classList.toggle('pilih', Number(x.dataset.i) === i));
    info.innerHTML = `<b>${b.nama} ${b.tahun || tahunPem}</b>: ${fmt(pakaiDari(b))} m³ <span style="color:#4D6586">(meter ${b.awal} → ${b.akhir})</span>`;
  };
  if (info) {
    box.querySelectorAll('.pg-bar:not([disabled])').forEach(x => x.addEventListener('click', () => pilih(Number(x.dataset.i))));
    const terakhir = semua.map(ada).lastIndexOf(true);
    const ib = semua.findIndex(b => b && b.berjalan && ada(b));
    pilih(ib >= 0 ? ib : terakhir);
  }
  animasiPemakaian();
  const total = nilai.reduce((s, p) => s + p, 0);
  const rata = baris.length ? total / baris.length : 0;
  document.getElementById('pem-total').innerHTML = `${fmt(total)} <span>m³</span>`;
  document.getElementById('pem-total-ket').textContent = baris.length ? `dalam ${baris.length} bulan terakhir` : 'belum ada data';
  document.getElementById('pem-rata').innerHTML = `${fmt(rata)} <span>m³</span>`;
  document.getElementById('pem-tahun').innerHTML = DATA.tahunan.map(t => t.tahun).sort((a, b) => b - a)
    .map(y => `<option value="${y}"${y === tahunPem ? ' selected' : ''}>Tahun ${y}</option>`).join('');
}
document.getElementById('pem-tahun').addEventListener('change', e => { tahunPem = Number(e.target.value); renderPemakaian(); });
function animasiPemakaian(){      // batang tumbuh bertahap; dipanggil saat render dan saat tab dibuka
  const bar = [...document.querySelectorAll('#isi-pemakaian .pg-batang')];
  bar.forEach(i => { i.style.transition = 'none'; i.style.height = '0'; });
  void document.body.offsetWidth;
  bar.forEach(i => { i.style.transition = ''; i.style.height = i.dataset.h + '%'; });
}
const IK_CEK = '<path d="M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6L20.8 7.2 19.4 5.8z"/>';
const IK_AWAS = '<path d="M12 2 1 21h22zM11 9h2v6h-2zm0 7h2v2h-2z"/>';
const IK_JEMPOL = '<path d="M2 10h4v11H2zm6 11h9.4a2 2 0 0 0 2-1.6l1.4-7a2 2 0 0 0-2-2.4H14l.9-4.1A2.5 2.5 0 0 0 12.5 3L8 10z"/>';
function setKartu(id, warna, ikon, judul, nilai, ket){
  const k = document.getElementById(id);
  k.className = 'kartu-pem kartu-lebar ' + warna;
  k.querySelector('.ik-bulat svg').innerHTML = ikon;
  k.querySelector('.ik-bulat').className = 'ik-bulat besar ' + warna;
  k.querySelector('small').textContent = judul;
  k.querySelector('b').textContent = nilai;
  k.querySelector('.ket').textContent = ket;
}
/* Satu kriteria tunggakan: bulan yang sudah ditagihkan (termasuk bulan berjalan dan tahun-tahun lalu) dan belum lunas, meski hanya 1 bulan */
const semuaBulan = () => DATA.tahunan.reduce((h, t) => h.concat(t.bulan), []);
const tunggakanList = () => semuaBulan().filter(b => !b.depan && tunggakanDari(b) > 0);
const dendaDari = b => (b.berjalan ? 0 : DENDA);                 // bulan berjalan belum dikenai denda
const jumlahBayar = b => tunggakanDari(b) + dendaDari(b);
const labelBulan = b => (b.tahun !== DATA.tahunAktif ? b.nama + ' ' + b.tahun : b.nama);

function renderRingkasDasar(){
  const ini = DATA.bulan[bulanBerjalan];
  const daftar = tunggakanList();
  const total = daftar.reduce((s, b) => s + jumlahBayar(b), 0);
  const rd = document.getElementById('ringkas-dua'); if (rd) rd.classList.toggle('ok', total === 0);   // border atas: hijau = lunas, oranye = ada tunggakan
  const el = id => document.getElementById(id);
  el('ringkas-bayar').classList.toggle('ok', total === 0);
  document.querySelectorAll('.rg-bln').forEach(e => { e.textContent = BULAN[bulanBerjalan]; });
  el('ringkas-badge').textContent = total === 0 ? 'Lunas' : 'Belum Lunas';
  const adaPakai = !!(ini && ini.dicatat);
  el('rg-pakai').innerHTML = adaPakai ? `${angka(pakaiDari(ini))} <span>m³</span>` : '—';
  if (ini && ini.tagihan > 0){ el('rg-tagihan').textContent = rp(ini.tagihan); el('rg-tagihan-ket').textContent = statusDari(ini).teks; }
  else if (adaPakai && pakaiDari(ini) === 0){ el('rg-tagihan').textContent = rp(0); el('rg-tagihan-ket').textContent = 'Tidak ada pemakaian'; }
  else { el('rg-tagihan').textContent = '—'; el('rg-tagihan-ket').textContent = 'Belum ada tagihan'; }
  el('rg-tunggakan').textContent = rp(total);
  el('rg-tunggakan-ket').textContent = total === 0 ? 'Tidak ada tunggakan. Terima kasih telah tepat waktu!' : daftar.length + ' bulan belum lunas' + (daftar.some(b => b.berjalan) ? ' · termasuk bulan berjalan' : '');
  el('rg-lihat').textContent = total === 0 ? 'Lihat struk pembayaran' : 'Lihat status pembayaran';   // belum lunas -> menu Status; lunas -> menu Struk
  const bs = document.querySelector('#v-dash .menu button[data-tab="status"]');
  if (bs) bs.classList.toggle('ada-tunggakan', total > 0);      // titik merah di menu Status
}

function gulirKePanel(){            // HP: nav menu di bawah layar, jadi gulir sampai header (isi tab pendek)
  if (!window.matchMedia('(max-width:768px)').matches) return;
  window.scrollTo({ top:0, behavior:'smooth' });
}
function ringkasLihat(){            // tombol di kartu total tagihan: belum lunas -> Status, lunas -> Struk
  if (tunggakanList().length) bukaTunggakan(); else bukaStrukTerbaru();
}
function bukaStrukTerbaru(){        // pilih struk bulan berjalan bila lunas, selain itu bulan lunas terakhir (selalu tahun berjalan)
  if (tahunStruk !== DATA.tahunAktif){ tahunStruk = DATA.tahunAktif; isiPilihanTahunStruk(); isiPilihanBulanStruk(); }
  const lunas = i => { const b = DATA.bulan[i]; return !!b && !b.depan && statusDari(b).kelas === 'lunas'; };
  let pilih = -1;
  if (lunas(bulanBerjalan)) pilih = bulanBerjalan;
  else { for (let i = Math.min(bulanBerjalan, DATA.bulan.length - 1); i >= 0; i--) if (lunas(i)){ pilih = i; break; } }
  if (pilih >= 0) document.getElementById('pilih-bulan-struk').value = String(pilih);
  aktifkanTab('v-dash', 'struk'); renderStruk(); gulirKePanel();
  if (pilih < 0) tampilToast('Belum ada struk berstatus Lunas.');
}
function bukaTunggakan(){           // ketuk kotak "Total tunggakan" -> menu Status, hanya yang belum bayar
  filterStatus = 'belum'; filterAwalDiatur = true;
  aktifkanTab('v-dash', 'status'); renderStatus(); gulirKePanel();
}
document.querySelectorAll('#filter-status button').forEach(b => b.addEventListener('click', () => {
  filterStatus = b.dataset.f; filterAwalDiatur = true; renderStatus();
}));

const TAHUN_AKUMULASI = [2025];     // tahun yang datanya diakumulasi di bulan Desember (tampil satu baris "Akumulasi"); tahun lain tampil per bulan
const akumulasi = b => TAHUN_AKUMULASI.indexOf(b.tahun) >= 0;
const tahunLalu = b => b.tahun < DATA.tahunAktif;
function ringkasTahun(daftar){
  const per = {}; daftar.forEach(b => { per[b.tahun] = (per[b.tahun] || 0) + jumlahBayar(b); });
  return Object.keys(per).sort().map(t => ({ tahun:+t, jumlah:per[t] }));
}
function renderRingkas(){
  renderRingkasDasar();
  const daftar = tunggakanList(), per = ringkasTahun(daftar);
  let w = document.getElementById('rg-tahun');
  if (!w){ w = document.createElement('div'); w.id = 'rg-tahun'; w.className = 'rg-tahun'; document.querySelector('#ringkas-bayar .rg-hero-ket, #ringkas-bayar #rg-tunggakan-ket').insertAdjacentElement('afterend', w); }
  w.innerHTML = per.length > 1 || (per.length === 1 && per[0].tahun !== DATA.tahunAktif)
    ? per.map(p => `<span>${p.tahun}: ${rp(p.jumlah)}</span>`).join('') : '';
}

function renderStatus(){
  const daftarT = tunggakanList();
  const total = daftarT.reduce((s, b) => s + jumlahBayar(b), 0);
  const totalDenda = daftarT.reduce((s, b) => s + dendaDari(b), 0);
  const per = ringkasTahun(daftarT);
  const bertgl = semuaBulan().filter(b => b.tgl).map(b => b.tgl).sort();
  const ketTgl = bertgl.length ? ' · Pembayaran terakhir: ' + tglBayarTeks(bertgl[bertgl.length - 1]) : '';
  if (!daftarT.length) setKartu('kartu-status', 'hijau', IK_CEK, 'Status Anda saat ini', 'Lunas', 'Semua tagihan sudah lunas.' + ketTgl);
  else {
    setKartu('kartu-status', 'jingga', IK_AWAS, 'Status Anda saat ini', daftarT.length + ' bulan belum lunas', 'Total yang harus dibayar: ' + rp(total) + ketTgl);
    if (per.length > 1 || per[0].tahun !== DATA.tahunAktif)
      document.querySelector('#kartu-status .ket').insertAdjacentHTML('beforeend', '<span class="ket-tahun">' + per.map(p => 'Tahun ' + p.tahun + ': ' + rp(p.jumlah)).join(' · ') + '</span>');
  }

  /* chip: tahun lalu dihitung sendiri; Belum/Kurang/Bulan ini hanya tahun berjalan -> jumlah chip = jumlah bulan */
  const lalu = daftarT.filter(tahunLalu), kini = daftarT.filter(b => !tahunLalu(b));
  const nKurang = kini.filter(b => b.dibayar > 0).length;
  const nIni = kini.filter(b => b.dibayar <= 0 && b.berjalan).length;
  const nBelum = kini.length - nKurang - nIni;
  const thLalu = [...new Set(lalu.map(b => b.tahun))].join(' & ');
  document.getElementById('ringkas-status').innerHTML =
    (lalu.length ? `<span class="chip-st lalu">Tagihan ${thLalu} · ${lalu.length} bln</span>` : '') +
    (nBelum ? `<span class="chip-st belum">${nBelum} Belum Bayar</span>` : '') +
    (nKurang ? `<span class="chip-st kurang">${nKurang} Kurang Bayar</span>` : '') +
    (nIni ? `<span class="chip-st ini">${nIni} Bulan ini</span>` : '');

  const adaDenda = DENDA > 0;
  const aDenda = document.getElementById('arti-denda'); aDenda.hidden = !adaDenda;
  if (adaDenda) aDenda.innerHTML = '<span class="status ini">Denda</span> ' + rp(DENDA) + ' per bulan dikenakan pada bulan yang sudah lewat. Bulan berjalan belum kena denda.';

  const riwayat = semuaBulan().filter(b => b.tagihan > 0 && !b.depan);
  if (!filterAwalDiatur){ filterStatus = daftarT.length ? 'belum' : 'semua'; filterAwalDiatur = true; }
  document.querySelectorAll('#filter-status button').forEach(b => b.classList.toggle('aktif', b.dataset.f === filterStatus));
  document.getElementById('fs-belum').textContent = daftarT.length;
  document.getElementById('fs-semua').textContent = riwayat.length;

  const badgeStatus = b => { const st = statusDari(b); const kls = (st.kelas === 'belum' && b.berjalan) ? 'ini' : st.kelas;
    return `<span class="status ${kls}">${st.kelas === 'lunas' ? '&#10003; ' : ''}${st.teks}</span>`; };
  const kelasBaris = b => tunggakanDari(b) <= 0 ? '' : (b.dibayar > 0 ? 'baris-kurang' : (b.berjalan ? 'baris-ini' : 'baris-merah'));
  const kiri = b => akumulasi(b)
    ? `<div class="st-bln akum"><b>${b.tahun}</b><small>akum.</small></div>`
    : `<div class="st-bln"><b>${String(b.nama).slice(0, 3)}</b><small>${b.tahun}</small></div>`;

  /* Tab Belum Lunas: fokus "berapa yang harus dibayar" per bulan, dikelompokkan per tahun */
  const barisBelum = b => {
    const d = dendaDari(b), t = tunggakanDari(b);
    return `<div class="st-baris ${kelasBaris(b)}">${kiri(b)}
      <div class="st-isi"><div class="st-sisa">${rp(t + d)}${(d > 0 || b.dibayar > 0) ? '<small>' + (d > 0 ? 'sisa ' + rp(t) + ' + denda ' + rp(d) : 'sisa dari tagihan ' + rp(b.tagihan)) + '</small>' : ''}</div></div>
      <div class="st-kanan">${badgeStatus(b)}${b.berjalan ? '<span class="ket-ini-bulan">bulan ini</span>' : ''}</div></div>`;
  };
  /* Tab Semua: rincian & bukti per bulan */
  const rincian = b => {
    const t = tunggakanDari(b), d = dendaDari(b);
    let h = (akumulasi(b) ? '<span class="rin-akum">Akumulasi 12 bulan ' + b.tahun + '</span>' : '') + `<div class="rin-t">Tagihan <b>${rp(b.tagihan)}</b></div>`;
    if (t <= 0) h += '<div class="rin-ket ok">Sudah dibayar penuh' + (b.tgl ? ' · ' + tglBayarTeks(b.tgl) : '') + '</div>';
    else if (b.dibayar > 0){ const pct = Math.min(Math.round(b.dibayar / b.tagihan * 100), 100);
      h += `<div class="rin-bar" aria-hidden="true"><i style="width:${pct}%"></i></div><div class="rin-pisah"><span>Dibayar <b>${rp(b.dibayar)}</b></span><span class="sisa-besar">Sisa <b>${rp(t)}</b></span></div>`; }
    else h += b.berjalan ? '<div class="rin-ket">Tagihan bulan berjalan</div>' : '<div class="rin-ket merah">Belum ada pembayaran</div>';
    if (t > 0 && d > 0) h += `<div class="rin-denda">+ denda <b>${rp(d)}</b></div>`;
    return h;
  };
  const barisSemua = b => `<div class="st-baris ${kelasBaris(b)}">${kiri(b)}<div class="st-isi">${rincian(b)}</div><div class="st-kanan">${badgeStatus(b)}${b.berjalan ? '<span class="ket-ini-bulan">bulan ini</span>' : ''}</div></div>`;

  let html;
  if (filterStatus === 'belum'){
    html = daftarT.length ? per.map(p => {
      const rows = daftarT.filter(b => b.tahun === p.tahun);
      const lalu = p.tahun < DATA.tahunAktif;
      return `<div class="st-grup ${lalu ? 'lalu' : ''}"><span>${lalu ? 'Tunggakan ' : 'Tahun '}${p.tahun}<small>${rows.length} bulan${akumulasi(rows[0]) ? ' · akumulasi' : ''}</small></span><span>${rp(p.jumlah)}</span></div>` + rows.map(barisBelum).join('');
    }).join('') : '<div class="st-kosong">Tidak ada tunggakan. Terima kasih telah tepat waktu!</div>';
  } else html = riwayat.length ? riwayat.slice().reverse().map(barisSemua).join('') : '<div class="st-kosong">Belum ada riwayat tagihan.</div>';
  document.getElementById('isi-status').innerHTML = html;

  const foot = document.getElementById('foot-status');
  if (filterStatus === 'semua' && riwayat.length){
    const sT = riwayat.reduce((s, b) => s + b.tagihan, 0), sB = riwayat.reduce((s, b) => s + Math.min(b.dibayar, b.tagihan), 0), sS = riwayat.reduce((s, b) => s + tunggakanDari(b), 0);
    foot.innerHTML = `<div class="tot-rinci"><span>Total tagihan (${riwayat.length} bulan)</span><b>${rp(sT)}</b></div><div class="tot-rinci"><span>Sudah dibayar</span><b>- ${rp(sB)}</b></div><div class="tot-rinci"><span>Sisa tagihan</span><b>${rp(sS)}</b></div>` +
      (totalDenda > 0 ? `<div class="tot-rinci"><span>Denda</span><b>+ ${rp(totalDenda)}</b></div>` : '') + `<div class="tot-baris"><span>Total yang harus dibayar</span><b>${rp(total)}</b></div>`;
  } else foot.innerHTML = daftarT.length ? `<div class="tot-baris"><span>Total yang harus dibayar</span><b>${rp(total)}</b></div><small class="tot-ket">Jumlah sisa tagihan dari ${daftarT.length} bulan yang belum lunas</small>` : '';
}

/* Terbilang rupiah, mis. 15000 -> "Lima Belas Ribu Rupiah" */
function terbilang(n){
  const s = ['','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan','sepuluh','sebelas'];
  n = Math.floor(n);
  if (n < 12) return s[n];
  if (n < 20) return terbilang(n-10) + ' belas';
  if (n < 100) return terbilang(Math.floor(n/10)) + ' puluh' + (n%10 ? ' ' + terbilang(n%10) : '');
  if (n < 200) return 'seratus' + (n-100 ? ' ' + terbilang(n-100) : '');
  if (n < 1000) return terbilang(Math.floor(n/100)) + ' ratus' + (n%100 ? ' ' + terbilang(n%100) : '');
  if (n < 2000) return 'seribu' + (n-1000 ? ' ' + terbilang(n-1000) : '');
  if (n < 1e6) return terbilang(Math.floor(n/1e3)) + ' ribu' + (n%1e3 ? ' ' + terbilang(n%1e3) : '');
  if (n < 1e9) return terbilang(Math.floor(n/1e6)) + ' juta' + (n%1e6 ? ' ' + terbilang(n%1e6) : '');
  return terbilang(Math.floor(n/1e9)) + ' miliar' + (n%1e9 ? ' ' + terbilang(n%1e9) : '');
}
const terbilangRp = n => n === 0 ? 'Nol Rupiah'
  : terbilang(n).replace(/\b\w/g, c => c.toUpperCase()) + ' Rupiah';

/* Nomor transaksi unik dihitung dari data (tidak disimpan): TRX-<tahun><bulan>-<ID lengkap tanpa tanda hubung>.
   Satu anggota + satu bulan = satu nomor, sehingga bulan lama otomatis punya nomor. */
function noTrx(id, tahun, bulan1){
  return 'TRX-' + tahun + String(bulan1).padStart(2, '0') + '-' + String(id).trim().toUpperCase().replace(/-/g, '');
}

function renderStruk(){
  const thObj = DATA.tahunan.filter(t => t.tahun === tahunStruk)[0] || { bulan:DATA.bulan };
  const b = thObj.bulan[Number(document.getElementById('pilih-bulan-struk').value)];
  const s = statusDari(b);
  const lunas = s.kelas === 'lunas';
  const nol = s.kelas === 'nol';          // 0 pemakaian / tidak ada tagihan - bukan "belum lunas", jadi tak boleh dapat kalimat peringatan bayar
  const air = b.tagihan - b.admin;
  const tglCetak = new Date().toLocaleDateString('id-ID', { day:'2-digit', month:'2-digit', year:'numeric' });
  const idxBln = Number(document.getElementById('pilih-bulan-struk').value);
  const thnStruk = b.tahun || tahunStruk;
  const trx = noTrx(DATA.id, thnStruk, idxBln + 1);
  const kurang = s.kelas === 'kurang';
  const sisa = Math.max(b.tagihan - (b.dibayar || 0), 0);
  const logoKop = '<div class="st-logo"><svg><use href="#ikon-tetes"/></svg></div><div class="st-gar"></div>';
  const ikPita = lunas
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6"/><path d="M14 3l5 5v3"/><path d="M8 11h6M8 15h3"/><circle cx="17.5" cy="17.5" r="4" fill="#0B63D1"/><path d="M15.7 17.5l1.4 1.4 2.4-2.6"/></svg>'
    : nol
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6"/><path d="M14 3l5 5v3"/><path d="M8 11h6M8 15h3"/><circle cx="17.5" cy="17.5" r="4" fill="#4D6586"/><path d="M15.7 17.5h3.6"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6"/><path d="M14 3l5 5v3"/><path d="M8 11h6M8 15h3"/><circle cx="17.5" cy="17.5" r="4" fill="#C25E00"/><path d="M17.5 15.5v2.4M17.5 19.6v.1"/></svg>';
  const ikSts = lunas
    ? '<svg viewBox="0 0 46 46"><circle cx="23" cy="23" r="23" fill="#0B63D1"/><path d="M12 24l8 8 14-16" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    : nol
    ? '<svg viewBox="0 0 46 46"><circle cx="23" cy="23" r="23" fill="#4D6586"/><path d="M15 23h16" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/></svg>'
    : '<svg viewBox="0 0 46 46"><circle cx="23" cy="23" r="23" fill="#C25E00"/><path d="M23 12v13M23 32v2" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/></svg>';
  document.getElementById('struk').innerHTML = `
    <div class="st-kop">${logoKop}
      <div><div class="st-a">HIPPAM</div><div class="st-b">TIRTA KENCANA</div>
        <div class="st-c">${esc(alamatStruk())}${hotlineStruk() ? '<br/>Hotline WA: ' + esc(hotlineStruk()) : ''}</div></div>
    </div>
    <div class="st-pita${lunas ? '' : nol ? ' nol' : ' bl'}">${ikPita}<div class="g"></div>
      <div><b>${lunas ? 'BUKTI PEMBAYARAN' : nol ? 'TIDAK ADA TAGIHAN' : 'RINCIAN TAGIHAN'}</b><small>${lunas ? 'TAGIHAN AIR BERSIH' : nol ? 'PEMAKAIAN 0 M&sup3;' : 'BUKAN BUKTI PEMBAYARAN'}</small></div></div>
    <div class="st-isi">
      ${lunas ? '<div class="baris"><span>No. Transaksi</span><b>' + trx + '</b></div>' : ''}
      <div class="baris"><span>ID Anggota</span><b>${esc(DATA.id)}</b></div>
      <div class="baris"><span>Nama Anggota</span><b>${esc(DATA.nama)}</b></div>
      <div class="baris"><span>Periode Bulan</span><b>${b.nama}</b></div>
      <div class="st-sek"></div>
      <div class="baris"><span>Stand Awal - Akhir</span><b>${b.awal} - ${b.akhir}</b></div>
      <div class="baris"><span>Pemakaian Air</span><b>${pakaiDari(b)} m³</b></div>
      <div class="baris"><span>Tarif / m³</span><b>${rp(b.tarif)}</b></div>
      <div class="st-sek"></div>
      <div class="baris"><span>Tagihan Air</span><b>${rp(air)}</b></div>
      <div class="baris"><span>Biaya Admin</span><b>${rp(b.admin)}</b></div>
      <div class="total${lunas ? '' : nol ? ' nol' : ' bl'}"><span>${lunas ? 'TOTAL BAYAR' : 'TOTAL TAGIHAN'}</span><b>${rp(b.tagihan)}</b></div>
      <div class="st-tb">Terbilang: <i>${terbilangRp(b.tagihan)}</i></div>
      ${kurang ? '<div class="baris"><span>Sudah dibayar</span><b>' + rp(b.dibayar) + '</b></div><div class="baris"><span>Sisa tagihan</span><b>' + rp(sisa) + '</b></div>' : ''}
      ${lunas && b.tgl ? '<div class="baris"><span>Tgl Bayar</span><b>' + tglBayarTeks(b.tgl, true) + '</b></div>' : ''}
    </div>
    <div class="st-sts${lunas ? '' : nol ? ' nol' : ' bl'}">${ikSts}<div><b>${s.teks.toUpperCase()}</b><small>${lunas ? 'Pembayaran diterima' : nol ? 'Tidak ada tagihan bulan ini' : 'Segera lakukan pembayaran'}</small></div></div>
    ${lunas ? '<div class="st-ver"><div class="qr-kotak" id="qr-kotak"></div><div class="st-t"><b>Verifikasi keaslian</b>Scan QR dengan kamera HP untuk memeriksa keaslian struk ini di sistem HIPPAM.</div></div>' : ''}
    <div class="tengah${lunas ? '' : nol ? ' nol' : ' bl'}">Tgl Cetak: ${tglCetak}<br/>
      ${lunas ? '<b>Struk ini adalah bukti pembayaran yang sah</b><br/>Terima kasih atas pembayaran tepat waktu'
              : nol ? '<b>Tidak ada tagihan untuk bulan ini</b> (pemakaian 0 m&sup3;)'
              : '<b>Belum lunas: ini rincian tagihan, bukan bukti pembayaran</b>'}
    </div>`;

  // QR berisi tautan ke halaman verifikasi di situs HIPPAM (?vrf=ID&per=YYYYMM). Tanpa alamat situs (mis. file lokal), jatuh ke teks biasa.
  const kotak = document.getElementById('qr-kotak');
  if (kotak){
    let dasar = String(URL_VERIFIKASI || '').trim();
    if (!dasar && /^https?:$/.test(location.protocol)) dasar = location.origin + location.pathname;
    const periode = thnStruk + String(idxBln + 1).padStart(2, '0');
    const isiQr = dasar
      ? dasar + '?vrf=' + encodeURIComponent(DATA.id) + '&per=' + periode
      : `HIPPAM TIRTA KENCANA|${DATA.id}|${b.nama}|${b.tagihan}|${s.teks}|${tglCetak}`;
    buatQR(kotak, isiQr, 100, { lv:'L' }, 'QR');
  }

  // Cetak / Simpan PDF hanya untuk bulan yang sudah Lunas
  document.getElementById('struk').classList.toggle('belum-lunas', !lunas);
  document.getElementById('btn-struk-cetak').disabled = !lunas;
  document.getElementById('btn-struk-pdf').disabled = !lunas;
  document.getElementById('info-struk').textContent = lunas ? '' :
    (s.kelas === 'nol' ? 'Bulan ' + b.nama + ' tidak ada tagihan, struk tidak tersedia.'
      : 'Struk bulan ' + b.nama + ' belum bisa dicetak karena status: ' + s.teks + '. Cetak tersedia setelah status Lunas.');
}

function renderRekapAnggota(){
  const th = DATA.tahunan.filter(t => t.tahun === tahunRekap)[0] || DATA.tahunan[DATA.tahunan.length - 1];
  tahunRekap = th.tahun;
  document.getElementById('rekap-tahun-anggota').innerHTML = tahunStrukRekap()
    .map(y => `<option value="${y}"${y === tahunRekap ? ' selected' : ''}>Tahun ${y}</option>`).join('');
  const fmt = n => n.toLocaleString('id-ID', { maximumFractionDigits:1 });
  const aktif = th.bulan.filter(b => !b.depan && b.dicatat);                  // bulan yang sudah dirilis dan tercatat
  document.getElementById('isi-rekap').innerHTML = th.bulan.map(b => {
    if (b.depan || !b.dicatat)
      return `<tr class="baris-pasif"><td>${b.nama}</td><td class="c">-</td><td class="c">-</td><td class="angka">-</td><td class="angka">-</td><td class="angka">-</td><td class="angka">-</td>
        <td><span class="status nol">${b.depan ? 'Belum berjalan' : 'Belum dicatat'}</span></td></tr>`;
    return `<tr><td>${b.nama}</td><td class="c">${b.awal}</td><td class="c">${b.akhir}</td>
      <td class="angka">${fmt(pakaiDari(b))} m³</td><td class="angka">${rp(b.tagihan)}</td>
      <td class="angka">${rp(b.dibayar)}</td><td class="angka">${rp(tunggakanDari(b))}</td><td>${badge(statusDari(b))}</td></tr>`;
  }).join('');
  const sum = f => aktif.reduce((s, b) => s + f(b), 0);
  const tPakai = sum(pakaiDari), tTagih = sum(b => b.tagihan), tBayar = sum(b => b.dibayar), tKurang = sum(tunggakanDari);
  document.getElementById('foot-rekap').innerHTML = `
    <tr><td colspan="3">Total</td><td class="angka">${fmt(tPakai)} m³</td><td class="angka">${rp(tTagih)}</td>
    <td class="angka">${rp(tBayar)}</td><td class="angka">${rp(tKurang)}</td><td></td></tr>`;
  // ringkasan di bawah tabel
  const nKurang = aktif.filter(b => tunggakanDari(b) > 0).length;
  const maks = aktif.reduce((m, b) => Math.max(m, pakaiDari(b)), 0), mini = aktif.reduce((m, b) => Math.min(m, pakaiDari(b)), Infinity);
  const tertinggi = aktif.filter(b => pakaiDari(b) === maks)[0];
  document.getElementById('rekap-ringkas').innerHTML =
    `<p>Rata-rata pemakaian: <b>${fmt(aktif.length ? tPakai / aktif.length : 0)} m³</b> per bulan (dari ${aktif.length} bulan tercatat).</p>`
    + (aktif.length > 1 && maks > mini ? `<p>Pemakaian tertinggi: <b>${tertinggi.nama} (${fmt(maks)} m³)</b>.</p>` : '')
    + (tKurang === 0 ? `<p>Status akhir: <b>Lunas</b>, seluruh tagihan tahun ${th.tahun} sudah dibayar.</p>`
                     : `<p>Status akhir: <b>Belum lunas</b>, kurang bayar ${rp(tKurang)} (${nKurang} bulan).</p>`);
  // kartu ringkas untuk layar kecil
  document.getElementById('rk-pakai').textContent = fmt(tPakai) + ' m³';
  document.getElementById('rk-tagihan').textContent = rp(tTagih);
  document.getElementById('rk-bayar').textContent = rp(tBayar);
  document.getElementById('rk-kurang').textContent = rp(tKurang);
  document.getElementById('rk-kurang').parentNode.classList.toggle('ok', tKurang === 0);
  // kop surat
  document.getElementById('kop-id').textContent = DATA.id;
  document.getElementById('kop-nama').textContent = DATA.nama;
  document.getElementById('kop-tahun').textContent = th.tahun;
  document.getElementById('rekap-tarif').textContent = th.tahun === DATA.tahunAktif
    ? 'Tarif air: ' + rp(tarifUntuk(DATA.id)) + ' per m³ · Biaya admin: ' + rp(ADMIN) + ' per bulan' : '';
  document.getElementById('ttd-tgl').textContent = 'Karangtalun, ' + new Date().toLocaleDateString('id-ID', { day:'numeric', month:'long', year:'numeric' });
}
document.getElementById('rekap-tahun-anggota').addEventListener('change', e => { tahunRekap = Number(e.target.value); renderRekapAnggota(); });

/* Salam sesuai waktu perangkat */
function perbaruiSapaan(){
  const jam = new Date().getHours();
  let teks, ikon;
  if (jam >= 4 && jam < 11)       { teks = 'Selamat Pagi';  ikon = '🌅'; }
  else if (jam >= 11 && jam < 15) { teks = 'Selamat Siang'; ikon = '☀️'; }
  else if (jam >= 15 && jam < 18) { teks = 'Selamat Sore';  ikon = '🌇'; }
  else                            { teks = 'Selamat Malam'; ikon = '🌙'; }
  document.getElementById('dash-sapaan').textContent = teks;
  document.getElementById('dash-ikon').textContent = ikon;
}

/* ---------- Hotline CS & Kartu Anggota ---------- */
const rapikanWA = n => {
  let d = String(n || '').replace(/[^0-9]/g, '');
  if (d.charAt(0) === '0') d = '62' + d.slice(1);
  return d;
};
const waAdminArea = () => (AWAL_JLUBANG.test(DATA.id) ? 3 : 2);
function hotlineStruk(){ return WA_ADMIN1 || HOTLINE_WA; }  // hotline di struk = WA Bendahara (Admin 1)
/* Inisial avatar: huruf pertama dari maksimal 2 kata pertama yang diawali huruf (SDN 2 GEDOMPOL -> SG) */
function inisialNama(nama){
  const kata = String(nama || '').trim().split(/\s+/).filter(w => /^[A-Za-z\u00C0-\u024F]/.test(w));
  return ((kata[0] ? kata[0].charAt(0) : '') + (kata[1] ? kata[1].charAt(0) : '')).toUpperCase() || '?';
}
/* ---------- Bantuan (WhatsApp petugas), tombol di pojok kanan atas header ---------- */
function renderBantuan(){
  const pop = document.getElementById('bantuan-pop');
  const anggota = !!anggotaLogin;
  const sendiri = anggota ? 0 : (petugas === PETUGAS[3] ? 3 : 2);              // peran admin yang sedang login
  const utama = anggota ? waAdminArea() : (sendiri === 3 ? 2 : 3);               // anggota: admin area; admin: rekan petugas lain
  [2, 3].forEach(r => {
    const no = r === 3 ? WA_ADMIN3 : WA_ADMIN2;
    pop.querySelector('.wa-no[data-wa="' + r + '"]').textContent = no ? no : 'Nomor belum diisi';
    pop.querySelector('.hl-area[data-wa="' + r + '"]').textContent = anggota ? (r === utama ? 'Area Anda' : '') : (r === sendiri ? 'Anda' : '');
    pop.querySelector('.hl-wa[data-wa="' + r + '"]').classList.toggle('utama', r === utama);
  });
}
function bukaBantuan(btn){
  const pop = document.getElementById('bantuan-pop');
  if (!pop.hidden){ tutupBantuan(); return; }
  renderBantuan();
  const r = btn.getBoundingClientRect();
  pop.style.top = Math.round(r.bottom + 8) + 'px';
  pop.style.right = Math.max(10, Math.round(window.innerWidth - r.right)) + 'px';
  pop.hidden = false;
  const tinggi = pop.offsetHeight;
  if (r.bottom + 8 + tinggi > window.innerHeight - 10) pop.style.top = Math.max(10, Math.round(r.top - tinggi - 8)) + 'px';   // tidak muat di bawah tombol: tampil di atasnya
  btn.setAttribute('aria-expanded', 'true');
}
function tutupBantuan(){
  const pop = document.getElementById('bantuan-pop');
  if (pop) pop.hidden = true;
  document.querySelectorAll('.btn-bantuan').forEach(b => b.setAttribute('aria-expanded', 'false'));
}
document.addEventListener('click', e => { if (!e.target.closest('#bantuan-pop') && !e.target.closest('.btn-bantuan')) tutupBantuan(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') tutupBantuan(); });
window.addEventListener('scroll', tutupBantuan, { passive:true });
function bukaWA(r){
  const nomor = rapikanWA(r === 3 ? WA_ADMIN3 : WA_ADMIN2);
  if (!nomor){ tampilToast('Nomor WhatsApp Admin ' + r + ' belum diisi.'); return; }
  const pesan = anggotaLogin
    ? 'Halo Admin ' + r + ' HIPPAM Tirta Kencana, saya ' + DATA.nama + ' (ID ' + DATA.id + ').'
    : 'Halo Admin ' + r + ' HIPPAM Tirta Kencana, saya ' + ((kredAdmin && kredAdmin.nama) || 'petugas') + (petugas ? ' (' + petugas.nama + ')' : '') + '.';
  window.open('https://wa.me/' + nomor + '?text=' + encodeURIComponent(pesan), '_blank', 'noopener');
  tutupBantuan();
}
function renderKartu(){
  document.getElementById('txtIdAktif').textContent = DATA.id;
  document.getElementById('txtNamaAktif').textContent = DATA.nama;
  buatQR(document.getElementById('kartu-qr'), 'HIPPAM TIRTA KENCANA|' + DATA.id, 168,
         { colorDark:'#0F172A', colorLight:'#ffffff' }, DATA.id);
  document.getElementById('akun-avatar').textContent = inisialNama(DATA.nama);
  document.getElementById('akun-nama').textContent = DATA.nama;
  document.getElementById('akun-id').textContent = DATA.id;
  document.getElementById('akun-tarif').textContent = rp(tarifUntuk(DATA.id));
  const adaAdmin = ADMIN > 0;
  document.getElementById('akun-admin-baris').hidden = !adaAdmin;
  if (adaAdmin){ document.getElementById('akun-admin').textContent = rp(ADMIN) + ' / bulan'; document.getElementById('akun-admin-ket').textContent = ' + biaya admin'; }
}
/* Membuat QR di dalam elemen. Bila pustaka QR belum termuat, dicoba dimuat dari CDN cadangan;
   bila tetap gagal, elemen berisi teks cadangan (bukan kosong). */
function buatQR(kotak, teks, ukuran, warna, cadangan){
  if (!kotak) return;
  const gambar = () => {
    kotak.innerHTML = '';
    new QRCode(kotak, Object.assign({ text:teks, width:ukuran, height:ukuran, correctLevel:QRCode.CorrectLevel[(warna && warna.lv) || 'M'] }, warna || {}));
  };
  if (window.QRCode){ gambar(); return; }
  kotak.textContent = cadangan || 'QR';
  const sc = document.createElement('script');
  sc.src = 'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js';
  sc.onload = () => { if (window.QRCode && kotak.isConnected) gambar(); };
  document.head.appendChild(sc);
}
function cetakKartuPNG(){
  const el = document.getElementById('printCard');
  if (!el) return;
  const kt = document.querySelector('[data-lipat="kartu"]'); if (kt && kt.getAttribute('aria-expanded') !== 'true') bukaLipat('kartu', true);   // kartu harus tampil agar bisa diambil gambarnya
  if (typeof html2canvas !== 'undefined'){
    html2canvas(el, { scale:3, useCORS:true, backgroundColor:null }).then(function(canvas){
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'Kartu-Anggota-HIPPAM-' + DATA.id + '.png';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    });
  } else {
    tampilToast('Pustaka gambar belum termuat. Memakai jendela cetak, pilih Simpan sebagai PDF.');
    cetakHalaman('kartu', true);
  }
}

function isiPilihanBulanStruk(){
  const thObj = DATA.tahunan.filter(t => t.tahun === tahunStruk)[0] || { bulan:DATA.bulan };
  const sel = document.getElementById('pilih-bulan-struk');
  sel.innerHTML = thObj.bulan.map((b, i) => ({ b, i })).filter(x => !x.b.depan)
    .map(x => `<option value="${x.i}">${BULAN[x.i]}</option>`).join('');
  sel.value = tahunStruk === DATA.tahunAktif ? bulanBerjalan : thObj.bulan.length - 1;
}
function isiPilihanTahunStruk(){
  document.getElementById('pilih-tahun-struk').innerHTML = tahunStrukRekap()
    .map(y => `<option value="${y}"${y === tahunStruk ? ' selected' : ''}>Tahun ${y}</option>`).join('');
}
function renderSemua(){
  document.getElementById('dash-nama').textContent = DATA.nama;
  document.getElementById('dash-id').textContent = DATA.id;
  isiPilihanTahunStruk(); isiPilihanBulanStruk();
  renderRingkas(); renderPemakaian(); renderStatus(); renderStruk(); renderRekapAnggota(); renderKartu();
  perbaruiSapaan();
}
document.getElementById('pilih-tahun-struk').addEventListener('change', e => { tahunStruk = Number(e.target.value); isiPilihanBulanStruk(); renderStruk(); });
document.getElementById('pilih-bulan-struk').addEventListener('change', renderStruk);
setInterval(perbaruiSapaan, 60000);

/* Ubah password anggota (disimpan di kolom C sheet DataAnggota lewat GAS) */
document.getElementById('form-pin').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target;
  const lama = document.getElementById('pin-lama').value;
  const baru = document.getElementById('pin-baru').value;
  const pesan = document.getElementById('pesan-pin');
  const gagal = teks => { pesan.textContent = teks; pesan.className = 'pesan err'; };
  pesan.className = 'pesan';
  if (baru.length < 6) return gagal('Password baru minimal 6 karakter.');
  if (baru === lama) return gagal('Password baru harus berbeda dari password lama.');
  if (!URL_BASE_ANGGOTA) return gagal('Server belum dikonfigurasi.');
  try{
    const r = await panggilGAS(URL_BASE_ANGGOTA, { action:'ganti_password', id:DATA.id, password_lama:lama, password_baru:baru });
    if (!sukesGAS(r)) return gagal((r && r.error) || 'Password lama tidak sesuai atau perubahan ditolak server.');
    pesan.textContent = 'Password berhasil diubah.'; pesan.className = 'pesan ok';
  }catch(err){ return gagal('Server tidak dapat dihubungi. Coba lagi.'); }
  form.reset();   // lipatan tetap terbuka, pesan sukses tetap terlihat
});


/* Menu Akun: bagian dilipat (accordion). Kartu terbuka otomatis saat diunduh/dicetak.
   Keamanan: formulir ubah password langsung tampil begitu lipatan dibuka (satu kali tap).
   CS: data Hotline WA dirender ulang setiap lipatan dibuka (nomor bisa berubah lewat Pengaturan). */
function bukaLipat(nama, buka){
  document.querySelectorAll('#v-dash [data-lipat]').forEach(h => {
    const on = !!buka && h.dataset.lipat === nama;
    h.setAttribute('aria-expanded', String(on));
    const isi = document.getElementById('lipat-' + h.dataset.lipat); if (isi) isi.classList.toggle('tutup', !on);
    const kotak = h.closest('.akun-lipat'); if (kotak) kotak.classList.toggle('terbuka', on);
  });
  if (nama === 'keamanan' && buka){
    document.getElementById('pesan-pin').textContent = '';
    const el = document.getElementById('pin-lama'); if (el) el.focus();
  }
  if (nama === 'cs' && buka) renderCsInline();
}
document.querySelectorAll('#v-dash [data-lipat]').forEach(h => {
  const toggle = () => bukaLipat(h.dataset.lipat, h.getAttribute('aria-expanded') !== 'true');
  h.addEventListener('click', toggle);
  h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); toggle(); } });
});

/* Menu Akun: tombol Batal pada formulir ubah password menutup seluruh lipatan Keamanan */
document.getElementById('btn-batal-pin').addEventListener('click', () => {
  document.getElementById('form-pin').reset(); document.getElementById('pesan-pin').textContent = '';
  bukaLipat('keamanan', false);
});
/* Menu Akun: Hotline CS inline (menggantikan popup lama, data WA sama seperti sebelumnya) */
function renderCsInline(){
  const kotak = document.getElementById('lipat-cs'); if (!kotak) return;
  const utama = waAdminArea();
  [2, 3].forEach(r => {
    const no = r === 3 ? WA_ADMIN3 : WA_ADMIN2;
    const elNo = kotak.querySelector('.wa-no[data-wa="' + r + '"]'); if (elNo) elNo.textContent = no ? no : 'Nomor belum diisi';
    const elArea = kotak.querySelector('.hl-area[data-wa="' + r + '"]'); if (elArea) elArea.textContent = r === utama ? 'Area Anda' : '';
    const elBtn = kotak.querySelector('.hl-wa[data-wa="' + r + '"]'); if (elBtn) elBtn.classList.toggle('utama', r === utama);
  });
}

/* =====================================================================
   BAGIAN D : PENCATAT METER (ADMIN 2 / ADMIN 3)
   ===================================================================== */
let petugas = null;
let ANGGOTA = [];
let halamanCatat = 1;
const draft = {};   // perubahan belum disimpan: "ID|bulan" -> teks angka ('' = dikosongkan)
const kunci = (a, m) => a.id + '|' + m;

async function mulaiCatat(role){
  petugas = PETUGAS[role];
  if (!URL_ADMIN23) throw new Error('URL_ADMIN23 belum diisi.');
  const r = await panggilGAS(URL_ADMIN23, tambahKred({ action:'stan_list', petugas:petugas.nama }));
  if (!sukesGAS(r)) throw new Error((r && r.error) || 'Data petugas ditolak server.');
  tahunCatat = Number(r.tahun) || new Date().getFullYear();
  ANGGOTA = (r.data || []).map(adaptStan).filter(a => petugas.cocok(a.id));   // hanya area petugas ini
  halamanCatat = 1;
  Object.keys(draft).forEach(k => delete draft[k]);
  filterCat = 'semua';
  const dipulihkan = pulihkanDraf();   // draf yang belum terkirim (mis. sinyal putus / halaman tertutup)
  document.getElementById('nama-admin').textContent = (kredAdmin && kredAdmin.nama) || petugas.nama;   // nama dari sheet UserAdmin
  document.getElementById('area-admin').textContent = 'Area: ' + petugas.area + (tahunCatat !== new Date().getFullYear() ? ' · Tahun ' + tahunCatat : '');
  perbaruiIkonCatat();
  document.getElementById('cari-anggota').value = '';
  document.getElementById('rekap-head').textContent = 'Rekapitulasi Bulanan ' + petugas.pendek;
  ['bulan-input','bulan-rekap'].forEach(id => {
    const sel = document.getElementById(id);
    sel.innerHTML = BULAN.map((n, i) => `<option value="${i}">${n}</option>`).join('');
    sel.value = bulanCatatAwal();   // bulan yang sedang dicatat saat muat pertama
  });
  aktifkanTab('v-catat', 'input');
  renderInput();
  renderRekapCatat();
  perbaruiStatus();
  pindahLayar('v-catat');
  if (dipulihkan) tampilToast(dipulihkan + ' isian draf dipulihkan');
}

function akhirDari(a, m, pakaiDraft){
  const k = kunci(a, m);
  if (pakaiDraft && k in draft) return draft[k] === '' ? null : Number(draft[k]);
  return a.akhir[m];
}
function awalDari(a, m, pakaiDraft){
  // Stan awal SELALU dibaca dari sheet (read-only). Nilainya bisa 0 saat meteran diganti,
  // jadi tidak boleh diganti dengan stan akhir bulan sebelumnya. Rantai di bawah hanya cadangan bila sel awal kosong.
  if (a.awalBulan && a.awalBulan[m] != null) return a.awalBulan[m];
  if (m === 0) return a.awalJan;
  const sebelum = akhirDari(a, m - 1, pakaiDraft);
  return sebelum !== null ? sebelum : awalDari(a, m - 1, pakaiDraft);
}
function hitung(a, m, pakaiDraft){
  const awal = awalDari(a, m, pakaiDraft);
  const akhir = akhirDari(a, m, pakaiDraft);
  if (akhir === null) return { awal, akhir:null, volume:null, harga:null, salah:false };
  const volume = akhir - awal;
  if (volume < 0) return { awal, akhir, volume, harga:null, salah:true };
  const dariSheet = a.rp && a.rp[m] != null && !(pakaiDraft && kunci(a, m) in draft);   // tagihan resmi dari sheet bila ada
  return { awal, akhir, volume, harga: dariSheet ? Number(a.rp[m]) : (volume > 0 ? volume * tarifUntuk(a.id) + ADMIN : 0), salah:false };
}

function daftarTampil(){
  const q = (document.getElementById('cari-anggota').value || '').trim().toLowerCase();
  const dasar = q ? ANGGOTA.filter(a => a.id.toLowerCase().includes(q) || a.nama.toLowerCase().includes(q)) : ANGGOTA;
  return filterCat === 'semua' ? dasar : dasar.filter(a => cocokFilter(a, bulanInput()));   // filter Belum dicatat / Sudah / Perlu dicek
}
const totalHalaman = () => Math.max(1, Math.ceil(daftarTampil().length / PER_HALAMAN));
function perbaruiIkonCatat(){
  const j = new Date().getHours();
  document.getElementById('cat-ikon').textContent = j >= 4 && j < 11 ? '🌅' : j < 15 && j >= 11 ? '☀️' : j >= 15 && j < 18 ? '🌇' : '🌙';
}
function perbaruiTotalArea(){
  if (!petugas) return;
  const m = bulanInput();
  let tot = 0, tag = 0;
  ANGGOTA.forEach(a => { const h = hitung(a, m, true); if (h.volume !== null && !h.salah){ tot += h.volume; tag += h.harga || 0; } });
  document.getElementById('total-area').textContent = tot + ' m³';
  document.getElementById('total-tagihan').textContent = rp(tag);
  perbaruiProgres();
}
/* Progres pencatatan bulan terpilih: stan akhir sudah terisi (termasuk yang belum disimpan) */
function perbaruiProgres(){
  const m = bulanInput(), y = ANGGOTA.length;
  const belum = ANGGOTA.filter(a => hitung(a, m, true).akhir === null);
  const x = y - belum.length, pct = y ? Math.round(x / y * 100) : 0;
  document.getElementById('pc-bulan').textContent = BULAN[m];
  document.getElementById('pc-teks').textContent = `sudah ${x} dari ${y} anggota (${pct}%)`;
  document.getElementById('pc-isi').style.width = pct + '%';
  document.getElementById('progres-cat').classList.toggle('selesai', y > 0 && !belum.length);
  const tb = document.getElementById('pc-tombol'), dft = document.getElementById('pc-daftar');
  tb.disabled = !belum.length;
  if (!belum.length) dft.classList.remove('tampil');
  tb.textContent = !belum.length ? (y ? '✓ Semua anggota sudah dicatat' : 'Tidak ada anggota') : (dft.classList.contains('tampil') ? 'Sembunyikan daftar' : `Lihat yang belum dicatat (${belum.length})`);
  dft.innerHTML = belum.map(a => `<button type="button" class="pc-chip" data-id="${esc(a.id)}"><b>${esc(a.id)}</b> ${esc(a.nama)}</button>`).join('');
}
document.getElementById('pc-tombol').addEventListener('click', () => {
  document.getElementById('pc-daftar').classList.toggle('tampil');
  perbaruiProgres();
});
document.getElementById('pc-daftar').addEventListener('click', e => {      // ketuk nama = langsung ke baris anggota itu
  const c = e.target.closest('.pc-chip');
  if (!c) return;
  document.getElementById('cari-anggota').value = c.dataset.id;
  halamanCatat = 1; renderInput();
  const inp = document.querySelector('#isi-input .in-akhir');
  if (inp){ inp.scrollIntoView({ behavior:'smooth', block:'center' }); inp.focus(); }
});
const bulanInput = () => Number(document.getElementById('bulan-input').value);


/* ---- Tampilan HP: daftar cepat "salin dari buku catatan" (satu baris per anggota, Enter = kolom berikutnya) ---- */
let filterCat = 'semua';
const KUNCI_DRAF = () => 'hippam_draf_' + (petugas ? petugas.nama : '') + '_' + tahunCatat;
function simpanDrafLokal(){
  try{ if (Object.keys(draft).length) localStorage.setItem(KUNCI_DRAF(), JSON.stringify(draft)); else localStorage.removeItem(KUNCI_DRAF()); }catch(e){}
}
function pulihkanDraf(){
  try{
    const t = JSON.parse(localStorage.getItem(KUNCI_DRAF()) || '{}'); let n = 0;
    Object.keys(t).forEach(k => {
      const [id, m] = k.split('|'), a = ANGGOTA.find(x => x.id === id);
      if (!a || !/^\d{0,6}$/.test(String(t[k]))) return;
      const simpan = a.akhir[Number(m)] === null ? '' : String(a.akhir[Number(m)]);
      if (String(t[k]) !== simpan){ draft[k] = String(t[k]); n++; }
    });
    return n;
  }catch(e){ return 0; }
}
function rataPakai(a, m){            // rata-rata pemakaian maks. 3 bulan sebelumnya yang sudah tercatat
  const v = [];
  for (let k = m - 1; k >= 0 && v.length < 3; k--){ const h = hitung(a, k, false); if (h.volume !== null && !h.salah) v.push(h.volume); }
  return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null;
}
function cekCat(a, m){               // s: belum | ok | draf | cek (t: salah | waspada)
  const h = hitung(a, m, true);
  if (h.akhir === null) return { s:'belum', h };
  if (h.salah) return { s:'cek', t:'salah', h, pesan:'Lebih kecil dari stan awal, periksa lagi' };
  const r = rataPakai(a, m), rs = r === null ? '' : r.toFixed(1).replace('.', ',');
  if (r !== null && r > 0 && h.volume > r * 2.5 && h.volume > 5) return { s:'cek', t:'waspada', h, pesan:`${h.volume} m³ · jauh di atas rata-rata ${rs} m³. Salah ketik atau bocor?` };
  if (h.volume === 0 && r !== null && r > 0) return { s:'cek', t:'waspada', h, pesan:'0 m³ · pastikan meter memang tidak bergerak' };
  const draf = kunci(a, m) in draft;
  return { s: draf ? 'draf' : 'ok', h, pesan: `${h.volume} m³` + (h.harga !== null ? ' · ' + rp(h.harga) : '') + (draf ? '' : ' · tersimpan') };
}
const kelasCat = c => c.s === 'cek' ? c.t : c.s;
function cocokFilter(a, m){
  const s = cekCat(a, m).s;
  return filterCat === 'semua' || (filterCat === 'belum' ? s === 'belum' : filterCat === 'cek' ? s === 'cek' : s !== 'belum');
}
function renderDaftarCepat(){              // membangun ulang daftar baris
  const box = document.getElementById('kartu-catat'); if (!box) return;
  const m = bulanInput();
  if (halamanCatat > totalHalaman()) halamanCatat = totalHalaman();
  const mulai = (halamanCatat - 1) * PER_HALAMAN, L = daftarTampil().slice(mulai, mulai + PER_HALAMAN);
  box.innerHTML = L.length ? `<div class="kc-list">${L.map(a => {
    const c = cekCat(a, m), k = kunci(a, m);
    const nilai = k in draft ? draft[k] : (a.akhir[m] === null ? '' : a.akhir[m]);
    return `<div class="kc-r ${kelasCat(c)}" data-id="${esc(a.id)}"><span class="kc-no">${ANGGOTA.indexOf(a) + 1}</span><span class="kc-nm">${esc(a.nama)}</span>
      <input type="text" inputmode="numeric" enterkeyhint="next" maxlength="6" placeholder="isi" autocomplete="off" aria-label="Stan akhir ${esc(a.id)}" value="${esc(nilai)}">
      <span class="kc-sub">${esc(a.id)} · awal <b>${esc(String(c.h.awal).padStart(6, '0'))}</b></span><span class="kc-info">${esc(c.pesan || '')}</span></div>`;
  }).join('')}</div>` : '<div class="kc-list"><div class="kc-kosong">Tidak ada anggota pada filter/pencarian ini.</div></div>';
  segarKartuRingan();
}
function segarKartuRingan(){        // progres, filter, dan bar simpan (tanpa membangun ulang baris, agar fokus keyboard tetap)
  const chips = document.getElementById('chip-cat'); if (!chips) return;
  const m = bulanInput();
  const cnt = f => ANGGOTA.filter(x => { const s = cekCat(x, m).s; return f === 'semua' || (f === 'belum' ? s === 'belum' : f === 'cek' ? s === 'cek' : s !== 'belum'); }).length;
  chips.innerHTML = [['semua','Semua'],['belum','Belum dicatat'],['sudah','Sudah'],['cek','Perlu dicek']]
    .map(([f, l]) => `<button type="button" class="kc-chip${filterCat === f ? ' on' : ''}" data-f="${f}">${l} (${cnt(f)})</button>`).join('');
  const tot = ANGGOTA.length, sdh = tot - ANGGOTA.filter(a => hitung(a, m, true).akhir === null).length;
  document.getElementById('kc-prog-teks').textContent = `${BULAN[m]}: ${sdh} dari ${tot} anggota sudah dicatat`;
  document.getElementById('kc-prog-isi').style.width = (tot ? sdh / tot * 100 : 0) + '%';
  document.getElementById('kc-prog').classList.toggle('selesai', tot > 0 && sdh === tot);
  const n = Object.keys(draft).length, salah = jumlahSalah();
  const sb = document.getElementById('sb-simpan'), sbar = document.getElementById('simpan-bar-cat');
  sbar.classList.toggle('tunda', n > 0); sbar.classList.toggle('aman', n === 0);
  sb.textContent = `Simpan (${n})`; sb.disabled = !n || salah > 0;
  document.getElementById('sb-ket').textContent = !n ? '✓ Semua data sudah tersimpan di server' : (salah ? `${salah} stan salah, perbaiki dulu` : `⚠ ${n} data BELUM terkirim. Tekan Simpan`);
}
function setDraftAkhir(a, m, teks){
  const tersimpan = a.akhir[m] === null ? '' : String(a.akhir[m]);
  if (teks === tersimpan) delete draft[kunci(a, m)]; else draft[kunci(a, m)] = teks;
}
(function(){
  const box = document.getElementById('kartu-catat');
  box.addEventListener('input', e => {
    const inp = e.target.closest('input'); if (!inp) return;
    inp.value = inp.value.replace(/\D/g, '').slice(0, 6);
    const row = inp.closest('.kc-r'), a = ANGGOTA.find(x => x.id === row.dataset.id), m = bulanInput();
    setDraftAkhir(a, m, inp.value);
    const c = cekCat(a, m);
    row.className = 'kc-r fok ' + kelasCat(c);
    row.querySelector('.kc-info').textContent = c.pesan || '';
    const tr = document.querySelector('#isi-input tr[data-id="' + a.id.replace(/"/g, '') + '"]'); if (tr) isiBarisHitung(tr);
    perbaruiTotalArea(); perbaruiStatus(); segarKartuRingan();
  });
  box.addEventListener('keydown', e => {       // Enter = ke kolom kosong berikutnya
    if (e.key !== 'Enter' || !e.target.closest('input')) return;
    e.preventDefault();
    const semua = [...box.querySelectorAll('input')], k = semua.indexOf(e.target);
    const nx = semua.slice(k + 1).find(x => x.value === '') || semua[k + 1];
    if (nx){ nx.focus(); nx.scrollIntoView({ block:'center', behavior:'smooth' }); }
    else if (halamanCatat < totalHalaman()){          // baris terakhir halaman: lanjut ke halaman berikutnya
      halamanCatat++; renderInput();
      const ins = [...box.querySelectorAll('input')], f = ins.find(x => x.value === '') || ins[0];
      if (f){ f.focus(); window.scrollTo({ top:0 }); }
    } else e.target.blur();
  });
  box.addEventListener('focusin', e => {
    box.querySelectorAll('.kc-r.fok').forEach(x => x.classList.remove('fok'));
    const r = e.target.closest('.kc-r'); if (r) r.classList.add('fok');
  });
  document.getElementById('chip-cat').addEventListener('click', e => { const f = e.target.dataset.f; if (f){ filterCat = f; halamanCatat = 1; renderInput(); } });
  document.getElementById('sb-simpan').addEventListener('click', () => document.getElementById('btn-simpan').click());
})();
function isiBarisHitung(tr){
  const a = ANGGOTA.find(x => x.id === tr.dataset.id);
  const m = bulanInput();
  const h = hitung(a, m, true);
  const input = tr.querySelector('.in-akhir');
  tr.querySelector('.awal').textContent = h.awal;
  tr.querySelector('.vol').textContent = h.volume === null ? '-' : (h.salah ? 'Salah' : h.volume);
  tr.querySelector('.hrg').textContent = h.harga === null ? '-' : rp(h.harga);
  input.classList.toggle('salah', h.salah);
  const diubah = kunci(a, m) in draft;
  input.classList.toggle('ubah', !h.salah && diubah);
  let kelas = 'valid', teks = '✓ Valid';
  if (h.salah){ kelas = 'salah'; teks = 'Salah'; }
  else if (diubah){ kelas = 'ubah'; teks = 'Diubah'; }
  else if (h.akhir === null){ kelas = 'kosong'; teks = 'Kosong'; }
  tr.querySelector('.st').innerHTML = `<span class="pil-st ${kelas}">${teks}</span>`;
  tr.querySelector('.kebab').disabled = !diubah;
}

function renderInput(){
  const m = bulanInput();
  const daftar = daftarTampil();
  if (halamanCatat > totalHalaman()) halamanCatat = totalHalaman();
  const mulai = (halamanCatat - 1) * PER_HALAMAN;
  const baris = daftar.slice(mulai, mulai + PER_HALAMAN);
  const tbody = document.getElementById('isi-input');
  if (!baris.length){
    tbody.innerHTML = `<tr class="tr-kosong"><td colspan="9" class="kosong">${ANGGOTA.length ? 'Tidak ada anggota yang cocok dengan pencarian.' : 'Tidak ada anggota pada area ini.'}</td></tr>`;
  } else {
    tbody.innerHTML = baris.map(a => {
      const k = kunci(a, m);
      const nilai = k in draft ? draft[k] : (a.akhir[m] === null ? '' : a.akhir[m]);
      return `<tr data-id="${esc(a.id)}">
        <td data-label="No" class="no">${ANGGOTA.indexOf(a) + 1}</td>
        <td data-label="ID Anggota" class="idc">${esc(a.id)}</td>
        <td data-label="Nama" class="nmc">${esc(a.nama)}</td>
        <td data-label="Stan Awal" class="c awal"></td>
        <td data-label="Stan Akhir" class="c col-aktif"><input class="in-akhir" type="text" inputmode="numeric" maxlength="6" placeholder="isi" aria-label="Stan akhir ${esc(a.id)}" value="${nilai}"></td>
        <td data-label="Volume (m³)" class="c vol"></td>
        <td data-label="Harga (Rp.)" class="angka hrg"></td>
        <td data-label="Status" class="c st"></td>
        <td class="kol-k"><button type="button" class="kebab" title="Batalkan perubahan baris ini" aria-label="Batalkan perubahan baris">⋮</button></td></tr>`;
    }).join('');
    tbody.querySelectorAll('tr').forEach(isiBarisHitung);
  }
  const jml = daftarTampil().length, awalBaris = jml ? mulai + 1 : 0, akhirBaris = Math.min(mulai + PER_HALAMAN, jml);
  document.getElementById('info-halaman').textContent = `Halaman ${halamanCatat} dari ${totalHalaman()} · baris ${awalBaris}-${akhirBaris} dari ${jml}`;
  document.getElementById('btn-prev').disabled = halamanCatat <= 1;
  document.getElementById('btn-next').disabled = halamanCatat >= totalHalaman();
  perbaruiTotalArea();
  renderDaftarCepat();
}

// Stan akhir: hanya angka, maksimal 6 digit
document.getElementById('isi-input').addEventListener('input', e => {
  const input = e.target.closest('.in-akhir');
  if (!input) return;
  input.value = input.value.replace(/\D/g, '').slice(0, 6);
  const tr = input.closest('tr');
  const a = ANGGOTA.find(x => x.id === tr.dataset.id);
  const m = bulanInput();
  const tersimpan = a.akhir[m] === null ? '' : String(a.akhir[m]);
  if (input.value === tersimpan) delete draft[kunci(a, m)];
  else draft[kunci(a, m)] = input.value;
  isiBarisHitung(tr);
  perbaruiTotalArea();
  perbaruiStatus();
  segarKartuRingan();
});
// Enter = pindah ke kolom stan akhir berikutnya
document.getElementById('isi-input').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.classList.contains('in-akhir')) return;
  e.preventDefault();
  const semua = [...document.querySelectorAll('#isi-input .in-akhir')];
  const berikut = semua[semua.indexOf(e.target) + 1];
  if (berikut) berikut.focus();
});
document.getElementById('btn-prev').addEventListener('click', () => { if (halamanCatat > 1){ halamanCatat--; renderInput(); } });
document.getElementById('btn-next').addEventListener('click', () => { if (halamanCatat < totalHalaman()){ halamanCatat++; renderInput(); } });
document.getElementById('bulan-input').addEventListener('change', () => { halamanCatat = 1; renderInput(); });
document.getElementById('cari-anggota').addEventListener('input', () => { halamanCatat = 1; renderInput(); });
document.getElementById('isi-input').addEventListener('click', e => {
  const tb = e.target.closest('.kebab');
  if (!tb || tb.disabled) return;
  const tr = tb.closest('tr');
  const a = ANGGOTA.find(x => x.id === tr.dataset.id);
  delete draft[kunci(a, bulanInput())];
  const nilai = a.akhir[bulanInput()];
  tr.querySelector('.in-akhir').value = nilai === null ? '' : nilai;
  isiBarisHitung(tr); perbaruiTotalArea(); perbaruiStatus(); renderDaftarCepat();
});
document.getElementById('btn-refresh').addEventListener('click', () => {
  if (Object.keys(draft).length && !confirm('Buang perubahan yang belum disimpan dan muat ulang data?')) return;
  Object.keys(draft).forEach(k => delete draft[k]);
  renderInput(); renderRekapCatat(); perbaruiStatus();
  tampilToast('Data dimuat ulang');
});
document.getElementById('btn-cetak-lembar').addEventListener('click', () => cetakHalaman('lembar'));

/* Status & simpan */
function jumlahSalah(){
  return Object.keys(draft).filter(k => {
    const [id, m] = k.split('|');
    const a = ANGGOTA.find(x => x.id === id);
    return a && hitung(a, Number(m), true).salah;
  }).length;
}
function setStatus(kelas, teks){
  const el = document.getElementById('status-simpan');
  el.className = 'status-bar ' + kelas;
  el.textContent = teks;
}
function perbaruiStatus(){
  simpanDrafLokal();
  const n = Object.keys(draft).length;
  if (n === 0){ setStatus('warn', '⚠️ Belum ada nilai stan akhir yang diisi/diubah'); return; }
  const salah = jumlahSalah();
  if (salah) setStatus('err', `❌ ${salah} stan akhir lebih kecil dari stan awal. Periksa kembali sebelum menyimpan.`);
  else setStatus('ubah', `✏️ ${n} perubahan belum disimpan`);
}
document.getElementById('btn-simpan').addEventListener('click', async () => {
  const n = Object.keys(draft).length;
  if (n === 0){ setStatus('warn', '⚠️ Belum ada nilai stan akhir yang diisi/diubah'); return; }
  if (jumlahSalah()){ perbaruiStatus(); return; }

  const kirim = Object.keys(draft).map(k => {
    const [id, m] = k.split('|');
    return { id, bulan: BULAN[Number(m)], stanAkhir: draft[k] === '' ? null : Number(draft[k]) };
  });
  if (!URL_ADMIN23){ setStatus('err', '❌ URL_ADMIN23 belum diisi.'); return; }
  if (URL_ADMIN23){
    setStatus('ubah', 'Mengirim ke server...');
    try{
      const r = await panggilGAS(URL_ADMIN23, tambahKred({ action:'simpan_stan', petugas:petugas.nama, tahun:tahunCatat, data:JSON.stringify(kirim) }));
      if (!sukesGAS(r)){ setStatus('err', '❌ ' + ((r && r.error) || 'Server menolak data.') + ' Perubahan belum tersimpan.'); return; }
    }catch(err){ setStatus('err', '❌ Server tidak dapat dihubungi. Perubahan belum tersimpan.'); return; }
  }

  Object.keys(draft).forEach(k => {
    const [id, m] = k.split('|');
    ANGGOTA.find(x => x.id === id).akhir[Number(m)] = draft[k] === '' ? null : Number(draft[k]);
    delete draft[k];
  });
  simpanDrafLokal();   // draf lokal ikut dibersihkan setelah terkirim
  renderInput();
  renderRekapCatat();
  setStatus('ok', `✅ ${n} perubahan berhasil disimpan`);
});
window.addEventListener('beforeunload', e => {
  if (Object.keys(draft).length){ e.preventDefault(); e.returnValue = ''; }
});

/* Rekap bulanan siap cetak A4 (hanya data yang sudah disimpan) */
const IK_MATA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 5C6.5 5 2.5 9 1 12c1.5 3 5.5 7 11 7s9.5-4 11-7c-1.5-3-5.5-7-11-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-2.2a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z"/></svg>';
const IK_PIN = '<svg class="ik-pin" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>';
const tanggalPanjang = () => new Date().toLocaleDateString('id-ID', { day:'numeric', month:'long', year:'numeric' });
function renderRekapCatat(){
  if (!petugas) return;
  const m = Number(document.getElementById('bulan-rekap').value);
  let totVol = 0, totHarga = 0;
  const baris = ANGGOTA.map((a, i) => {
    const h = hitung(a, m, false);
    if (h.volume !== null && !h.salah){ totVol += h.volume; totHarga += h.harga; }
    return `<tr><td>${i + 1}</td><td>${esc(a.id)}</td><td>${esc(a.nama)}</td>
      <td class="c">${h.awal}</td>
      <td class="c">${h.akhir === null ? '-' : h.akhir}</td>
      <td class="c"><span class="pil-pakai">${h.volume === null ? '-' : h.volume}</span></td>
      <td class="angka">${h.harga === null ? '-' : rp(h.harga)}</td>
      <td class="c kol-ceklist">${i + 1}</td>
      <td class="kol-aksi"><button type="button" class="mata" data-i="${i}" aria-label="Lihat detail ${esc(a.nama)}">${IK_MATA}</button></td></tr>`;
  });
  document.getElementById('isi-rekap-catat').innerHTML = ANGGOTA.length
    ? `<tr class="grup"><td colspan="9">${IK_PIN}WILAYAH ${petugas.nama.toUpperCase()}: ${petugas.wilayah}</td></tr>` + baris.join('')
    : '<tr><td colspan="9" class="kosong">Tidak ada anggota pada area ini.</td></tr>';
  document.getElementById('foot-rekap-catat').innerHTML =
    `<tr><td colspan="5">Total (${ANGGOTA.length} anggota)</td><td class="c">${totVol}</td><td class="angka">${rp(totHarga)}</td><td class="kol-ceklist"></td><td class="kol-aksi"></td></tr>`;
  const thn = new Date().getFullYear();
  document.getElementById('rk-pel').textContent = ANGGOTA.length;
  document.getElementById('rk-vol').textContent = totVol + ' m³';
  document.getElementById('rk-tag').textContent = rp(totHarga);
  document.getElementById('periode-rekap').textContent = BULAN[m];
  document.getElementById('judul-rekap').textContent = `REKAP PENCATATAN METER AIR - ${BULAN[m].toUpperCase()} ${thn}`;
  document.getElementById('petugas-rekap').textContent = `Petugas: ${petugas.nama} | ${petugas.area}`;
  document.getElementById('ttd-tempat').textContent = `${petugas.pendek}, ${tanggalPanjang()}`;
  document.getElementById('ttd-petugas').textContent = petugas.nama;
  const p = document.getElementById('peringatan-rekap');
  const belum = Object.keys(draft).length;
  p.style.display = belum ? 'block' : 'none';
  p.textContent = belum ? `⚠️ Ada ${belum} perubahan di tab Input Pencatatan yang belum disimpan. Rekap hanya memuat data yang sudah disimpan.` : '';
}
document.getElementById('isi-rekap-catat').addEventListener('click', e => {
  const tb = e.target.closest('.mata');
  if (!tb) return;
  const a = ANGGOTA[Number(tb.dataset.i)];
  const h = hitung(a, Number(document.getElementById('bulan-rekap').value), false);
  tampilToast(`${a.nama}: ${h.awal} → ${h.akhir === null ? '-' : h.akhir} | ${h.volume === null ? '-' : h.volume + ' m³'} | ${h.harga === null ? '-' : rp(h.harga)}`);
});
// Menu "Cetak / Simpan PDF"
(function(){
  const tombol = document.getElementById('btn-menu-cetak'), menu = document.getElementById('menu-cetak-isi');
  tombol.addEventListener('click', e => { e.stopPropagation(); menu.classList.toggle('tampil'); });
  document.addEventListener('click', () => menu.classList.remove('tampil'));
  menu.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    menu.classList.remove('tampil');
    cetakHalaman('rekap-catat', b.dataset.mode === 'pdf');
  });
})();

/* Lembar pencatatan (formulir kosong untuk dibawa ke lapangan) */
function renderLembar(){
  const m = bulanInput();
  const thn = new Date().getFullYear();
  const baris = ANGGOTA.map((a, i) => {
    const h = hitung(a, m, false);
    return `<tr><td>${i + 1}</td><td>${esc(a.id)}</td><td>${esc(a.nama)}</td><td class="c">${h.awal}</td><td class="c">${h.akhir === null ? '' : h.akhir}</td><td></td></tr>`;
  }).join('');
  document.getElementById('lembar-catat').innerHTML = `
    <div class="kop">
      <b class="kop-nama">HIPPAM "TIRTA KENCANA"</b>
      <span>${esc(ALAMAT_KOP)}</span>
      <h2>LEMBAR PENCATATAN METER AIR - ${BULAN[m].toUpperCase()} ${thn}</h2>
      <p>Petugas: ${esc(petugas.nama)} | ${esc(petugas.area)}</p>
    </div>
    <table class="tabel-lembar">
      <thead><tr><th>No</th><th>ID Anggota</th><th>Nama</th><th>Stan Awal</th><th>Stan Akhir</th><th>Paraf / Ket.</th></tr></thead>
      <tbody>${baris}</tbody>
    </table>
    <div class="catatan"><p>* Tulis stan akhir (maksimal 6 digit), lalu masukkan ke menu Input Pencatatan.</p></div>`;
}

/* =====================================================================
   CETAK / SIMPAN PDF : tiap halaman mencetak bagiannya sendiri.
   Nama berkas PDF diambil dari judul dokumen saat jendela cetak dibuka.
   ===================================================================== */
function cetak(zona, namaBerkas){
  const judulAsli = document.title;
  document.body.dataset.cetak = zona;
  if (namaBerkas) document.title = namaBerkas;
  const selesai = () => {
    delete document.body.dataset.cetak;
    document.title = judulAsli;
    window.removeEventListener('afterprint', selesai);
  };
  window.addEventListener('afterprint', selesai);
  setTimeout(() => window.print(), 60);
}
function cetakHalaman(zona, pdf){
  const thn = new Date().getFullYear();
  let nama = '';
  if (zona === 'struk'){
    renderStruk();
    if (document.getElementById('btn-struk-cetak').disabled){ tampilToast('Struk hanya bisa dicetak setelah status Lunas.'); return; }
    nama = `Struk_${BULAN[Number(document.getElementById('pilih-bulan-struk').value)]}_${tahunStruk}_${DATA.id}`;
  } else if (zona === 'kartu'){
    const kt = document.querySelector('[data-lipat="kartu"]'); if (kt && kt.getAttribute('aria-expanded') !== 'true') bukaLipat('kartu', true);
    nama = `Kartu_Anggota_${DATA.id}`;
  } else if (zona === 'rekap-anggota'){
    nama = `Rekap_Tahunan_${tahunRekap}_${DATA.id}`;
  } else if (zona === 'rekap-catat'){
    renderRekapCatat();
    nama = `Rekap_Bulanan_${BULAN[Number(document.getElementById('bulan-rekap').value)]}_${thn}_${petugas.nama}`;
  } else if (zona === 'lembar'){
    renderLembar();
    nama = `Lembar_Pencatatan_${BULAN[bulanInput()]}_${thn}_${petugas.nama}`;
  }
  if (pdf) tampilToast('Pada jendela cetak, pilih tujuan "Simpan sebagai PDF".');
  cetak(zona, nama.replace(/[^\w\-]+/g, '_'));
}
document.getElementById('bulan-rekap').addEventListener('change', renderRekapCatat);

/* =====================================================================
   BAGIAN E : DASHBOARD BENDAHARA (ADMIN 1)
   Data anggota dimuat dari server (DataAnggota) saat Admin 1 login.
   ===================================================================== */
const PER_HAL_BEND = 10;
let bendHal = 1;
let bendSemua = false;     // true saat mencetak: tampilkan semua baris
let bendDaftar = [];       // hasil penyaringan tabel (semua halaman)

const bendBulan = () => Number(document.getElementById('bend-bulan').value);

// Data satu anggota pada satu bulan
function recBend(a, m){
  const h = hitung(a, m, false);
  const ada = h.akhir !== null && !h.salah;
  const tagihan = ada ? h.harga : 0;
  const dibayar = a.dibayar[m] || 0;
  let status;
  if (!ada) status = 'belum-catat';
  else if (tagihan === 0) status = 'nol';
  else status = dibayar >= tagihan ? 'lunas' : (dibayar > 0 ? 'kurang' : 'belum');
  return { a, awal:h.awal, akhir:ada ? h.akhir : null, volume: ada ? h.volume : 0, tagihan, dibayar, status };
}
const LABEL_STATUS = {
  'lunas':       { teks:'Lunas',             kelas:'lunas' },
  'belum':       { teks:'Belum Bayar',       kelas:'belum' },
  'kurang':      { teks:'Kurang Bayar',      kelas:'kurang' },
  'nol':         { teks:'Tidak ada tagihan', kelas:'nol' },
  'belum-catat': { teks:'Belum dicatat',     kelas:'nol' }
};
const badgeBend = s => `<span class="status ${LABEL_STATUS[s].kelas}">${LABEL_STATUS[s].teks}</span>`;

function tampilToast(teks){
  const t = document.getElementById('toast');
  t.textContent = teks;
  t.style.display = 'block';
  clearTimeout(tampilToast.waktu);
  tampilToast.waktu = setTimeout(() => { t.style.display = 'none'; }, 2600);
}

async function mulaiBendahara(){
  if (!URL_BASE_ANGGOTA) throw new Error('URL_BASE_ANGGOTA belum diisi.');
  // Data anggota dan BKU diminta BERSAMAAN (sebelumnya berurutan, jadi waktu tunggu dijumlahkan)
  const [r] = await Promise.all([panggilGAS(URL_BASE_ANGGOTA, tambahKred({ action:'daftar_anggota' })), muatBKUServer()]);
  if (!sukesGAS(r)) throw new Error((r && r.error) || 'Data anggota ditolak server.');
  ANGGOTA_SEMUA = (r.data || []).map(adaptAnggota);
  document.getElementById('nama-bend').textContent = (kredAdmin && kredAdmin.nama) || 'Bendahara';
  tahunBend = Number(r.tahun) || new Date().getFullYear();
  siapkanTahunBayar(r.daftarTahun);               // pilihan tahun di menu Pembayaran + tunggakan tahun-tahun lalu (dimuat di latar)
  const tahun = new Date().getFullYear();
  const sel = document.getElementById('bend-bulan');
  sel.innerHTML = BULAN.map((n, i) => `<option value="${i}">${n} ${tahun}</option>`).join('');
  sel.value = bulanBerjalan;                           // tagihan bulan berjalan sudah dirilis tanggal 1
  document.getElementById('bend-status').value = 'semua';
  document.getElementById('bend-tanggal').textContent =
    new Date().toLocaleDateString('id-ID', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
  bendHal = 1;
  bendSemua = false;
  document.getElementById('bku-periode').value = '';
  isiPilihTahun('rekap-tahun'); isiPilihTahun('lap-tahun');
  renderBend();
  tampilView('bv-dash');
  pindahLayar('v-bend');
}

function renderBend(){
  const m = bendBulan();
  const recs = ANGGOTA_SEMUA.map(a => recBend(a, m));
  const totTagihan = recs.reduce((s, r) => s + r.tagihan, 0);
  const lunas = recs.filter(r => r.status === 'lunas').length;
  const belum = recs.filter(r => r.status === 'belum' || r.status === 'kurang').length;
  const dasar = lunas + belum;
  const pctLunas = dasar ? Math.round(lunas / dasar * 100) : 0;
  const pctBelum = dasar ? 100 - pctLunas : 0;

  document.getElementById('bs-total').textContent = recs.length;
  const pakai = recs.reduce((s, r) => s + (r.volume || 0), 0);
  document.getElementById('bs-pakai').textContent = pakai.toLocaleString('id-ID') + ' m³';
  document.getElementById('bs-pakai-sub').textContent = recs.length ? `rata-rata ${(pakai / recs.length).toLocaleString('id-ID', { maximumFractionDigits:1 })} m³/anggota` : '';
  const tercatat = recs.filter(r => r.status !== 'belum-catat').length;
  document.getElementById('bs-pakai-sub2').textContent = `${tercatat} dari ${recs.length} anggota tercatat`;
  document.getElementById('bs-tagihan').textContent = rp(totTagihan);
  document.getElementById('bs-tagihan-sub').textContent = `${recs.filter(r => r.tagihan > 0).length} anggota ditagih`;
  const dibayar = recs.reduce((s, r) => s + Math.min(r.dibayar || 0, r.tagihan), 0);
  document.getElementById('bs-terbayar').textContent = totTagihan ? Math.round(dibayar / totTagihan * 100) + '%' : '-';
  document.getElementById('bs-terbayar-sub').textContent = totTagihan ? `${rp(dibayar)} dari ${rp(totTagihan)}` : 'Belum ada tagihan';
  document.getElementById('bs-lunas').textContent = lunas;
  document.getElementById('bs-belum').textContent = belum;
  document.getElementById('bs-lunas-pct').textContent = dasar ? `(${pctLunas}%)` : '';
  document.getElementById('bs-belum-pct').textContent = dasar ? `(${pctBelum}%)` : '';
  document.getElementById('sb-lunas-bar').style.width = pctLunas + '%';
  document.getElementById('sb-belum-bar').style.width = pctBelum + '%';
  document.querySelectorAll('.jb-bulan').forEach(e => { e.textContent = BULAN[m] + ' ' + new Date().getFullYear(); });

  // Perubahan total tagihan dibanding bulan sebelumnya
  const dEl = document.getElementById('bs-tagihan-delta');
  const prev = m > 0 ? ANGGOTA_SEMUA.reduce((s, a) => s + recBend(a, m - 1).tagihan, 0) : 0;
  if (prev > 0){
    const d = Math.round((totTagihan - prev) / prev * 100);
    dEl.className = 'delta ' + (d >= 0 ? 'naik' : 'turun');
    dEl.textContent = `${d >= 0 ? '↑' : '↓'} ${Math.abs(d)}%`;
  } else { dEl.className = 'delta'; dEl.textContent = ''; }

  renderBendKeuangan(m);
  renderBendGrafik();
  renderBendDonut(pctLunas);
  renderBendTabel();
}

function renderBendGrafik(){
  const tahun = new Date().getFullYear(), mKini = new Date().getMonth();
  const label = BULAN.map(n => n.slice(0, 3));
  const nilai = BULAN.map((n, i) => i <= mKini ? ANGGOTA_SEMUA.reduce((s, a) => s + recBend(a, i).volume, 0) : null);
  const ada = nilai.filter(v => v !== null);
  const W = 640, H = 250, L = 52, R = 16, T = 36, B = 34;
  const kasar = Math.max(Math.max(...ada), 4) * 1.15 / 4;
  const p = Math.pow(10, Math.floor(Math.log10(kasar)));
  const langkah = Math.ceil(kasar / p) * p;
  const yMax = langkah * 4;
  const x = i => L + (i + 0.5) * (W - L - R) / 12;
  const y = v => T + (H - T - B) * (1 - v / yMax);

  let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Grafik pemakaian air 12 bulan ${tahun}">
    <defs><linearGradient id="gArea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0B63D1" stop-opacity=".35"/><stop offset="1" stop-color="#0B63D1" stop-opacity=".02"/>
    </linearGradient></defs>`;
  for (let k = 0; k <= 4; k++){
    const v = langkah * k, yy = y(v);
    svg += `<line x1="${L}" y1="${yy}" x2="${W - R}" y2="${yy}" stroke="#E3EFFC"/>
            <text x="${L - 8}" y="${yy + 4}" text-anchor="end" font-size="11" fill="#4D6586">${v.toLocaleString('id-ID')}</text>`;
  }
  label.forEach((lb, i) => { svg += `<text x="${x(i)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#4D6586">${lb}</text>`; });
  const titik = ada.map((v, i) => [x(i), y(v)]);
  const garis = titik.map((t, i) => (i ? 'L' : 'M') + t[0] + ' ' + t[1]).join(' ');
  svg += `<path d="${garis} L${titik[titik.length - 1][0]} ${H - B} L${titik[0][0]} ${H - B} Z" fill="url(#gArea)"/>
          <path d="${garis}" fill="none" stroke="#0B63D1" stroke-width="2.5"/>`;
  titik.forEach((t, i) => {
    svg += `<circle cx="${t[0]}" cy="${t[1]}" r="4" fill="#0B63D1" stroke="#fff" stroke-width="2"><title>${BULAN[i]}: ${ada[i].toLocaleString('id-ID')} m³</title></circle>
            <text x="${t[0]}" y="${t[1] - 10}" text-anchor="middle" font-size="11" font-weight="700" fill="#0A2F78">${ada[i].toLocaleString('id-ID')}</text>`;
  });
  svg += '</svg>';
  document.getElementById('grafik-isi').innerHTML = svg;
  document.getElementById('grafik-tahun').textContent = `12 bulan · ${tahun}`;

  const berisi = ada.filter(v => v > 0);
  const rata = berisi.length ? Math.round(berisi.reduce((s, v) => s + v, 0) / berisi.length) : 0;
  document.getElementById('bend-rata').textContent = `${rata.toLocaleString('id-ID')} m³ / bulan`;
}

/* Tunggakan dashboard: tahun-tahun lalu (dari sheet yang dimuat di latar) + tahun berjalan s.d. bulan terpilih */
let TUNGGAK_INI = { jml:0, n:0, bulan:'' };
function tunggakLaluTahun(){
  const hasil = [];
  Object.keys(ANGGOTA_TAHUN).map(Number).filter(y => y < tahunBend).sort((x, y) => x - y).forEach(y => {
    let jml = 0, n = 0;
    (ANGGOTA_TAHUN[y] || []).forEach(a => {
      let s = 0;
      (a.label || []).forEach((l, i) => { if (l === 'belum_bayar' || l === 'kurang') s += Math.max((a.rp[i] || 0) - (a.dibayar[i] || 0), 0); });
      if (s > 0){ jml += s; n++; }
    });
    if (jml > 0) hasil.push({ tahun:y, jml, n });
  });
  return hasil;
}
function tampilTunggakTotal(){
  const b = document.getElementById('bk-tunggak'), sub = document.getElementById('bk-tunggak-sub');
  if (!b || !sub) return;
  const lalu = tunggakLaluTahun();
  const memuat = (TAHUN_BYR || []).some(y => y < tahunBend && !ANGGOTA_TAHUN[y]);
  b.textContent = rp(TUNGGAK_INI.jml + lalu.reduce((s, x) => s + x.jml, 0));
  if (!lalu.length){
    sub.textContent = (TUNGGAK_INI.n ? `${TUNGGAK_INI.n} anggota · s.d. ${TUNGGAK_INI.bulan}` : 'Tidak ada tunggakan') + (memuat ? ' · memuat tahun lalu…' : '');
    return;
  }
  sub.innerHTML = lalu.map(x => `<span class="tg-baris lalu">${x.tahun}: ${rp(x.jml)} · ${x.n} anggota</span>`).join('') +
    `<span class="tg-baris">${tahunBend}: ${TUNGGAK_INI.n ? rp(TUNGGAK_INI.jml) + ' · ' + TUNGGAK_INI.n + ' anggota · s.d. ' + TUNGGAK_INI.bulan : 'tidak ada tunggakan'}</span>`;
}

/* Kartu keuangan, transaksi kas terakhir, dan tunggakan terbesar (dashboard) */
function renderBendKeuangan(m){
  const tahun = new Date().getFullYear();
  // Saldo bulan lalu + Penerimaan - Pengeluaran = Saldo akhir. Transaksi "Saldo Awal" dihitung sebagai saldo awal, bukan penerimaan.
  const ym = `${tahun}-${String(m + 1).padStart(2, '0')}`;
  const bln = BKU.filter(t => t.tgl.slice(0, 7) === ym);
  const net = t => t.masuk - t.keluar;
  const awal = BKU.filter(t => t.tgl.slice(0, 7) < ym).reduce((s, t) => s + net(t), 0)
             + bln.filter(t => t.kat === KAT_SALDO_AWAL).reduce((s, t) => s + net(t), 0);
  const masuk = bln.filter(t => t.kat !== KAT_SALDO_AWAL).reduce((s, t) => s + t.masuk, 0);
  const keluar = bln.filter(t => t.kat !== KAT_SALDO_AWAL).reduce((s, t) => s + t.keluar, 0);
  const saldoAkhir = awal + masuk - keluar, selisih = masuk - keluar;
  const rpS = v => (v < 0 ? '-' : '') + rp(Math.abs(v));
  const per = ANGGOTA_SEMUA.map(a => {
    let jml = 0, bulan = 0;
    for (let i = 0; i <= m; i++){
      const r = recBend(a, i);
      if (r.status === 'belum' || r.status === 'kurang'){ jml += r.tagihan - r.dibayar; bulan++; }
    }
    return { a, jml, bulan };
  }).filter(x => x.jml > 0).sort((x, y) => y.jml - x.jml);
  const totTunggak = per.reduce((s, x) => s + x.jml, 0);
  document.getElementById('bk-awal').textContent = rpS(awal);
  document.getElementById('bk-awal-lbl').textContent = m === 0 ? 'Saldo Awal Tahun' : 'Saldo Bulan Lalu';
  document.getElementById('bk-saldo').textContent = rpS(saldoAkhir);
  document.getElementById('bk-akhir-lbl').textContent = m === new Date().getMonth() ? 'Saldo Saat Ini' : 'Saldo Akhir ' + BULAN[m];
  document.getElementById('bk-surplus').textContent = selisih > 0 ? `Surplus +${rp(selisih)} di ${BULAN[m]}` : selisih < 0 ? `Defisit -${rp(-selisih)} di ${BULAN[m]}` : `Seimbang di ${BULAN[m]}`;
  document.getElementById('bk-masuk').textContent = rp(masuk);
  document.getElementById('bk-keluar').textContent = rp(keluar);
  TUNGGAK_INI = { jml:totTunggak, n:per.length, bulan:BULAN[m] };
  tampilTunggakTotal();
  const akhir = BKU.slice().sort((x, y) => y.tgl.localeCompare(x.tgl) || Number(y.id) - Number(x.id)).slice(0, 5);
  document.getElementById('dash-bku').innerHTML = akhir.length ? akhir.map(t => {
    const mk = t.masuk > 0 && t.keluar === 0;
    return `<div class="dash-item"><span class="ik ${mk ? 'm' : 'k'}">${mk ? '↑' : '↓'}</span>
      <div class="tx"><b>${esc(t.ket || t.kat)}</b><small>${tglIndo(t.tgl)} · ${esc(t.kat)}</small></div>
      <span class="nom ${mk ? 'm' : 'k'}">${mk ? '+' : '-'}${rp(mk ? t.masuk : t.keluar)}</span></div>`;
  }).join('') : '<div class="dash-kosong">Belum ada transaksi kas.</div>';
  document.getElementById('dash-tunggak').innerHTML = per.length ? per.slice(0, 5).map(x => `
    <div class="dash-item"><span class="ik t">!</span>
      <div class="tx"><b>${esc(x.a.nama)}</b><small>${esc(x.a.id)} · ${x.bulan} bulan</small></div>
      <span class="nom t">${rp(x.jml)}</span></div>`).join('') : '<div class="dash-kosong">Tidak ada tunggakan. 🎉</div>';
}

function renderBendDonut(pct){
  const K = 2 * Math.PI * 52;
  document.getElementById('donut-isi').innerHTML = `
    <svg viewBox="0 0 140 140" role="img" aria-label="Tingkat pembayaran ${pct}%">
      <circle cx="70" cy="70" r="52" fill="none" stroke="#E3EFFC" stroke-width="14"/>
      <circle cx="70" cy="70" r="52" fill="none" stroke="#0B63D1" stroke-width="14" stroke-linecap="round"
              stroke-dasharray="${K * pct / 100} ${K}" transform="rotate(-90 70 70)"/>
      <text x="70" y="78" text-anchor="middle" font-size="26" font-weight="800" fill="#0A2F78">${pct}%</text>
    </svg>`;
}

function renderBendTabel(){
  const m = bendBulan();
  const tahun = new Date().getFullYear();
  const filter = document.getElementById('bend-status').value;
  bendDaftar = ANGGOTA_SEMUA.slice().sort(urutId).map(a => recBend(a, m)).filter(r => filter === 'semua' || r.status === filter);

  const totalHal = Math.max(1, Math.ceil(bendDaftar.length / PER_HAL_BEND));
  if (bendHal > totalHal) bendHal = totalHal;
  const mulai = bendSemua ? 0 : (bendHal - 1) * PER_HAL_BEND;
  const baris = bendSemua ? bendDaftar : bendDaftar.slice(mulai, mulai + PER_HAL_BEND);

  document.getElementById('isi-bend').innerHTML = baris.length ? baris.map((r, i) => `
    <tr>
      <td class="c">${mulai + i + 1}</td><td>${esc(r.a.id)}</td><td>${esc(r.a.nama)}</td>
      <td class="c">${r.awal}</td><td class="c">${r.akhir === null ? '-' : r.akhir}</td><td class="c">${r.volume}</td>
      <td class="c">${rp(r.tagihan)}</td><td class="c">${badgeBend(r.status)}</td>
      <td class="c no-print"><button class="btn-detail" data-idx="${mulai + i}">Detail</button></td>
    </tr>`).join('') : '<tr><td colspan="9" class="kosong">Tidak ada data untuk filter ini.</td></tr>';

  document.getElementById('bend-info').textContent = `Halaman ${bendHal} dari ${totalHal}`;
  document.getElementById('bend-prev').disabled = bendHal <= 1;
  document.getElementById('bend-next').disabled = bendHal >= totalHal;
  document.getElementById('bend-judul').textContent = `REKAPITULASI TAGIHAN AIR - ${BULAN[m].toUpperCase()} ${tahun}`;
  document.getElementById('bend-sub').textContent =
    `Filter status: ${document.getElementById('bend-status').selectedOptions[0].textContent} | Jumlah anggota: ${bendDaftar.length}`;
}

/* Interaksi bendahara */
document.getElementById('bend-bulan').addEventListener('change', () => { bendHal = 1; renderBend(); });
document.getElementById('bend-status').addEventListener('change', () => { bendHal = 1; renderBendTabel(); });
document.getElementById('bend-prev').addEventListener('click', () => { if (bendHal > 1){ bendHal--; renderBendTabel(); } });
document.getElementById('bend-next').addEventListener('click', () => { bendHal++; renderBendTabel(); });
document.getElementById('btn-lonceng').addEventListener('click', () => tampilToast('Belum ada pemberitahuan baru.'));

document.getElementById('nav-bend').addEventListener('click', e => {
  const tombol = e.target.closest('button[data-menu]');
  if (!tombol) return;
  const menu = tombol.dataset.menu;
  tutupDrawer();
  if (menu === 'Keluar') keluar();
  else if (tombol.dataset.view) tampilView(tombol.dataset.view);
  else tampilToast(`Menu "${menu}" akan dilengkapi pada tahap berikutnya.`);
});

// Detail tagihan per anggota
document.getElementById('isi-bend').addEventListener('click', e => {
  const tombol = e.target.closest('.btn-detail');
  if (!tombol) return;
  const r = bendDaftar[Number(tombol.dataset.idx)];
  const m = bendBulan();
  const admin = r.volume > 0 ? ADMIN : 0;
  const baris = (k, v) => `<div class="baris-detail"><span>${k}</span><b>${v}</b></div>`;
  document.getElementById('modal-judul').textContent = `Detail Tagihan - ${BULAN[m]}`;
  document.getElementById('modal-badan').innerHTML =
    baris('ID Anggota', esc(r.a.id)) + baris('Nama', esc(r.a.nama)) +
    baris('Stan Awal - Akhir', `${r.awal} - ${r.akhir === null ? '-' : r.akhir}`) +
    baris('Pemakaian', `${r.volume} m³`) + baris('Tarif / m³', rp(r.volume > 0 ? tarifUntuk(r.a.id) : 0)) +
    baris('Tagihan Air', rp(r.tagihan - admin)) + baris('Biaya Admin', rp(admin)) +
    baris('Total Tagihan', rp(r.tagihan)) + baris('Sudah Dibayar', rp(r.dibayar)) +
    baris('Tunggakan', rp(Math.max(r.tagihan - r.dibayar, 0))) + baris('Status', LABEL_STATUS[r.status].teks);
  document.getElementById('modal-bend').classList.remove('konfirmasi');
  document.getElementById('modal-bend').classList.add('tampil');
});
document.getElementById('modal-tutup').addEventListener('click', () => document.getElementById('modal-bend').classList.remove('tampil'));
document.getElementById('modal-bend').addEventListener('click', e => { if (e.target.id === 'modal-bend') e.target.classList.remove('tampil'); });

// Cetak: tampilkan semua baris hasil filter, lalu kembali ke tampilan per halaman
document.getElementById('btn-cetak-bend').addEventListener('click', () => {
  bendSemua = true;
  renderBendTabel();
  window.print();
});
window.addEventListener('afterprint', () => {
  if (bendSemua){ bendSemua = false; renderBendTabel(); }
});

// Export CSV (bisa dibuka di Excel)
document.getElementById('btn-export-bend').addEventListener('click', () => {
  const m = bendBulan();
  const kepala = ['No','ID Anggota','Nama Anggota','Meter Awal','Meter Akhir','Pemakaian (m3)','Total Tagihan','Dibayar','Status'];
  const isi = bendDaftar.map((r, i) => [i + 1, r.a.id, r.a.nama, r.awal, r.akhir === null ? '' : r.akhir, r.volume, r.tagihan, r.dibayar, LABEL_STATUS[r.status].teks]);
  const csv = [kepala, ...isi].map(b => b.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type:'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `rekap-tagihan-${BULAN[m].toLowerCase()}-${new Date().getFullYear()}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
});

/* =====================================================================
   BENDAHARA : MENU, BKU, REKAP PEMAKAIAN AIR, LAPORAN 1 TAHUNAN
   ===================================================================== */
function tampilView(id){
  document.querySelectorAll('#v-bend .bview').forEach(v => v.classList.toggle('aktif', v.id === id));
  document.querySelectorAll('#nav-bend button[data-view]').forEach(b => b.classList.toggle('aktif', b.dataset.view === id));
  if (id === 'bv-bku') renderBKU();
  else if (id === 'bv-rekap') renderRekapAir();
  else if (id === 'bv-lap') renderLaporan();
  else if (id === 'bv-anggota') renderDataAnggota();
  else if (id === 'bv-bayar') renderBayar();
  else if (id === 'bv-info') renderInfoAdmin();
  else if (id === 'bv-atur') renderAtur();
  else if (id === 'bv-profil') renderProfil('b');
  const tb = document.querySelector('#nav-bend button[data-view="' + id + '"]');
  if (tb) document.getElementById('topbar-judul').textContent = tb.dataset.menu;
  // Pilihan bulan hanya berlaku untuk Dashboard dan Tagihan Air
  document.getElementById('bar-bulan').hidden = !(id === 'bv-dash' || id === 'bv-tagihan');
  tutupDrawer();
  window.scrollTo(0, 0);
}

const angka = n => Number(n).toLocaleString('id-ID');
const tglIndo = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
const tglCetakTeks = () => 'Karangtalun, ' + new Date().toLocaleDateString('id-ID', { day:'numeric', month:'long', year:'numeric' });
function isiTglCetak(){ document.querySelectorAll('#v-bend .tgl-cetak').forEach(p => { p.textContent = tglCetakTeks(); }); }

/* =====================================================================
   BENDAHARA : DATA ANGGOTA (per area) & PEMBAYARAN (validasi status Lunas)
   ===================================================================== */
let tahunBend = new Date().getFullYear();
const areaAnggota = id => (/^(JBK|JBE|JBM)/i.test(String(id)) ? 'Jlubang' : 'Karangtalun');
const noUrut = id => {          // 3 digit tengah ID (…-001-…) = no urut/registrasi
  const s = String(id || ''), p = s.split('-');
  if (p.length >= 3 && /^\d+$/.test(p[1])) return Number(p[1]);
  const m = s.match(/-(\d{3})(?:-|$)/) || s.match(/(\d{3})/);
  return m ? Number(m[1]) : 1e9;
};
const urutId = (a, b) => noUrut(a.id) - noUrut(b.id) || String(a.id).localeCompare(String(b.id), 'id', { numeric:true });
const cocokCari = (a, q) => !q || String(a.id).toLowerCase().indexOf(q) >= 0 || String(a.nama).toLowerCase().indexOf(q) >= 0;

function renderDataAnggota(){
  const q = document.getElementById('ang-cari').value.trim().toLowerCase();
  const kel = { Karangtalun:[], Jlubang:[] };
  ANGGOTA_SEMUA.slice().sort(urutId).forEach(a => { if (cocokCari(a, q)) kel[areaAnggota(a.id)].push(a); });
  const total = ANGGOTA_SEMUA.length, nJ = ANGGOTA_SEMUA.filter(a => areaAnggota(a.id) === 'Jlubang').length;
  document.getElementById('ang-ringkas').innerHTML =
    `<span class="chip-ang">Total <b>${total}</b> anggota</span><span class="chip-ang">Area Karangtalun <b>${total - nJ}</b></span><span class="chip-ang">Area Jlubang <b>${nJ}</b></span>`;
  const ket = { Karangtalun:'ID selain JBK, JBE, JBM', Jlubang:'ID berawalan JBK, JBE, JBM' };
  document.getElementById('ang-isi').innerHTML = ['Karangtalun', 'Jlubang'].map(ar => `
    <div class="ang-blok">
      <h3>Area ${ar} <small>${ket[ar]} · ${kel[ar].length} anggota</small></h3>
      <div class="tabel-wrap"><table class="tbl-ang"><thead><tr><th class="c">No</th><th>Nama</th><th>ID Anggota</th></tr></thead><tbody>
        ${kel[ar].length ? kel[ar].map((a, i) => `<tr><td class="c">${i + 1}</td><td>${esc(a.nama)}</td><td><b>${esc(a.id)}</b></td></tr>`).join('')
          : '<tr><td colspan="3" class="kosong">Tidak ada data.</td></tr>'}
      </tbody></table></div>
    </div>`).join('');
}
document.getElementById('ang-cari').addEventListener('input', renderDataAnggota);

/* ---------- Pembayaran: tampilkan isi sel status (AB-AM) dan validasi Lunas ---------- */
const BYR_PER_HAL = 15;
let byrHal = 1, byrDaftar = [];
let byrTahun = new Date().getFullYear();      // tahun yang sedang ditampilkan di menu Pembayaran
const TUNGGAK_LAMA = {};                       // ID anggota -> [tahun lalu yang masih ada tunggakan]
let TAHUN_BYR = [];                            // daftar tahun (sheet DataAnggota_*) yang ada, dipakai juga oleh Laporan Tunggakan Lengkap
let byrSub = 'input';                          // sub-tampilan aktif di menu Pembayaran: 'input' | 'tunggakan'
const daftarByr = () => byrTahun === tahunBend ? ANGGOTA_SEMUA : (ANGGOTA_TAHUN[byrTahun] || null);
const adaTunggakan = a => !!a.label && a.label.some(l => l === 'belum_bayar' || l === 'kurang');
function hitungTunggakLama(){
  Object.keys(TUNGGAK_LAMA).forEach(k => delete TUNGGAK_LAMA[k]);
  Object.keys(ANGGOTA_TAHUN).map(Number).filter(y => y < tahunBend).sort((x, y) => x - y).forEach(y => {
    (ANGGOTA_TAHUN[y] || []).forEach(a => { if (adaTunggakan(a)) (TUNGGAK_LAMA[a.id] = TUNGGAK_LAMA[a.id] || []).push(y); });
  });
}
function siapkanTahunBayar(daftarServer){
  const kal = new Date().getFullYear();
  const th = new Set([tahunBend]);
  (Array.isArray(daftarServer) ? daftarServer : [tahunBend - 1]).forEach(y => { y = Number(y); if (y >= 2000 && y <= kal) th.add(y); });
  const urut = Array.from(th).sort((a, b) => b - a);
  TAHUN_BYR = urut;
  byrTahun = tahunBend;
  const sel = document.getElementById('byr-tahun-pil');
  sel.innerHTML = urut.map(y => '<option value="' + y + '">' + y + '</option>').join('');
  sel.value = String(byrTahun);
  Object.keys(TUNGGAK_LAMA).forEach(k => delete TUNGGAK_LAMA[k]);
  urut.filter(y => y < tahunBend).forEach(y => muatTahunLain(y, () => {
    hitungTunggakLama();
    tampilTunggakTotal();
    if (document.getElementById('bv-bayar').classList.contains('aktif')) renderBayar();
  }, true));
}
function selBayar(a, m){          // isi sel apa adanya + kelas warna + apakah bisa diketuk
  const nilai = a.statusRaw ? a.statusRaw[m] : '', lab = a.label ? a.label[m] : 'belum_ada';
  if (lab === 'lunas') return { teks:'1', kls:'ok', klik:false, judul:(a.tgl && a.tgl[m]) ? 'Dibayar ' + tglBayarTeks(a.tgl[m]) : '' };
  if (lab === 'belum_bayar') return { teks:angka(nilai), kls:'belum', klik:true };
  if (lab === 'kurang') return { teks:angka(nilai), kls:'kurang', klik:true };
  if (String(nilai).trim() === '-') return { teks:'-', kls:'nol', klik:false };
  return { teks:'0', kls:'nol', klik:false };
}
function renderBayar(){
  document.getElementById('byr-tahun').textContent = '· Tahun ' + byrTahun;
  const dasar = daftarByr();
  if (!dasar){        // tahun lain belum selesai dimuat
    muatTahunLain(byrTahun, renderBayar);
    document.getElementById('byr-isi').innerHTML = '<tr><td colspan="14" class="kosong">Memuat data tahun ' + byrTahun + '...</td></tr>';
    document.getElementById('byr-info').textContent = '';
    return;
  }
  const lamaAda = byrTahun === tahunBend ? Object.keys(TUNGGAK_LAMA) : [];
  const ban = document.getElementById('byr-tunggak');
  if (lamaAda.length){
    const th = Array.from(new Set([].concat.apply([], lamaAda.map(k => TUNGGAK_LAMA[k])))).sort((x, y) => x - y);
    ban.innerHTML = '<span><b>⚠ Tunggakan tahun sebelumnya:</b> ' + lamaAda.length + ' anggota (' + th.join(', ') + ')</span> ' +
      th.map(y => '<button class="btn garis" data-th="' + y + '" type="button">Lihat ' + y + '</button>').join(' ');
    ban.hidden = false;
  } else { ban.innerHTML = ''; ban.hidden = true; }
  document.getElementById('byr-kepala').innerHTML = '<tr><th>ID Anggota</th><th>Nama Anggota</th>' + BULAN.map(n => `<th class="c">${n.slice(0, 3)}</th>`).join('') + '</tr>';
  const area = document.getElementById('byr-area').value, saring = document.getElementById('byr-saring').value;
  const q = document.getElementById('byr-cari').value.trim().toLowerCase();
  byrDaftar = dasar.slice().sort(urutId).filter(a => (area === 'semua' || areaAnggota(a.id) === area) && cocokCari(a, q)
    && (saring !== 'belum' || adaTunggakan(a) || (byrTahun === tahunBend && TUNGGAK_LAMA[a.id])));
  const halaman = Math.max(Math.ceil(byrDaftar.length / BYR_PER_HAL), 1);
  byrHal = Math.min(Math.max(byrHal, 1), halaman);
  const mulai = (byrHal - 1) * BYR_PER_HAL;
  document.getElementById('byr-isi').innerHTML = byrDaftar.length
    ? byrDaftar.slice(mulai, mulai + BYR_PER_HAL).map((a, i) => `<tr><td><b>${esc(a.id)}</b>${(byrTahun === tahunBend && TUNGGAK_LAMA[a.id]) ? ' <span class="tag-lama" title="Ada tunggakan tahun ' + TUNGGAK_LAMA[a.id].join(', ') + '">⚠ ' + TUNGGAK_LAMA[a.id].join(', ') + '</span>' : ''}<small class="byr-nama">${esc(a.nama)}</small></td><td>${esc(a.nama)}</td>${
        BULAN.map((n, m) => { const c = selBayar(a, m);
          return `<td class="c byr-sel ${c.kls}"${c.klik ? ` data-i="${mulai + i}" data-m="${m}" role="button" tabindex="0" title="Ketuk untuk menandai Lunas"` : (c.judul ? ` title="${c.judul}"` : '')}>${c.teks}</td>`; }).join('')}</tr>`).join('')
    : `<tr><td colspan="14" class="kosong">Tidak ada anggota yang cocok.</td></tr>`;
  document.getElementById('byr-info').textContent = `Halaman ${byrHal} dari ${halaman} · ${byrDaftar.length} anggota`;
  document.getElementById('byr-prev').disabled = byrHal <= 1;
  document.getElementById('byr-next').disabled = byrHal >= halaman;
}
['byr-area', 'byr-saring'].forEach(id => document.getElementById(id).addEventListener('change', () => { byrHal = 1; renderBayar(); }));
document.getElementById('byr-tahun-pil').addEventListener('change', e => { byrTahun = Number(e.target.value); byrHal = 1; renderBayar(); });
document.getElementById('byr-tunggak').addEventListener('click', e => {
  const b = e.target.closest('button[data-th]');
  if (!b) return;
  byrTahun = Number(b.dataset.th); byrHal = 1;
  document.getElementById('byr-tahun-pil').value = String(byrTahun);
  document.getElementById('byr-saring').value = 'belum';
  renderBayar();
});
document.getElementById('byr-cari').addEventListener('input', () => { byrHal = 1; renderBayar(); });
document.getElementById('byr-prev').addEventListener('click', () => { byrHal--; renderBayar(); });
document.getElementById('byr-next').addEventListener('click', () => { byrHal++; renderBayar(); });
function pilihSelBayar(e){
  const td = e.target.closest('td.byr-sel[data-m]');
  if (td) konfirmasiLunas(byrDaftar[Number(td.dataset.i)], Number(td.dataset.m));
}
document.getElementById('byr-isi').addEventListener('click', pilihSelBayar);
document.getElementById('byr-isi').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); pilihSelBayar(e); } });

function konfirmasiLunas(a, m){
  if (!a) return;
  const maksTgl = hariIni(), minTgl = byrTahun + '-' + String(m + 1).padStart(2, '0') + '-01';   // tidak boleh sebelum tagihan terbit / melewati hari ini
  const awalTgl = maksTgl < minTgl ? minTgl : maksTgl;
  const baris = (k, v) => `<div class="baris-detail"><span>${k}</span><b>${v}</b></div>`;
  const modal = document.getElementById('modal-bend');
  const tag = a.rp[m] || 0;
  const cicilanAda = a.label[m] === 'kurang';
  document.getElementById('modal-judul').textContent = 'Catat Pembayaran';
  document.getElementById('modal-badan').innerHTML =
    baris('ID Anggota', esc(a.id)) + baris('Nama', esc(a.nama)) + baris('Bulan', BULAN[m] + ' ' + byrTahun) +
    baris('Tagihan', rp(tag)) + baris('Isi sel sekarang', angka(a.statusRaw[m])) +
    `<div class="isian-tgl"><label for="byr-tgl">Tanggal bayar (pelunasan penuh)</label><input id="byr-tgl" max="${maksTgl}" min="${minTgl}" type="date" value="${awalTgl}"/></div>
     <p class="byr-peringatan">Sel status di sheet DataAnggota akan diganti menjadi <b>1</b> (Lunas) dan tanggal bayar dicatat di sheet LogBayar. Rumus atau angka cicilan di sel itu ikut tergantikan.</p>
     <p class="pesan-modal" id="byr-pesan"></p>
     <div class="aksi"><button class="btn garis" id="byr-batal" type="button">Batal</button><button class="btn hijau" id="byr-ya" type="button">Ya, Tandai Lunas</button></div>
     <hr class="byr-pisah"/>
     <div class="isian-tgl"><label for="byr-cicilan">Atau catat cicilan (Rp, kurang dari tagihan)</label><input id="byr-cicilan" inputmode="numeric" max="${Math.max(tag - 1, 0)}" min="1" placeholder="Contoh: 15000" step="1" type="number" value="${cicilanAda ? a.statusRaw[m] : ''}"/></div>
     <p class="byr-peringatan">Sel status akan diganti menjadi jumlah ini (status menjadi <b>Kurang Bayar</b>, bukan Lunas), dan ikut tercatat di LogBayar.</p>
     <p class="pesan-modal" id="byr-pesan-cicilan"></p>
     <div class="aksi"><button class="btn hijau garis" id="byr-cicilan-ya" type="button">Simpan Cicilan</button></div>`;
  modal.classList.add('konfirmasi'); modal.classList.add('tampil');
  document.getElementById('byr-batal').onclick = () => modal.classList.remove('tampil');
  document.getElementById('byr-ya').onclick = async () => {
    const ya = document.getElementById('byr-ya'), pesan = document.getElementById('byr-pesan');
    if (!URL_BASE_ANGGOTA){ pesan.textContent = 'URL_BASE_ANGGOTA belum diisi.'; return; }
    const tgl = document.getElementById('byr-tgl').value;
    if (!tgl || tgl < minTgl || tgl > maksTgl){ pesan.textContent = 'Isi tanggal bayar yang valid (tidak boleh melewati hari ini).'; return; }
    ya.disabled = true; pesan.textContent = 'Menyimpan ke sheet...';
    let peringatan = '';
    try{
      const r = await panggilGAS(URL_BASE_ANGGOTA, tambahKred({ action:'set_status', id:a.id, bulan:m, tahun:byrTahun, tgl:tgl }));
      if (!sukesGAS(r)){ pesan.textContent = (r && r.error) || 'Server menolak perubahan.'; ya.disabled = false; return; }
      if (r && r.peringatan) peringatan = r.peringatan;
    }catch(err){ pesan.textContent = (err && err.message) || 'Server tidak terjangkau.'; ya.disabled = false; return; }
    a.statusRaw[m] = 1; a.label[m] = 'lunas'; a.dibayar[m] = a.rp[m];       // perbarui tampilan setelah server sukses
    if (!a.tgl) a.tgl = Array(12).fill('');
    a.tgl[m] = tgl;
    modal.classList.remove('tampil');
    if (byrTahun !== tahunBend) hitungTunggakLama();
    renderBayar(); renderBend();
    tampilToast(peringatan || `${a.nama}: ${BULAN[m]} ditandai Lunas (dibayar ${tglBayarTeks(tgl)}).`);
  };
  document.getElementById('byr-cicilan-ya').onclick = async () => {
    const tombol = document.getElementById('byr-cicilan-ya'), pesan = document.getElementById('byr-pesan-cicilan');
    if (!URL_BASE_ANGGOTA){ pesan.textContent = 'URL_BASE_ANGGOTA belum diisi.'; return; }
    const jumlah = Math.round(Number(document.getElementById('byr-cicilan').value));
    if (!isFinite(jumlah) || jumlah <= 0){ pesan.textContent = 'Isi jumlah cicilan yang valid.'; return; }
    if (tag > 0 && jumlah >= tag){ pesan.textContent = 'Jumlah cicilan harus kurang dari tagihan (' + rp(tag) + '). Gunakan tombol Lunas untuk pelunasan penuh.'; return; }
    tombol.disabled = true; pesan.textContent = 'Menyimpan ke sheet...';
    let peringatan = '';
    try{
      const r = await panggilGAS(URL_BASE_ANGGOTA, tambahKred({ action:'set_cicilan', id:a.id, bulan:m, tahun:byrTahun, jumlah:jumlah }));
      if (!sukesGAS(r)){ pesan.textContent = (r && r.error) || 'Server menolak perubahan.'; tombol.disabled = false; return; }
      if (r && r.peringatan) peringatan = r.peringatan;
    }catch(err){ pesan.textContent = (err && err.message) || 'Server tidak terjangkau.'; tombol.disabled = false; return; }
    a.statusRaw[m] = jumlah; a.label[m] = 'kurang'; a.dibayar[m] = jumlah;  // perbarui tampilan setelah server sukses
    modal.classList.remove('tampil');
    if (byrTahun !== tahunBend) hitungTunggakLama();
    renderBayar(); renderBend();
    tampilToast(peringatan || `${a.nama}: ${BULAN[m]} dicatat cicilan ${rp(jumlah)}.`);
  };
}

/* ---------- Laporan Tunggakan Lengkap (gabung di menu Pembayaran) ---------- */
document.getElementById('byr-sub-pilih').addEventListener('click', e => {
  const b = e.target.closest('button[data-sub]');
  if (!b) return;
  byrSub = b.dataset.sub;
  document.querySelectorAll('#byr-sub-pilih button').forEach(x => x.classList.toggle('aktif', x.dataset.sub === byrSub));
  document.getElementById('byr-sub-input').hidden = byrSub !== 'input';
  document.getElementById('byr-sub-tunggakan').hidden = byrSub !== 'tunggakan';
  if (byrSub === 'tunggakan') renderTunggakanLengkap();
});
function semuaTahunByrSiap(){ return TAHUN_BYR.every(y => y === tahunBend || tahunDimuat[y]); }
function renderTunggakanLengkap(){
  if (!semuaTahunByrSiap()){
    document.getElementById('tgk-isi').innerHTML = '<tr><td class="kosong" colspan="7">Memuat data tahun-tahun sebelumnya...</td></tr>';
    document.getElementById('tgk-foot').innerHTML = '';
    setTimeout(() => { if (byrSub === 'tunggakan') renderTunggakanLengkap(); }, 600);
    return;
  }
  const area = document.getElementById('tgk-area').value;
  const peta = {};                              // id -> { nama, total, bulan, tahunAwal }
  TAHUN_BYR.forEach(th => {
    const daftar = anggotaUntuk(th);
    if (!daftar) return;
    daftar.forEach(a => {
      (a.label || []).forEach((lab, m) => {
        if (lab !== 'belum_bayar' && lab !== 'kurang') return;
        const sisa = (a.rp[m] || 0) - (a.dibayar[m] || 0);
        if (sisa <= 0) return;
        const r = peta[a.id] || (peta[a.id] = { id:a.id, nama:a.nama, total:0, bulan:0, tahunAwal:th });
        r.total += sisa; r.bulan += 1; r.nama = a.nama;
        if (th < r.tahunAwal) r.tahunAwal = th;
      });
    });
  });
  const daftar = Object.values(peta).filter(r => area === 'semua' || areaAnggota(r.id) === area).sort(urutId);
  document.getElementById('tgk-sub').textContent = 'Per ' + new Date().toLocaleDateString('id-ID', { day:'numeric', month:'long', year:'numeric' }) +
    (area === 'semua' ? ' · Semua area' : ' · Area ' + area);
  document.getElementById('tgk-isi').innerHTML = daftar.length
    ? daftar.map((r, i) => `<tr><td class="c">${i + 1}</td><td><b>${esc(r.id)}</b></td><td>${esc(r.nama)}</td><td>${areaAnggota(r.id)}</td>
        <td class="c">${r.bulan}</td><td class="c">${r.tahunAwal}</td><td class="angka">${rp(r.total)}</td></tr>`).join('')
    : '<tr><td class="kosong" colspan="7">Tidak ada tunggakan' + (area === 'semua' ? '' : ' di area ' + area) + '. Semua anggota lunas.</td></tr>';
  const totSemua = daftar.reduce((s, r) => s + r.total, 0);
  document.getElementById('tgk-foot').innerHTML = daftar.length
    ? `<tr><td colspan="6">Total (${daftar.length} anggota menunggak)</td><td class="angka">${rp(totSemua)}</td></tr>` : '';
}
document.getElementById('tgk-area').addEventListener('change', renderTunggakanLengkap);
document.getElementById('tgk-cetak').addEventListener('click', () => {
  if (!semuaTahunByrSiap()){ tampilToast('Data tahun-tahun sebelumnya masih dimuat, coba lagi sesaat lagi.'); return; }
  cetak('tunggakan', ('Laporan_Tunggakan_' + document.getElementById('tgk-area').value).replace(/[^\w\-]+/g, '_'));
});
document.getElementById('tgk-excel').addEventListener('click', () => {
  if (!semuaTahunByrSiap()){ tampilToast('Data tahun-tahun sebelumnya masih dimuat, coba lagi sesaat lagi.'); return; }
  const area = document.getElementById('tgk-area').value;
  const peta = {};
  TAHUN_BYR.forEach(th => {
    const daftar = anggotaUntuk(th);
    if (!daftar) return;
    daftar.forEach(a => {
      (a.label || []).forEach((lab, m) => {
        if (lab !== 'belum_bayar' && lab !== 'kurang') return;
        const sisa = (a.rp[m] || 0) - (a.dibayar[m] || 0);
        if (sisa <= 0) return;
        const r = peta[a.id] || (peta[a.id] = { id:a.id, nama:a.nama, total:0, bulan:0, tahunAwal:th });
        r.total += sisa; r.bulan += 1; r.nama = a.nama;
        if (th < r.tahunAwal) r.tahunAwal = th;
      });
    });
  });
  const daftar = Object.values(peta).filter(r => area === 'semua' || areaAnggota(r.id) === area).sort(urutId);
  const kepala = ['No', 'ID Anggota', 'Nama Anggota', 'Area', 'Jumlah Bulan Menunggak', 'Sejak Tahun', 'Total Tunggakan'];
  const isi = daftar.map((r, i) => [i + 1, r.id, r.nama, areaAnggota(r.id), r.bulan, r.tahunAwal, r.total]);
  unduhCSV('Laporan_Tunggakan_' + area + '.csv', [kepala].concat(isi));
});

/* ---------- Grafik batang (SVG buatan sendiri) ----------
   o: { kategori:[], seri:[{nama, warna, nilai:[], kanan:bool}], fmtKiri, fmtKanan, minKiri }  */
function skalaTick(maks, n){
  const kasar = Math.max(maks, 1) * 1.1 / n;
  const p = Math.pow(10, Math.floor(Math.log10(kasar)));
  const f = kasar / p;
  const langkah = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  return { langkah, yMax: langkah * n };
}
function grafikBatang(o){
  const W = 640, H = 270, L = 52, R = o.fmtKanan ? 56 : 14, T = 14, B = 34, N = 4;
  const kiri = o.seri.filter(s => !s.kanan), kanan = o.seri.filter(s => s.kanan);
  const maksDari = arr => Math.max(1, ...arr.map(s => Math.max(0, ...s.nilai)));
  const sk = skalaTick(maksDari(kiri), N);
  const sr = kanan.length ? skalaTick(maksDari(kanan), N) : null;
  const lebarBand = (W - L - R) / o.kategori.length;
  const lebarBatang = Math.min(16, lebarBand * 0.7 / o.seri.length);
  const y = (v, s) => T + (H - T - B) * (1 - v / s.yMax);
  let svg = '<svg class="grafik-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (o.label || 'Grafik') + '">';
  for (let k = 0; k <= N; k++){
    const yy = y(sk.langkah * k, sk);
    svg += '<line x1="' + L + '" y1="' + yy + '" x2="' + (W - R) + '" y2="' + yy + '" stroke="#E3EFFC"/>' +
      '<text x="' + (L - 8) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="11" fill="#4D6586">' + o.fmtKiri(sk.langkah * k) + '</text>';
    if (sr) svg += '<text x="' + (W - R + 8) + '" y="' + (yy + 4) + '" font-size="11" fill="#4D6586">' + o.fmtKanan(sr.langkah * k) + '</text>';
  }
  o.kategori.forEach((nm, i) => {
    const x0 = L + i * lebarBand + (lebarBand - lebarBatang * o.seri.length) / 2;
    o.seri.forEach((s, j) => {
      const sc = s.kanan ? sr : sk;
      const v = s.nilai[i] || 0;
      const yy = y(v, sc);
      const tinggi = Math.max(0, H - B - yy);
      svg += '<rect x="' + (x0 + j * lebarBatang) + '" y="' + yy + '" width="' + (lebarBatang - 1) + '" height="' + tinggi + '" rx="3" fill="' + s.warna + '"><title>' +
        nm + ' - ' + s.nama + ': ' + (s.kanan ? o.fmtKanan(v) : o.fmtKiri(v)) + '</title></rect>';
    });
    svg += '<text x="' + (L + (i + 0.5) * lebarBand) + '" y="' + (H - 12) + '" text-anchor="middle" font-size="11" fill="#0A2F78">' + nm + '</text>';
  });
  return svg + '</svg>';
}
function donatDua(pct, label){
  const K = 2 * Math.PI * 52, hijau = K * pct / 100;
  return '<svg viewBox="0 0 140 140" role="img" aria-label="' + label + ' ' + pct + ' persen">' +
    '<circle cx="70" cy="70" r="52" fill="none" stroke="#F5B15E" stroke-width="16"/>' +
    '<circle cx="70" cy="70" r="52" fill="none" stroke="#0FB97B" stroke-width="16" stroke-dasharray="' + hijau + ' ' + K + '" transform="rotate(-90 70 70)"/>' +
    '<text x="70" y="78" text-anchor="middle" font-size="26" font-weight="800" fill="#0A2F78">' + pct + '%</text></svg>';
}
const BLN3 = BULAN.map(n => n.slice(0, 3));
const juta = v => (v / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';

/* ---------- Data pemakaian air per bulan (sumber: data pencatat) ---------- */
const ANGGOTA_TAHUN = {}, tahunDimuat = {};     // data anggota tahun selain tahun berjalan (dimuat sesuai kebutuhan)
const anggotaUntuk = tahun => tahun === new Date().getFullYear() ? ANGGOTA_SEMUA : (ANGGOTA_TAHUN[tahun] || null);
async function muatTahunLain(tahun, ulang, diam){
  if (tahunDimuat[tahun]) return;
  tahunDimuat[tahun] = true;
  if (!diam) tampilToast('Memuat data tahun ' + tahun + '...');
  try{
    const r = await panggilGAS(URL_BASE_ANGGOTA, tambahKred({ action:'daftar_anggota', tahun:tahun }));
    ANGGOTA_TAHUN[tahun] = (sukesGAS(r) && Number(r.tahun) === tahun) ? (r.data || []).map(adaptAnggota) : [];
  }catch(err){ ANGGOTA_TAHUN[tahun] = []; }
  ulang();
}
function dataAir(tahun){
  const daftar = anggotaUntuk(tahun);
  return BULAN.map((nama, m) => {
    if (!daftar) return { nama, vol:0, tagihan:0, bayar:0, sisa:0, belumN:0, dicatat:false, status:'-' };
    const recs = daftar.map(a => recBend(a, m));
    const dicatat = recs.some(r => r.status !== 'belum-catat');
    const vol = recs.reduce((s, r) => s + r.volume, 0);
    const tagihan = recs.reduce((s, r) => s + r.tagihan, 0);
    const bayar = recs.reduce((s, r) => s + Math.min(r.dibayar, r.tagihan), 0);
    const sisa = Math.max(tagihan - bayar, 0);                                   // tagihan bulan ini yang belum terbayar (tidak pernah negatif)
    const belumN = recs.filter(r => r.status === 'belum' || r.status === 'kurang').length;
    let status = '-';
    if (dicatat) status = tagihan === 0 ? 'Tidak ada tagihan' : (bayar >= tagihan ? 'Lunas' : 'Belum Lunas');
    return { nama, vol, tagihan, bayar, sisa, belumN, dicatat, status };
  });
}
/* Sel "Sisa Tagihan" pada Rekap: Lunas / jumlah sisa + jumlah anggota / '-' bila belum dicatat atau tanpa tagihan */
function selSisa(x, berjalan){
  if (!x.dicatat || x.tagihan === 0) return '-';
  const tanda = berjalan ? ' <span class="tag-jalan">berjalan</span>' : '';
  if (x.sisa === 0) return '<span class="status lunas">✓ Lunas</span>' + tanda;
  return '<span class="sisa-ada">' + rp(x.sisa) + '</span> <small class="sisa-n">· ' + x.belumN + ' anggota</small>' + tanda;
}
const badgeLaporan = s => '<span class="status ' + (s === 'Lunas' ? 'lunas' : s === 'Belum Lunas' ? 'belum' : 'nol') + '">' + (s === 'Lunas' ? '✓ ' : '') + s + '</span>';

/* ---------- BKU (Buku Kas Umum) ---------- */
const PER_HAL_BKU = 5;
let BKU = [];
let bkuHal = 1;
let bkuSemua = false;
let bkuEditId = null;

function normBKU(r, i){
  return { id: r.id !== undefined ? r.id : i + 1, tgl:String(r.tgl).slice(0, 10), ket:String(r.ket || ''),
           kat:String(r.kat || 'Lainnya'), masuk:Number(r.masuk) || 0, keluar:Number(r.keluar) || 0 };
}
async function muatBKUServer(){
  if (!URL_ADMIN1){ tampilToast('URL_ADMIN1 belum diisi.'); return false; }
  try{
    const r = await panggilGAS(URL_ADMIN1, tambahKred({ action:'bku_list' }));
    const arr = Array.isArray(r) ? r : (r && Array.isArray(r.data) ? r.data : null);
    if (!arr){ tampilToast((r && r.error) || 'Server BKU menolak permintaan.'); return false; }
    BKU = arr.map(normBKU);
    return true;
  }catch(err){ tampilToast('Server BKU tidak terjangkau.'); return false; }
}
const tahunTersedia = () => {
  const s = new Set([new Date().getFullYear()]);
  BKU.forEach(t => s.add(Number(t.tgl.slice(0, 4))));
  return Array.from(s).sort((a, b) => b - a);
};
function isiPilihTahun(id){
  const sel = document.getElementById(id);
  const lama = sel.value;
  sel.innerHTML = tahunTersedia().map(y => '<option value="' + y + '">' + y + '</option>').join('');
  sel.value = lama && tahunTersedia().map(String).indexOf(lama) >= 0 ? lama : String(new Date().getFullYear());
}
const KAT_SALDO_AWAL = 'Saldo Awal';   // ikut menghitung saldo, TIDAK dihitung sebagai pemasukan periode
function saldoKumulatif(){
  const urut = BKU.slice().sort((a, b) => a.tgl < b.tgl ? -1 : a.tgl > b.tgl ? 1 : a.id - b.id);
  let s = 0; const peta = {};
  urut.forEach(t => { s += t.masuk - t.keluar; peta[t.id] = s; });
  return { urut, peta };
}
function barisBKU(){
  const per = document.getElementById('bku-periode').value;
  const q = document.getElementById('bku-cari').value.trim().toLowerCase();
  const kat = document.getElementById('bku-kat').value;
  return BKU.filter(t => t.tgl.slice(0, 7) === per &&
      (!kat || t.kat === kat) && (!q || t.ket.toLowerCase().indexOf(q) >= 0 || t.kat.toLowerCase().indexOf(q) >= 0))
    .sort((a, b) => a.tgl < b.tgl ? 1 : a.tgl > b.tgl ? -1 : b.id - a.id);
}
function isiPeriodeBKU(){
  const sel = document.getElementById('bku-periode');
  const lama = sel.value;
  let h = '';
  tahunTersedia().slice().reverse().forEach(y => {
    BULAN.forEach((nm, i) => { h += '<option value="' + y + '-' + String(i + 1).padStart(2, '0') + '">' + nm + ' ' + y + '</option>'; });
  });
  sel.innerHTML = h;
  if (lama) sel.value = lama; else sel.selectedIndex = -1;
}
function renderBKU(){
  isiPeriodeBKU();
  const inp = document.getElementById('bku-periode');
  if (!inp.value){
    const akhir = BKU.map(t => t.tgl.slice(0, 7)).sort().pop();
    inp.value = akhir || (new Date().getFullYear() + '-' + String(bulanBerjalan + 1).padStart(2, '0'));
  }
  const per = inp.value;
  const { urut, peta } = saldoKumulatif();
  const bulanIni = BKU.filter(t => t.tgl.slice(0, 7) === per);
  const transaksiBulan = bulanIni.filter(t => t.kat !== KAT_SALDO_AWAL);
  const masuk = transaksiBulan.reduce((s, t) => s + t.masuk, 0);
  const keluar = transaksiBulan.reduce((s, t) => s + t.keluar, 0);
  const saldo = urut.filter(t => t.tgl.slice(0, 7) <= per).reduce((s, t) => s + t.masuk - t.keluar, 0);
  document.getElementById('kas-masuk').textContent = rp(masuk);
  document.getElementById('kas-keluar').textContent = rp(keluar);
  document.getElementById('kas-saldo').textContent = rp(saldo);

  const semua = barisBKU();
  const total = Math.max(1, Math.ceil(semua.length / PER_HAL_BKU));
  if (bkuHal > total) bkuHal = total;
  const mulai = bkuSemua ? 0 : (bkuHal - 1) * PER_HAL_BKU;
  const tampil = bkuSemua ? semua : semua.slice(mulai, mulai + PER_HAL_BKU);
  document.getElementById('isi-bku').innerHTML = tampil.length ? tampil.map((t, i) => `
    <tr${t.kat === KAT_SALDO_AWAL ? ' class="baris-saldo-awal"' : ''}><td class="c">${mulai + i + 1}</td><td>${tglIndo(t.tgl)}</td><td>${esc(t.ket)}</td><td>${esc(t.kat)}</td>
    <td class="angka">${t.masuk ? angka(t.masuk) : '-'}</td><td class="angka">${t.keluar ? angka(t.keluar) : '-'}</td>
    <td class="angka"><b>${angka(peta[t.id])}</b></td>
    <td class="c kol-aksi"><button type="button" class="btn-ikon ubah" data-aksi="ubah" data-id="${t.id}" aria-label="Ubah">${IK_SVG.pensil}</button>
    <button type="button" class="btn-ikon hapus" data-aksi="hapus" data-id="${t.id}" aria-label="Hapus">${IK_SVG.sampah}</button></td></tr>`).join('')
    : '<tr><td colspan="8" class="kosong">Belum ada transaksi pada periode ini.</td></tr>';
  document.getElementById('foot-bku').innerHTML =
    `<tr><td colspan="4">Total periode</td><td class="angka">${angka(masuk)}</td><td class="angka">${angka(keluar)}</td><td class="angka">${angka(saldo)}</td><td class="kol-aksi"></td></tr>`;
  const a = semua.length ? mulai + 1 : 0, b = bkuSemua ? semua.length : Math.min(mulai + PER_HAL_BKU, semua.length);
  document.getElementById('bku-info').textContent = `Menampilkan ${a} – ${b} dari ${semua.length} data` + (semua.some(t => t.kat === KAT_SALDO_AWAL) ? ' · Baris "Saldo Awal" ikut saldo, tidak dihitung sebagai pemasukan.' : '');
  // pager
  let hal = [];
  const dari = Math.max(1, Math.min(bkuHal - 2, total - 4)), sampai = Math.min(total, dari + 4);
  for (let p = dari; p <= sampai; p++) hal.push(p);
  document.getElementById('bku-pager').innerHTML =
    `<button type="button" data-hal="1" ${bkuHal === 1 ? 'disabled="disabled"' : ''}>«</button>` +
    `<button type="button" data-hal="${bkuHal - 1}" ${bkuHal === 1 ? 'disabled="disabled"' : ''}>‹</button>` +
    hal.map(p => `<button type="button" data-hal="${p}" class="${p === bkuHal ? 'aktif' : ''}">${p}</button>`).join('') +
    `<button type="button" data-hal="${bkuHal + 1}" ${bkuHal === total ? 'disabled="disabled"' : ''}>›</button>` +
    `<button type="button" data-hal="${total}" ${bkuHal === total ? 'disabled="disabled"' : ''}>»</button>`;
  // kop cetak
  const [yy, mm] = per.split('-');
  document.getElementById('bku-judul').textContent = `BUKU KAS UMUM - ${BULAN[Number(mm) - 1].toUpperCase()} ${yy}`;
  document.getElementById('bku-sub').textContent = `Total pemasukan ${rp(masuk)} | Total pengeluaran ${rp(keluar)} | Saldo akhir ${rp(saldo)}`;
  isiTglCetak();
}
const IK_SVG = {
  pensil:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17.25V21h3.75L17.8 9.94l-3.75-3.75zM20.7 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75z"/></svg>',
  sampah:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h12l-1 14H7zM9 3h6l1 2h4v2H4V5h4z"/></svg>'
};
/* ---------- Pilihan keterangan: dropdown + saran saat mengetik, dipisah pemasukan / pengeluaran ---------- */
const jenisBKU = () => document.getElementById('bku-f-jenis').value;            // 'masuk' | 'keluar'
const daftarKet = j => (j === 'keluar' ? KET_PENGELUARAN : KET_PEMASUKAN);
function riwayatKet(j){                       // keterangan yang pernah dipakai (jenis sama), paling sering dulu
  const peta = {}, preset = daftarKet(j).map(p => p.ket.toLowerCase());
  BKU.forEach(t => {
    const nominal = j === 'keluar' ? t.keluar : t.masuk, k = String(t.ket || '').trim();
    if (!(nominal > 0) || !k || t.kat === KAT_SALDO_AWAL || preset.indexOf(k.toLowerCase()) >= 0) return;
    const o = peta[k.toLowerCase()] || (peta[k.toLowerCase()] = { ket:k, kat:t.kat, n:0 });
    o.n++; o.kat = t.kat;
  });
  return Object.keys(peta).map(k => peta[k]).sort((a, b) => b.n - a.n || a.ket.localeCompare(b.ket)).slice(0, 15);
}
function isiSaranKet(){
  const j = jenisBKU(), preset = daftarKet(j), riwayat = riwayatKet(j);
  document.getElementById('bku-f-pilih').innerHTML = '<option value="">— Pilih dari daftar —</option>'
    + preset.map((p, i) => `<option value="p${i}">${esc(p.ket)}</option>`).join('')
    + (riwayat.length ? '<optgroup label="Pernah dipakai">' + riwayat.map((r, i) => `<option value="r${i}">${esc(r.ket)}</option>`).join('') + '</optgroup>' : '');
  document.getElementById('bku-ket-saran').innerHTML = preset.concat(riwayat).map(x => `<option value="${esc(x.ket)}"></option>`).join('');
}
function cocokKet(teks, j){
  const t = String(teks || '').trim().toLowerCase();
  return t ? daftarKet(j).concat(riwayatKet(j)).find(x => x.ket.toLowerCase() === t) || null : null;
}
document.getElementById('bku-f-pilih').addEventListener('change', e => {
  const v = e.target.value, j = jenisBKU();
  if (!v) return;
  const x = v.charAt(0) === 'p' ? daftarKet(j)[Number(v.slice(1))] : riwayatKet(j)[Number(v.slice(1))];
  if (x){ document.getElementById('bku-f-ket').value = x.ket; document.getElementById('bku-f-kat').value = x.kat; }
  e.target.value = '';                                  // kembali ke judul agar bisa memilih lagi
});
document.getElementById('bku-f-ket').addEventListener('input', e => {    // ketik/pilih saran yang cocok -> kategori ikut terisi
  const x = cocokKet(e.target.value, jenisBKU());
  if (x) document.getElementById('bku-f-kat').value = x.kat;
});
document.getElementById('bku-f-jenis').addEventListener('change', () => {
  const inp = document.getElementById('bku-f-ket'), lama = jenisBKU() === 'masuk' ? 'keluar' : 'masuk';
  if (cocokKet(inp.value, lama)) inp.value = '';        // isian dari daftar jenis sebelumnya dikosongkan
  isiSaranKet();
});

function bukaFormBKU(id){
  bkuEditId = id || null;
  const t = id ? BKU.find(x => x.id === id) : null;
  document.getElementById('bku-judul-modal').textContent = t ? 'Ubah Transaksi' : 'Tambah Transaksi';
  const per = document.getElementById('bku-periode').value;
  document.getElementById('bku-f-tgl').value = t ? t.tgl : (per ? per + '-01' : '');
  document.getElementById('bku-f-jenis').value = t && t.keluar ? 'keluar' : 'masuk';
  isiSaranKet();
  document.getElementById('bku-f-kat').value = t ? t.kat : 'Air';
  document.getElementById('bku-f-ket').value = t ? t.ket : '';
  document.getElementById('bku-f-jml').value = t ? (t.masuk || t.keluar) : '';
  document.getElementById('bku-f-pesan').textContent = '';
  document.getElementById('modal-bku').classList.add('tampil');
}
const tutupFormBKU = () => document.getElementById('modal-bku').classList.remove('tampil');
document.getElementById('bku-tambah').addEventListener('click', () => bukaFormBKU(null));
document.getElementById('bku-f-batal').addEventListener('click', tutupFormBKU);
document.getElementById('modal-bku').addEventListener('click', e => { if (e.target.id === 'modal-bku') tutupFormBKU(); });
document.getElementById('form-bku').addEventListener('submit', async e => {
  e.preventDefault();
  const pesan = document.getElementById('bku-f-pesan');
  const tgl = document.getElementById('bku-f-tgl').value;
  const ket = document.getElementById('bku-f-ket').value.trim();
  const jml = Math.round(Number(document.getElementById('bku-f-jml').value));
  if (!tgl || !ket || !(jml > 0)){ pesan.textContent = 'Lengkapi tanggal, keterangan, dan jumlah (lebih dari 0).'; return; }
  const jenis = document.getElementById('bku-f-jenis').value;
  const item = { id: bkuEditId || (BKU.reduce((m, t) => Math.max(m, Number(t.id) || 0), 0) + 1),
    tgl, ket, kat: document.getElementById('bku-f-kat').value, masuk: jenis === 'masuk' ? jml : 0, keluar: jenis === 'keluar' ? jml : 0 };
  if (!URL_ADMIN1){ pesan.textContent = 'URL_ADMIN1 belum diisi di template, data tidak bisa disimpan ke sheet.'; return; }
  const tombol = e.target.querySelector('[type=submit]');
  if (tombol) tombol.disabled = true;
  pesan.textContent = 'Menyimpan ke sheet...';
  try{
    const r = await panggilGAS(URL_ADMIN1, tambahKred({ action:'bku_simpan', data:JSON.stringify(item) }));
    if (!sukesGAS(r)){ pesan.textContent = (r && r.error) || 'Server menolak data. Belum tersimpan.'; return; }
  }catch(err){
    pesan.textContent = (err && err.message) || 'Server tidak terjangkau. Transaksi belum tersimpan.'; return;
  }finally{ if (tombol) tombol.disabled = false; }
  // server sudah menjawab sukses: baru perbarui tampilan
  if (bkuEditId) BKU = BKU.map(t => t.id === bkuEditId ? item : t); else BKU.push(item);
  pesan.textContent = '';
  isiPeriodeBKU();
  document.getElementById('bku-periode').value = tgl.slice(0, 7);
  tutupFormBKU(); renderBKU();
  tampilToast('Transaksi tersimpan di sheet.');
});
document.getElementById('isi-bku').addEventListener('click', async e => {
  const b = e.target.closest('button[data-aksi]');
  if (!b) return;
  const id = Number(b.dataset.id);
  if (b.dataset.aksi === 'ubah'){ bukaFormBKU(id); return; }
  if (!confirm('Hapus transaksi ini?')) return;
  if (!URL_ADMIN1){ tampilToast('URL_ADMIN1 belum diisi di template.'); return; }
  try{
    const r = await panggilGAS(URL_ADMIN1, tambahKred({ action:'bku_hapus', id:id }));
    if (!sukesGAS(r)){ tampilToast((r && r.error) || 'Server menolak penghapusan.'); return; }
  }catch(err){ tampilToast((err && err.message) || 'Server tidak terjangkau. Penghapusan belum tersimpan.'); return; }
  BKU = BKU.filter(t => t.id !== id);
  renderBKU();
  tampilToast('Transaksi dihapus dari sheet.');
});
document.getElementById('bku-pager').addEventListener('click', e => {
  const b = e.target.closest('button[data-hal]');
  if (!b || b.disabled) return;
  bkuHal = Number(b.dataset.hal); renderBKU();
});
['bku-periode', 'bku-kat'].forEach(id => document.getElementById(id).addEventListener('change', () => { bkuHal = 1; renderBKU(); }));
document.getElementById('bku-cari').addEventListener('input', () => { bkuHal = 1; renderBKU(); });
document.getElementById('bku-excel').addEventListener('click', () => {
  const per = document.getElementById('bku-periode').value;
  const { peta } = saldoKumulatif();
  const kepala = ['No', 'Tanggal', 'Keterangan', 'Kategori', 'Pemasukan', 'Pengeluaran', 'Saldo'];
  const isi = barisBKU().map((t, i) => [i + 1, tglIndo(t.tgl), t.ket, t.kat, t.masuk, t.keluar, peta[t.id]]);
  unduhCSV('bku-' + per + '.csv', [kepala].concat(isi));
});
function unduhCSV(nama, baris){
  const csv = baris.map(b => b.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type:'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = nama;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

/* ---------- Rekap Pemakaian Air ---------- */
let rekapSemua = false;
let rekapLihatSemua = false;
function renderRekapAir(){
  isiPilihTahun('rekap-tahun');
  const tahun = Number(document.getElementById('rekap-tahun').value);
  if (tahun !== new Date().getFullYear() && !tahunDimuat[tahun]) muatTahunLain(tahun, renderRekapAir);
  const d = dataAir(tahun);
  const totPakai = d.reduce((s, x) => s + x.vol, 0);
  const totTagihan = d.reduce((s, x) => s + x.tagihan, 0);
  const totBayar = d.reduce((s, x) => s + x.bayar, 0);
  const totSisa = d.reduce((s, x) => s + x.sisa, 0);
  const saldo = BKU.filter(t => Number(t.tgl.slice(0, 4)) <= tahun).reduce((s, t) => s + t.masuk - t.keluar, 0);
  document.getElementById('rkb-pakai').textContent = angka(totPakai) + ' m³';
  document.getElementById('rkb-tagihan').textContent = rp(totTagihan);
  document.getElementById('rkb-terima').textContent = rp(totBayar);
  document.getElementById('rkb-saldo').textContent = rp(saldo);
  document.getElementById('rekap-grafik').innerHTML = grafikBatang({
    label:'Grafik pemakaian dan tagihan air', kategori:BLN3, fmtKiri:v => angka(v), fmtKanan:juta,
    seri:[{ nama:'Pemakaian (m³)', warna:'#1C7CF3', nilai:d.map(x => x.vol) },
          { nama:'Tagihan', warna:'#F5B15E', nilai:d.map(x => x.tagihan), kanan:true }] });
  const tampil = rekapSemua || rekapLihatSemua ? d : d.slice(0, 3);
  document.getElementById('isi-rekap-air').innerHTML = tampil.map((x, i) => `
    <tr><td class="c">${i + 1}</td><td class="c">${x.nama}</td><td class="c">${x.dicatat ? angka(x.vol) : '-'}</td>
    <td class="c">${x.dicatat ? rp(x.tagihan) : '-'}</td><td class="c">${x.dicatat ? rp(x.bayar) : '-'}</td>
    <td class="c sel-sisa">${selSisa(x, tahun === new Date().getFullYear() && x.nama === BULAN[new Date().getMonth()])}</td></tr>`).join('');
  document.getElementById('foot-rekap-air').innerHTML =
    `<tr><td colspan="2">Total ${tahun}</td><td class="c">${angka(totPakai)}</td><td class="c">${rp(totTagihan)}</td><td class="c">${rp(totBayar)}</td><td class="c">${rp(totSisa)}</td></tr>`;
  document.getElementById('rekap-semua').textContent = rekapLihatSemua ? 'Ringkas ‹' : 'Lihat Semua ›';
  document.getElementById('rekap-judul').textContent = `REKAP PEMAKAIAN AIR - TAHUN ${tahun}`;
  document.getElementById('rekap-sub').textContent = `Total pemakaian ${angka(totPakai)} m³ | Total tagihan ${rp(totTagihan)} | Total terbayar ${rp(totBayar)} | Sisa tagihan ${rp(totSisa)}`;
  document.getElementById('rekap-posisi').textContent = new Date().toLocaleDateString('id-ID', { day:'numeric', month:'long', year:'numeric' });
  isiTglCetak();
}
document.getElementById('rekap-tahun').addEventListener('change', renderRekapAir);
document.getElementById('rekap-semua').addEventListener('click', () => { rekapLihatSemua = !rekapLihatSemua; renderRekapAir(); });

/* ---------- Laporan 1 Tahunan ---------- */
function renderLaporan(){
  isiPilihTahun('lap-tahun');
  const tahun = Number(document.getElementById('lap-tahun').value);
  if (tahun !== new Date().getFullYear() && !tahunDimuat[tahun]) muatTahunLain(tahun, renderLaporan);
  const masukBln = Array(12).fill(0), keluarBln = Array(12).fill(0);
  BKU.filter(t => Number(t.tgl.slice(0, 4)) === tahun).forEach(t => {
    const m = Number(t.tgl.slice(5, 7)) - 1;
    if (t.kat === KAT_SALDO_AWAL) return;          // saldo awal bukan pemasukan/pengeluaran bulan itu
    masukBln[m] += t.masuk; keluarBln[m] += t.keluar;
  });
  const masuk = masukBln.reduce((s, v) => s + v, 0), keluar = keluarBln.reduce((s, v) => s + v, 0);
  const saldo = BKU.filter(t => Number(t.tgl.slice(0, 4)) <= tahun).reduce((s, t) => s + t.masuk - t.keluar, 0);
  const d = dataAir(tahun);
  const totPakai = d.reduce((s, x) => s + x.vol, 0), totTagihan = d.reduce((s, x) => s + x.tagihan, 0), totBayar = d.reduce((s, x) => s + x.bayar, 0);
  document.getElementById('lp-masuk').textContent = rp(masuk);
  document.getElementById('lp-keluar').textContent = rp(keluar);
  document.getElementById('lp-saldo').textContent = rp(saldo);
  document.getElementById('lap-grafik').innerHTML = grafikBatang({
    label:'Grafik keuangan tahunan', kategori:BLN3, fmtKiri:juta,
    seri:[{ nama:'Pemasukan', warna:'#1C7CF3', nilai:masukBln }, { nama:'Pengeluaran', warna:'#F5B15E', nilai:keluarBln }] });
  const baris = [['Total Pemakaian Air', angka(totPakai) + ' m³'], ['Total Tagihan Anggota', rp(totTagihan)],
    ['Total Terbayar', rp(totBayar)], ['Sisa Tagihan (belum terbayar)', rp(Math.max(totTagihan - totBayar, 0))],
    ['Total Pengeluaran', rp(keluar)], ['Saldo Awal Tahun', rp(saldo - masuk + keluar)]];
  document.getElementById('isi-lap').innerHTML = baris.map((b, i) =>
      `<tr><td class="no-c">${i + 1}</td><td>${b[0]}</td><td class="angka">${b[1]}</td></tr>`).join('') +
    `<tr class="total"><td class="no-c">${baris.length + 1}</td><td>Saldo Akhir Tahun</td><td class="angka">${rp(saldo)}</td></tr>`;
  const tahunKini = new Date().getFullYear(), mKini = new Date().getMonth();
  const sampai = tahun === tahunKini ? mKini : (tahun < tahunKini ? 11 : -1);
  const awalTahun = saldo - masuk + keluar;
  const rpS = v => (v < 0 ? '-' : '') + rp(Math.abs(v));
  let kum = awalTahun; const saldoBln = [];
  document.getElementById('isi-arus').innerHTML = BULAN.map((n, m) => {
    if (m > sampai){ saldoBln.push(null); return `<tr><td>${n}</td><td class="angka">-</td><td class="angka">-</td><td class="angka">-</td><td class="angka">-</td></tr>`; }
    const sel = masukBln[m] - keluarBln[m];
    kum += sel; saldoBln.push(kum);
    return `<tr><td>${n}</td><td class="angka">${rp(masukBln[m])}</td><td class="angka">${rp(keluarBln[m])}</td><td class="angka ${sel < 0 ? 'neg' : ''}">${rpS(sel)}</td><td class="angka">${rpS(kum)}</td></tr>`;
  }).join('');
  document.getElementById('foot-arus').innerHTML =
    `<tr><td>Total ${tahun}</td><td class="angka">${rp(masuk)}</td><td class="angka">${rp(keluar)}</td><td class="angka">${rpS(masuk - keluar)}</td><td class="angka">${rpS(saldo)}</td></tr>`;
  document.getElementById('lap-saldo-grafik').innerHTML = grafikGaris({ label:'Tren saldo kas ' + tahun, kategori:BLN3, nilai:saldoBln, fmt:juta });
  const kat = {};
  BKU.filter(t => Number(t.tgl.slice(0, 4)) === tahun && t.kat !== KAT_SALDO_AWAL && t.keluar > 0).forEach(t => { kat[t.kat] = (kat[t.kat] || 0) + t.keluar; });
  const daftarKat = Object.entries(kat).sort((a, b) => b[1] - a[1]);
  document.getElementById('lap-komposisi').innerHTML = daftarKat.length ? daftarKat.map(([k, v]) => {
    const pk = keluar ? Math.round(v / keluar * 100) : 0;
    return `<div class="komp"><span>${esc(k)}</span><div class="bar"><i style="width:${pk}%"></i></div><b>${rp(v)} <em>${pk}%</em></b></div>`;
  }).join('') : '<p class="dash-kosong">Belum ada pengeluaran pada tahun ini.</p>';
  const surplus = masuk - keluar;
  const rasio = masuk ? Math.round(keluar / masuk * 100) : null;
  const penagihan = totTagihan ? Math.round(totBayar / totTagihan * 100) : null;
  const puncak = d.reduce((b, x) => x.vol > (b ? b.vol : 0) ? { nama:x.nama, vol:x.vol } : b, null);
  const kartuS = (kls, judul, nilai, sub) => `<div class="sorot ${kls}"><small>${judul}</small><b>${nilai}</b><em>${sub}</em></div>`;
  document.getElementById('lap-sorot').innerHTML =
    kartuS(surplus >= 0 ? 'plus' : 'minus', 'Surplus / Defisit', rpS(surplus), surplus >= 0 ? 'Pemasukan lebih besar dari pengeluaran' : 'Pengeluaran melebihi pemasukan') +
    kartuS('', 'Rasio Pengeluaran', rasio === null ? '-' : rasio + '%', 'Pengeluaran dibanding pemasukan') +
    kartuS('', 'Tingkat Penagihan', penagihan === null ? '-' : penagihan + '%', penagihan === null ? 'Belum ada data tagihan' : `${rp(totBayar)} dari ${rp(totTagihan)} · sisa ${rp(Math.max(totTagihan - totBayar, 0))}`) +
    kartuS('', 'Puncak Pemakaian', puncak ? puncak.nama : '-', puncak ? angka(puncak.vol) + ' m³' : 'Belum ada data');
  let lunas = 0, belum = 0;
  {
    for (let m = 0; m < 12; m++) (anggotaUntuk(tahun) || []).forEach(a => { const s = recBend(a, m).status; if (s === 'lunas') lunas++; else if (s === 'belum' || s === 'kurang') belum++; });
  }
  const pct = lunas + belum ? Math.round(lunas / (lunas + belum) * 100) : 0;
  document.getElementById('lap-donat').innerHTML = donatDua(pct, 'Status pembayaran');
  document.getElementById('lap-judul').textContent = `LAPORAN 1 TAHUNAN - ${tahun}`;
  document.getElementById('lap-sub').textContent = 'Rekapitulasi keuangan, pemakaian dan pembayaran dalam 1 tahun';
  isiTglCetak();
}
document.getElementById('lap-tahun').addEventListener('change', renderLaporan);

/* ---------- Cetak per halaman bendahara ---------- */
function cetakBendahara(zona, pdf){
  const thn = new Date().getFullYear();
  let nama = '';
  if (zona === 'bku'){ bkuSemua = true; renderBKU(); nama = 'BKU_' + document.getElementById('bku-periode').value; }
  else if (zona === 'rekap-air'){ rekapSemua = true; renderRekapAir(); nama = 'Rekap_Pemakaian_Air_' + document.getElementById('rekap-tahun').value; }
  else if (zona === 'laporan'){ renderLaporan(); nama = 'Laporan_1_Tahunan_' + document.getElementById('lap-tahun').value; }
  if (pdf) tampilToast('Pada jendela cetak, pilih tujuan "Simpan sebagai PDF".');
  const pulih = () => {
    window.removeEventListener('afterprint', pulih);
    if (bkuSemua || rekapSemua){ bkuSemua = false; rekapSemua = false; renderBKU(); renderRekapAir(); }
  };
  window.addEventListener('afterprint', pulih);
  cetak(zona, (nama || 'Laporan_' + thn).replace(/[^\w\-]+/g, '_'));
}
document.getElementById('bku-cetak').addEventListener('click', () => cetakBendahara('bku'));
document.getElementById('rekap-cetak').addEventListener('click', () => cetakBendahara('rekap-air'));
document.getElementById('lap-cetak').addEventListener('click', () => cetakBendahara('laporan'));

/* Grafik garis sederhana (tren saldo kas). o: { kategori:[], nilai:[angka|null], fmt, label } */
function grafikGaris(o){
  const W = 640, H = 230, L = 60, R = 16, T = 18, B = 32, N = 4;
  const ada = o.nilai.filter(v => v !== null);
  if (!ada.length) return '<p class="dash-kosong">Belum ada data.</p>';
  const mn = Math.min(0, ...ada), mx = Math.max(1, ...ada);
  const sk = skalaTick(mx - mn, N), langkah = sk.langkah;
  const yMin = mn < 0 ? Math.floor(mn / langkah) * langkah : 0;
  const n = Math.max(N, Math.ceil((mx - yMin) / langkah)), yMax = yMin + langkah * n;
  const lb = (W - L - R) / o.kategori.length;
  const x = i => L + (i + 0.5) * lb;
  const y = v => T + (H - T - B) * (1 - (v - yMin) / (yMax - yMin));
  let svg = '<svg class="grafik-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (o.label || 'Grafik') + '">';
  for (let k = 0; k <= n; k++){
    const yy = y(yMin + langkah * k);
    svg += '<line x1="' + L + '" y1="' + yy + '" x2="' + (W - R) + '" y2="' + yy + '" stroke="#E3EFFC"/>' +
      '<text x="' + (L - 8) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="11" fill="#4D6586">' + o.fmt(yMin + langkah * k) + '</text>';
  }
  const pts = [];
  o.nilai.forEach((v, i) => { if (v !== null) pts.push([x(i), y(v), v, i]); });
  svg += '<path d="' + pts.map((t, i) => (i ? 'L' : 'M') + t[0] + ' ' + t[1]).join(' ') + '" fill="none" stroke="#1C7CF3" stroke-width="2.5"/>';
  pts.forEach(t => { svg += '<circle cx="' + t[0] + '" cy="' + t[1] + '" r="4" fill="#1C7CF3" stroke="#fff" stroke-width="2"><title>' + o.kategori[t[3]] + ': ' + rp(t[2]) + '</title></circle>'; });
  o.kategori.forEach((nm, i) => { svg += '<text x="' + x(i) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="11" fill="#0A2F78">' + nm + '</text>'; });
  return svg + '</svg>';
}

/* Menu geser (burger) untuk layar sempit */
const elBend = document.getElementById('v-bend');
function setDrawer(buka){
  elBend.classList.toggle('drawer-buka', buka);
  const b = document.getElementById('btn-burger');
  b.setAttribute('aria-expanded', buka ? 'true' : 'false');
  b.setAttribute('aria-label', buka ? 'Tutup menu' : 'Buka menu');
}
function tutupDrawer(){ setDrawer(false); }
document.getElementById('btn-burger').addEventListener('click', () => setDrawer(!elBend.classList.contains('drawer-buka')));
document.getElementById('drawer-lapis').addEventListener('click', tutupDrawer);
document.addEventListener('keydown', e => { if (e.key === 'Escape') tutupDrawer(); });
elBend.addEventListener('click', e => { const b = e.target.closest('[data-ke]'); if (b) tampilView(b.dataset.ke); });
let swX = 0, swY = 0;
document.addEventListener('touchstart', e => { const t = e.touches[0]; swX = t.clientX; swY = t.clientY; }, { passive:true });
document.addEventListener('touchend', e => {
  if (!elBend.classList.contains('aktif') || window.innerWidth > 1100) return;
  const t = e.changedTouches[0], dx = t.clientX - swX, dy = t.clientY - swY;
  if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  const buka = elBend.classList.contains('drawer-buka');
  if (!buka && dx < 0 && swX > window.innerWidth - 40) setDrawer(true);   // geser dari tepi kanan = buka
  else if (buka && dx > 0) setDrawer(false);                              // geser ke kanan = tutup
}, { passive:true });

/* Riak air saat pintu disentuh */
document.querySelectorAll('.pintu').forEach(function (p){
  p.addEventListener('pointerdown', function (e){
    var r = p.getBoundingClientRect(), sp = document.createElement('span'), d = Math.max(r.width, r.height) * 1.6;
    sp.className = 'riak'; sp.style.width = sp.style.height = d + 'px';
    sp.style.left = (e.clientX - r.left) + 'px'; sp.style.top = (e.clientY - r.top) + 'px';
    p.appendChild(sp); setTimeout(function (){ sp.remove(); }, 850);
  });
});

/* ---------- Kemasan aplikasi HP: tombol di Akun, bar menu bawah ---------- */
document.getElementById('btn-keluar-akun').addEventListener('click', () => { if (confirm('Yakin ingin keluar dari akun?')) keluar(); });
/* Halaman verifikasi struk: dibuka dari QR (?vrf=ID&per=YYYYMM). Data dibaca lewat fetch ke GAS anggota (aksi verifikasi_data),
   sehingga tidak terpengaruh akun Google ganda di browser. Isi diberi lewat textContent (aman dari penyisipan HTML). */
function tampilVerifikasi(r){
  const kotak = document.getElementById('verif-isi');
  kotak.textContent = '';
  const el = (tag, kls, teks) => { const e = document.createElement(tag); if (kls) e.className = kls; if (teks != null) e.textContent = teks; return e; };
  const sah = !!r && r.ok === true && r.sah === true;
  kotak.appendChild(el('p', 'verif-hasil ' + (sah ? 'sah' : 'gagal'), sah ? '\u2713 STRUK SAH' : '\u2717 TIDAK DAPAT DIVERIFIKASI'));
  if (sah){
    [['No. Transaksi', r.trx], ['Nama', r.nama], ['Periode', r.periode], ['Jumlah', r.jumlah], ['Tanggal bayar', r.tgl], ['Status', 'LUNAS']]
      .filter(x => x[1]).forEach(x => { const b = el('div', 'verif-baris'); b.appendChild(el('span', null, x[0])); b.appendChild(el('b', null, x[1])); kotak.appendChild(b); });
  } else {
    kotak.appendChild(el('p', 'verif-baris', (r && r.pesan) || (r && r.error) || 'Struk tidak dapat diperiksa saat ini. Coba lagi nanti.'));
  }
  kotak.appendChild(el('p', 'verif-cat', 'Dicek langsung ke data HIPPAM pada ' + new Date().toLocaleString('id-ID', { day:'numeric', month:'numeric', year:'numeric', hour:'2-digit', minute:'2-digit' }) + '.'));
}
function jalankanVerifikasi(){
  const q = new URLSearchParams(location.search), id = (q.get('vrf') || '').trim(), per = (q.get('per') || '').trim();
  if (!id || !per) return false;
  pindahLayar('v-verif');
  if (!URL_BASE_ANGGOTA){ tampilVerifikasi({ ok:true, sah:false, pesan:'Server belum dikonfigurasi.' }); return true; }
  panggilGAS(URL_BASE_ANGGOTA, { action:'verifikasi_data', id:id, p:per })
    .then(tampilVerifikasi)
    .catch(e => tampilVerifikasi({ ok:true, sah:false, pesan:'Tidak bisa memeriksa saat ini. Periksa sambungan internet lalu muat ulang halaman.' }));
  return true;
}
document.getElementById('verif-portal').addEventListener('click', () => {
  if (window.history && history.replaceState) history.replaceState(null, '', location.pathname);
  pindahLayar('v-portal');
});
/* =====================================================================
   v34 : PENGUMUMAN (lonceng anggota + menu Admin 1), PENGATURAN (Admin 1), PROFIL (Admin 1/2/3)
   Semua data pengumuman & pengaturan bersifat PUBLIK (dibaca anggota tanpa sandi): jangan menulis rahasia.
   ===================================================================== */
const $id = i => document.getElementById(i);
const ATUR_ASLI = { wa1: WA_ADMIN1, wa2: WA_ADMIN2, wa3: WA_ADMIN3, alamat: ALAMAT_KOP };
let PENG_SERVER = null;           // jawaban terakhir pengaturan_baca (termasuk daftar tahun sheet)
let INFO = null, tBukaInfo = 0;                  // pengumuman aktif untuk anggota yang login (null = server belum mendukung)

function fxPesan(el, teks, jenis){ if (!el) return; el.textContent = teks || ''; el.className = 'fx-pesan' + (jenis ? ' ' + jenis : ''); }
function fxTgl(d){ const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
function fxTglPendek(iso){
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? Number(m[3]) + ' ' + BULAN[Number(m[2]) - 1].slice(0, 3) + ' ' + m[1] : '-';
}

/* ---------- Pengaturan: terapkan ke tampilan (kop, ttd, WA) ---------- */
function terapkanPengaturan(pg){
  if (!pg) return;
  WA_ADMIN1 = pg.wa_admin1 || ATUR_ASLI.wa1;
  WA_ADMIN2 = pg.wa_admin2 || ATUR_ASLI.wa2;
  WA_ADMIN3 = pg.wa_admin3 || ATUR_ASLI.wa3;
  ALAMAT_KOP = pg.alamat || ATUR_ASLI.alamat;
  ALAMAT_KUSTOM = !!pg.alamat;
  NAMA_BENDAHARA = pg.bendahara || '';
  document.querySelectorAll('.kop-alamat').forEach(el => { el.textContent = ALAMAT_KOP; });
  document.querySelectorAll('.ttd-nama').forEach(el => { el.textContent = NAMA_BENDAHARA ? NAMA_BENDAHARA : '(................................)'; });
}
function alamatStruk(){ return ALAMAT_KUSTOM ? ALAMAT_KOP : 'Karangtalun, Desa Gedompol, Kec. Donorojo, Pacitan'; }
async function muatPengaturanServer(){
  if (!URL_BASE_ANGGOTA) return null;
  try{
    const r = await panggilGAS(URL_BASE_ANGGOTA, { action:'pengaturan_baca' });
    if (sukesGAS(r)){ PENG_SERVER = r; terapkanPengaturan(r.pengaturan); return r; }
  }catch(err){ /* diam: aplikasi tetap memakai nilai bawaan template */ }
  return null;
}

/* ---------- Pengumuman: sisi anggota (lonceng + panel melayang) ---------- */
const kunciInfo = () => 'hippam_info_' + String((typeof DATA !== 'undefined' && DATA && DATA.id) || '');
function infoDibaca(){ try{ const v = JSON.parse(localStorage.getItem(kunciInfo()) || '[]'); return Array.isArray(v) ? v : []; }catch(e){ return []; } }
function simpanDibaca(a){ try{ localStorage.setItem(kunciInfo(), JSON.stringify(a.slice(-80))); }catch(e){} }
const itemInfo = x => x.id + '|' + (x.ubah || '');
function infoBaru(){ const d = infoDibaca(); return (INFO || []).filter(x => d.indexOf(itemInfo(x)) < 0); }
function perbaruiLonceng(){
  const b = $id('btn-info'); if (!b) return;
  const n = infoBaru().length;
  b.classList.toggle('ada', n > 0);
  b.querySelector('.lb').textContent = n > 9 ? '9+' : String(n);
  b.setAttribute('aria-label', n > 0 ? 'Pengumuman, ' + n + ' baru' : 'Pengumuman');
}
function siapkanInfo(daftar){
  INFO = Array.isArray(daftar) ? daftar : null;
  const b = $id('btn-info'); if (!b) return;
  b.hidden = INFO === null;
  perbaruiLonceng();
}
function renderInfo(){
  const baru = infoBaru().map(itemInfo);
  const kartu = (INFO || []).map(x =>
    '<div class="ip-kartu' + (x.penting ? ' p' : '') + '"><b>' + esc(x.judul) +
    (baru.indexOf(itemInfo(x)) >= 0 ? '<i class="ip-baru">BARU</i>' : '') + '</b>' +
    '<span class="ip-isi">' + esc(x.isi) + '</span>' +
    '<small>' + (x.penting ? 'Penting · ' : '') + 'Berlaku sampai ' + fxTglPendek(x.berakhir) + '</small></div>').join('');
  $id('info-isi').innerHTML = kartu || '<div class="ip-kosong">Belum ada pengumuman.</div>';
}
function bukaInfo(btn){
  const pop = $id('info-pop');
  if (!pop.hidden){ tutupInfo(); return; }
  tutupBantuan();
  renderInfo();
  pop.hidden = false;
  tBukaInfo = Date.now();
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.right = 'auto';
  pop.style.left = Math.round(Math.min(Math.max(10, r.right - w), window.innerWidth - w - 10)) + 'px';
  let atas = Math.round(r.bottom + 10);
  if (atas + h > window.innerHeight - 10) atas = Math.max(10, Math.round(r.top - h - 10));       // tidak muat di bawah tombol: tampil di atasnya
  pop.style.top = atas + 'px';
  btn.setAttribute('aria-expanded', 'true');
}
function tutupInfo(){
  const pop = $id('info-pop'); if (!pop) return;
  const terbuka = !pop.hidden;
  pop.hidden = true;
  document.querySelectorAll('.btn-info').forEach(b => b.setAttribute('aria-expanded', 'false'));
  if (terbuka && INFO){                       // ditutup = dianggap sudah dibaca
    const d = infoDibaca();
    INFO.forEach(x => { const k = itemInfo(x); if (d.indexOf(k) < 0) d.push(k); });
    simpanDibaca(d);
    perbaruiLonceng();
  }
}
$id('btn-info').addEventListener('click', e => { e.stopPropagation(); bukaInfo(e.currentTarget); });
document.addEventListener('click', e => { if (!e.target.closest('#info-pop') && !e.target.closest('.btn-info')) tutupInfo(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') tutupInfo(); });
window.addEventListener('scroll', () => { if (Date.now() - tBukaInfo > 500) tutupInfo(); }, { passive:true });

/* ---------- Pengaturan: layar Admin 1 ---------- */
function labelAwalan(re){ return String(re.source).replace(/[\^()?:]/g, '').split('|').join(' / '); }
async function renderAtur(){
  const wadah = $id('atur-isi');
  const baris = TARIF_KELOMPOK.map(k => '<div><span>' + esc(labelAwalan(k.awalan)) + '</span><b>' + rp(k.tarif) + ' / m&#179;</b></div>').join('') +
    '<div><span>Reguler</span><b>' + rp(TARIF_REGULER) + ' / m&#179;</b></div><div><span>Biaya admin</span><b>' + rp(ADMIN) + ' / bulan</b></div>';
  const tahunDepan = new Date().getFullYear() + 1;
  wadah.innerHTML =
    '<div class="fx-kolom">' +
    '<form class="fx-kartu" id="atur-form" autocomplete="off"><h3>Identitas &amp; kontak</h3>' +
      '<p class="fx-sub">Dipakai pada kop struk &amp; laporan, tanda tangan, dan tombol Bantuan anggota.</p>' +
      '<div class="fx-baris"><label for="at-alamat">Alamat pada kop</label><input id="at-alamat" maxlength="120" type="text"/></div>' +
      '<div class="fx-baris"><label for="at-bend">Nama Bendahara (tanda tangan laporan)</label><input id="at-bend" maxlength="60" type="text"/></div>' +
      '<div class="fx-baris"><label for="at-wa1">WA Bendahara (tampil sebagai Hotline di struk)</label><input id="at-wa1" inputmode="tel" type="text"/></div>' +
      '<div class="fx-dua"><div class="fx-baris"><label for="at-wa2">WA Admin 2</label><input id="at-wa2" inputmode="tel" type="text"/></div>' +
      '<div class="fx-baris"><label for="at-wa3">WA Admin 3</label><input id="at-wa3" inputmode="tel" type="text"/></div></div>' +
      '<p class="fx-sub">WA Admin 2/3 dipakai pada tombol Bantuan anggota; label yang tampil tetap "Admin 2" / "Admin 3" (nama hanya tampil pada sapaan dasbor masing-masing).</p>' +
      '<p class="fx-pesan" id="at-pesan"></p><div class="fx-aksi"><button class="btn" id="at-simpan" type="submit">Simpan</button></div></form>' +
    '<div><div class="fx-kartu"><h3>Tarif air</h3><p class="fx-sub">Hanya tampilan. Tarif dihitung oleh sheet Pengaturan.</p><div class="fx-tarif">' + baris + '</div>' +
      '<p class="fx-catatan">Mengubah tarif di sheet akan mengubah rumus tagihan SEMUA bulan, termasuk yang sudah lunas. Ubah hanya saat pergantian tahun.</p></div>' +
    '<div class="fx-kartu" style="margin-top:18px"><h3>Tahun buku</h3><p class="fx-sub" id="at-tahun-info">Memeriksa sheet tahun...</p>' +
      '<p class="fx-pesan" id="at-tahun-pesan"></p><div class="fx-aksi"><button class="btn garis" id="at-tahun-btn" type="button" hidden="hidden">Buat sheet tahun ' + tahunDepan + '</button></div></div></div></div>';
  $id('at-alamat').value = ALAMAT_KOP; $id('at-bend').value = NAMA_BENDAHARA;
  $id('at-wa1').value = WA_ADMIN1; $id('at-wa2').value = WA_ADMIN2; $id('at-wa3').value = WA_ADMIN3;
  $id('atur-form').addEventListener('submit', simpanAtur);
  $id('at-tahun-btn').addEventListener('click', buatTahunDepan);
  const r = await muatPengaturanServer();
  if (!$id('at-tahun-info')) return;
  if (r){ $id('at-alamat').value = ALAMAT_KOP; $id('at-bend').value = NAMA_BENDAHARA; $id('at-wa1').value = WA_ADMIN1; $id('at-wa2').value = WA_ADMIN2; $id('at-wa3').value = WA_ADMIN3; }
  tampilTahunBuku();
}
function tampilTahunBuku(){
  const info = $id('at-tahun-info'), btn = $id('at-tahun-btn');
  if (!info) return;
  if (!PENG_SERVER || !Array.isArray(PENG_SERVER.tahunAda)){ info.textContent = 'Daftar sheet tahun belum dapat dibaca dari server.'; btn.hidden = true; return; }
  const ada = PENG_SERVER.tahunAda, depan = new Date().getFullYear() + 1;
  info.textContent = 'Sheet tersedia: ' + (ada.length ? ada.join(', ') : '-') + '.';
  btn.hidden = ada.indexOf(depan) >= 0;
  if (btn.hidden) fxPesan($id('at-tahun-pesan'), 'Sheet tahun ' + depan + ' sudah ada.', 'ok');
}
async function simpanAtur(e){
  e.preventDefault();
  const pesan = $id('at-pesan'), btn = $id('at-simpan');
  const wa1 = rapikanWA($id('at-wa1').value), wa2 = rapikanWA($id('at-wa2').value), wa3 = rapikanWA($id('at-wa3').value);
  fxPesan(pesan, 'Menyimpan...');
  btn.disabled = true;
  try{
    const r = await panggilGAS(URL_BASE_ANGGOTA, tambahKred({ action:'pengaturan_simpan', wa1:wa1, wa2:wa2, wa3:wa3,
      alamat:$id('at-alamat').value.trim(), bendahara:$id('at-bend').value.trim() }));
    if (!sukesGAS(r)){ fxPesan(pesan, (r && r.error) || 'Gagal menyimpan.', 'err'); return; }
    terapkanPengaturan(r.pengaturan);
    $id('at-wa1').value = WA_ADMIN1; $id('at-wa2').value = WA_ADMIN2; $id('at-wa3').value = WA_ADMIN3;
    fxPesan(pesan, 'Tersimpan.', 'ok');
  }catch(err){ fxPesan(pesan, (err && err.message) || 'Server tidak dapat dihubungi.', 'err'); }
  finally{ btn.disabled = false; }
}
async function buatTahunDepan(){
  const tahun = new Date().getFullYear() + 1, pesan = $id('at-tahun-pesan'), btn = $id('at-tahun-btn');
  if (!confirm('Buat sheet tahun ' + tahun + '? Proses ini aman diulang dan tidak menghapus data tahun lain.')) return;
  fxPesan(pesan, 'Membuat sheet, mohon tunggu...');
  btn.disabled = true;
  try{
    const r = await panggilGAS(URL_BASE_ANGGOTA, tambahKred({ action:'buat_tahun', tahun:tahun }));
    if (!sukesGAS(r)){ fxPesan(pesan, (r && r.error) || 'Gagal membuat sheet.', 'err'); return; }
    if (PENG_SERVER){ PENG_SERVER.tahunAda = r.tahunAda || (PENG_SERVER.tahunAda || []).concat([tahun]); }
    tampilTahunBuku();
    fxPesan(pesan, r.sudahAda ? 'Sheet sudah ada.' : 'Sheet tahun ' + tahun + ' berhasil dibuat.', 'ok');
  }catch(err){ fxPesan(pesan, (err && err.message) || 'Server tidak dapat dihubungi.', 'err'); }
  finally{ btn.disabled = false; }
}

/* ---------- Pengumuman: layar Admin 1 ---------- */
let pgmData = [], pgmEdit = '';
function renderPgmForm(){
  const kini = new Date(), akhir = new Date(kini.getTime() + 14 * 864e5);
  $id('pgm-form-wadah').innerHTML =
    '<form class="fx-kartu" id="pgm-form" autocomplete="off"><h3 id="pgm-form-judul">Pengumuman baru</h3>' +
    '<p class="fx-sub">Tampil untuk semua anggota lewat lonceng di beranda. Maksimal 5 pengumuman aktif. Jangan menulis data pribadi.</p>' +
    '<div class="fx-baris"><label for="pg-judul">Judul</label><input id="pg-judul" maxlength="80" required="required" type="text"/></div>' +
    '<div class="fx-baris"><label for="pg-isi">Isi</label><textarea id="pg-isi" maxlength="500" required="required"></textarea><small id="pg-hitung">0 / 500</small></div>' +
    '<label class="fx-cek"><input id="pg-penting" type="checkbox"/>Tandai Penting (tampil paling atas, warna merah)</label>' +
    '<div class="fx-dua"><div class="fx-baris"><label for="pg-mulai">Mulai tampil</label><input id="pg-mulai" required="required" type="date" value="' + fxTgl(kini) + '"/></div>' +
    '<div class="fx-baris"><label for="pg-akhir">Berakhir</label><input id="pg-akhir" required="required" type="date" value="' + fxTgl(akhir) + '"/></div></div>' +
    '<p class="fx-pesan" id="pg-pesan"></p><div class="fx-aksi"><button class="btn" id="pg-simpan" type="submit">Terbitkan</button>' +
    '<button class="btn garis" id="pg-batal" type="button" hidden="hidden">Batal ubah</button></div></form>';
  pgmEdit = '';
  $id('pg-isi').addEventListener('input', () => { $id('pg-hitung').textContent = $id('pg-isi').value.length + ' / 500'; });
  $id('pgm-form').addEventListener('submit', simpanPgm);
  $id('pg-batal').addEventListener('click', renderPgmForm);
}
async function renderInfoAdmin(){
  if (!$id('pgm-form')) renderPgmForm();
  const daftar = $id('pgm-daftar');
  daftar.innerHTML = '<p class="fx-sub">Memuat...</p>';
  try{
    const r = await panggilGAS(URL_BASE_ANGGOTA, tambahKred({ action:'pengumuman_daftar' }));
    if (!sukesGAS(r)){ daftar.innerHTML = '<p class="fx-pesan err">' + esc((r && r.error) || 'Gagal memuat.') + '</p>'; return; }
    pgmData = r.data || [];
    gambarDaftarPgm();
  }catch(err){ daftar.innerHTML = '<p class="fx-pesan err">' + esc((err && err.message) || 'Server tidak dapat dihubungi.') + '</p>'; }
}
function gambarDaftarPgm(){
  const urut = { aktif:0, terjadwal:1, berakhir:2 };
  const data = pgmData.slice().sort((a, b) => (urut[a.status] - urut[b.status]));
  const nama = { aktif:'Aktif', terjadwal:'Terjadwal', berakhir:'Berakhir' };
  $id('pgm-daftar').innerHTML = data.length ? '<div class="fx-pgm">' + data.map(x =>
    '<div class="fx-pgm-item' + (x.penting ? ' p' : '') + (x.status === 'berakhir' ? ' selesai' : '') + '"><b>' + esc(x.judul) + '</b>' +
    '<span class="isi">' + esc(x.isi) + '</span><div class="meta"><span class="fx-lencana ' + (x.status === 'aktif' ? 'aktif' : '') + '">' + nama[x.status] + '</span>' +
    (x.penting ? '<span class="fx-lencana penting">Penting</span>' : '') + '<span>' + fxTglPendek(x.mulai) + ' &#8594; ' + fxTglPendek(x.berakhir) + '</span></div>' +
    '<div class="fx-aksi"><button class="fx-mini" data-pg-ubah="' + esc(x.id) + '" type="button">Ubah</button>' +
    '<button class="fx-mini merah" data-pg-hapus="' + esc(x.id) + '" type="button">Hapus</button></div></div>').join('') + '</div>'
    : '<p class="fx-sub">Belum ada pengumuman.</p>';
}
async function simpanPgm(e){
  e.preventDefault();
  const pesan = $id('pg-pesan'), btn = $id('pg-simpan');
  fxPesan(pesan, 'Menyimpan...');
  btn.disabled = true;
  try{
    const r = await panggilGAS(URL_BASE_ANGGOTA, tambahKred({ action:'pengumuman_simpan', id:pgmEdit,
      judul:$id('pg-judul').value.trim(), isi:$id('pg-isi').value.trim(), penting:$id('pg-penting').checked ? '1' : '0',
      mulai:$id('pg-mulai').value, berakhir:$id('pg-akhir').value }));
    if (!sukesGAS(r)){ fxPesan(pesan, (r && r.error) || 'Gagal menyimpan.', 'err'); return; }
    const edit = !!pgmEdit;
    renderPgmForm();
    fxPesan($id('pg-pesan'), edit ? 'Perubahan tersimpan.' : 'Pengumuman diterbitkan.', 'ok');
    renderInfoAdmin();
  }catch(err){ fxPesan(pesan, (err && err.message) || 'Server tidak dapat dihubungi.', 'err'); }
  finally{ const b = $id('pg-simpan'); if (b) b.disabled = false; }
}
document.addEventListener('click', async e => {
  const u = e.target.closest('[data-pg-ubah]'), h = e.target.closest('[data-pg-hapus]');
  if (u){
    const x = pgmData.filter(q => q.id === u.dataset.pgUbah)[0]; if (!x) return;
    renderPgmForm();
    pgmEdit = x.id;
    $id('pg-judul').value = x.judul; $id('pg-isi').value = x.isi; $id('pg-penting').checked = !!x.penting;
    $id('pg-mulai').value = x.mulai; $id('pg-akhir').value = x.berakhir;
    $id('pg-hitung').textContent = x.isi.length + ' / 500';
    $id('pgm-form-judul').textContent = 'Ubah pengumuman'; $id('pg-simpan').textContent = 'Simpan perubahan'; $id('pg-batal').hidden = false;
    $id('pgm-form').scrollIntoView({ behavior:'smooth', block:'center' });
  }else if (h){
    const x = pgmData.filter(q => q.id === h.dataset.pgHapus)[0]; if (!x) return;
    if (!confirm('Hapus pengumuman "' + x.judul + '"?')) return;
    try{
      const r = await panggilGAS(URL_BASE_ANGGOTA, tambahKred({ action:'pengumuman_hapus', id:x.id }));
      if (!sukesGAS(r)){ tampilToast((r && r.error) || 'Gagal menghapus.'); return; }
      tampilToast('Pengumuman dihapus.');
      renderInfoAdmin();
    }catch(err){ tampilToast((err && err.message) || 'Server tidak dapat dihubungi.'); }
  }
});

/* ---------- Profil: Admin 1 (awalan b) dan Admin 2/3 (awalan c) ---------- */
function infoProfil(p){
  const role = p === 'b' ? 1 : (petugas === PETUGAS[3] ? 3 : 2);
  const peran = { 1:'Admin 1 · Bendahara', 2:'Admin 2 · Pencatat Karangtalun', 3:'Admin 3 · Pencatat Jlubang' }[role];
  const area = p === 'b' ? 'Semua wilayah' : petugas.pendek;
  const jumlah = p === 'b' ? ANGGOTA_SEMUA.length : ANGGOTA.length;
  return { role:role, peran:peran, area:area, jumlah:jumlah };
}
function renderProfil(p){
  const wadah = $id('profil-' + p); if (!wadah || !kredAdmin) return;
  const i = infoProfil(p), nama = kredAdmin.nama || ('Admin ' + i.role);
  wadah.innerHTML =
    '<div class="fx-kolom"><div class="fx-kartu"><div class="fx-profil-kepala"><span class="fx-avatar">' + esc(inisialNama(nama)) + '</span>' +
    '<div><b>' + esc(nama) + '</b><small>' + esc(i.peran) + '</small></div></div>' +
    '<div class="fx-data"><div><span>Username</span><b>' + esc(kredAdmin.user || '-') + '</b></div><div><span>Peran</span><b>' + esc(i.peran) + '</b></div>' +
    '<div><span>Area</span><b>' + esc(i.area) + '</b></div><div><span>Jumlah anggota</span><b>' + i.jumlah + '</b></div></div>' +
    '<p class="fx-sub" style="margin-top:8px">Username, peran, dan area diatur oleh Admin 1.</p></div>' +
    '<div><form class="fx-kartu" data-pf="nama" autocomplete="off"><h3>Nama tampilan</h3>' +
    '<div class="fx-baris"><label for="pf-nama-' + p + '">Nama</label><input id="pf-nama-' + p + '" maxlength="40" required="required" type="text" value="' + esc(nama) + '"/></div>' +
    '<p class="fx-pesan" data-pf-pesan="nama"></p><div class="fx-aksi"><button class="btn" type="submit">Simpan nama</button></div></form>' +
    '<form class="fx-kartu" data-pf="sandi" autocomplete="off" style="margin-top:18px"><h3>Ganti sandi</h3>' +
    '<div class="fx-baris"><label for="pf-lama-' + p + '">Sandi lama</label><input autocomplete="current-password" id="pf-lama-' + p + '" required="required" type="password"/></div>' +
    '<div class="fx-baris"><label for="pf-baru-' + p + '">Sandi baru (min. 6 karakter)</label><input autocomplete="new-password" id="pf-baru-' + p + '" required="required" type="password"/></div>' +
    '<div class="fx-baris"><label for="pf-ulang-' + p + '">Ulangi sandi baru</label><input autocomplete="new-password" id="pf-ulang-' + p + '" required="required" type="password"/></div>' +
    '<p class="fx-pesan" data-pf-pesan="sandi"></p><div class="fx-aksi"><button class="btn" type="submit">Ganti sandi</button></div></form></div></div>';
  wadah.dataset.p = p;
  pasangMataSandi();
}
document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-pf]'); if (!f) return;
  e.preventDefault();
  const p = f.closest('[data-p]').dataset.p, jenis = f.dataset.pf, pesan = f.querySelector('[data-pf-pesan]'), btn = f.querySelector('button[type=submit]');
  if (!URL_PW_ADMIN123){ fxPesan(pesan, 'URL server admin belum diisi.', 'err'); return; }
  try{
    if (jenis === 'nama'){
      const nama = $id('pf-nama-' + p).value.replace(/\s+/g, ' ').trim();
      if (nama.length < 2){ fxPesan(pesan, 'Nama minimal 2 karakter.', 'err'); return; }
      fxPesan(pesan, 'Menyimpan...'); btn.disabled = true;
      const r = await panggilGAS(URL_PW_ADMIN123, tambahKred({ action:'profil_simpan', nama:nama }));
      if (!sukesGAS(r)){ fxPesan(pesan, (r && r.error) || 'Gagal menyimpan.', 'err'); return; }
      kredAdmin.nama = r.nama;
      const h = $id(p === 'b' ? 'nama-bend' : 'nama-admin'); if (h) h.textContent = r.nama;
      renderProfil(p);
      fxPesan(document.querySelector('#profil-' + p + ' [data-pf-pesan="nama"]'), 'Nama tersimpan.', 'ok');
    }else{
      const lama = $id('pf-lama-' + p).value, baru = $id('pf-baru-' + p).value, ulang = $id('pf-ulang-' + p).value;
      if (lama !== kredAdmin.sandi){ fxPesan(pesan, 'Sandi lama tidak sesuai.', 'err'); return; }
      if (baru.length < 6){ fxPesan(pesan, 'Sandi baru minimal 6 karakter.', 'err'); return; }
      if (baru === lama){ fxPesan(pesan, 'Sandi baru harus berbeda dari sandi lama.', 'err'); return; }
      if (baru !== ulang){ fxPesan(pesan, 'Ulangi sandi tidak sama.', 'err'); return; }
      fxPesan(pesan, 'Menyimpan...'); btn.disabled = true;
      const r = await panggilGAS(URL_PW_ADMIN123, tambahKred({ action:'ganti_sandi_admin', baru:baru }));
      if (!sukesGAS(r)){ fxPesan(pesan, (r && r.error) || 'Gagal mengganti sandi.', 'err'); return; }
      kredAdmin.sandi = baru;
      f.reset();
      fxPesan(pesan, 'Sandi diganti. Gunakan sandi baru saat masuk berikutnya.', 'ok');
    }
  }catch(err){ fxPesan(pesan, (err && err.message) || 'Server tidak dapat dihubungi.', 'err'); }
  finally{ if (btn) btn.disabled = false; }
});

jalankanVerifikasi();

(function (){                      // sembunyikan bar bawah saat papan ketik terbuka
  const v = document.getElementById('v-dash');
  document.addEventListener('focusin', e => { if (e.target.matches('input,select,textarea')) v.classList.add('kb'); });
  document.addEventListener('focusout', () => v.classList.remove('kb'));
})();
//