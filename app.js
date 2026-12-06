// ==================== KONFIGURASI SUPABASE BANKPBSINBI ====================
const SUPABASE_URL = 'https://supabase.co';
const SUPABASE_KEY = 'sb_publishable_obPwHMj1VbzXFkuARWE3hw_7pdsfIFX';
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentUser = null;
let currentPegawai = null;
let systemStatus = null;
let activeTab = '';

const ROLES_LIST = [
  { email: 'csr@bankpbsinbi.com', code: 'CSR', label: 'Customer Service' },
  { email: 'teller@bankpbsinbi.com', code: 'TLR', label: 'Teller Kas' },
  { email: 'headteller@bankpbsinbi.com', code: 'HTLR', label: 'Head Teller (SPV)' },
  { email: 'bosm@bankpbsinbi.com', code: 'BOSM', label: 'BOSM (SPV Ops)' },
  { email: 'backoffice@bankpbsinbi.com', code: 'BO_ACC', label: 'Back Office & GL' },
  { email: 'ftrm@bankpbsinbi.com', code: 'FTRM', label: 'Funding RM' },
  { email: 'cbrm@bankpbsinbi.com', code: 'CBRM', label: 'Consumer RM' },
  { email: 'mbrm@bankpbsinbi.com', code: 'MBRM', label: 'Micro/SME RM' },
  { email: 'pawning@bankpbsinbi.com', code: 'PAWN', label: 'Gadai Emas' },
  { email: 'risk@bankpbsinbi.com', code: 'FRISK', label: 'Financing Risk' },
  { email: 'adminfin@bankpbsinbi.com', code: 'FADM', label: 'Admin Pembiayaan' },
  { email: 'pincab@bankpbsinbi.com', code: 'BM', label: 'Branch Manager' }
];

const ROLE_MENUS = {
  csr: [
    { id: 'csr_cif', label: '1. CIF & KYC Baru', icon: 'fa-user-plus' },
    { id: 'csr_rek', label: '2. Buka Rekening', icon: 'fa-wallet' },
    { id: 'csr_360', label: '3. Customer 360° & Blokir', icon: 'fa-address-card' },
    { id: 'csr_mutasi', label: '4. Cetak Mutasi', icon: 'fa-print' }
  ],
  teller: [
    { id: 'tlr_kas', label: '1. Setor & Tarik Tunai', icon: 'fa-money-bill-wave' },
    { id: 'tlr_ob', label: '2. Overbooking & ZISWAF', icon: 'fa-exchange-alt' },
    { id: 'tlr_cair', label: '3. Pencairan & Angsuran', icon: 'fa-hand-holding-usd' },
    { id: 'tlr_hist', label: '4. Riwayat Kas Saya', icon: 'fa-list' }
  ],
  head_teller: [
    { id: 'htlr_auth', label: '1. Otorisasi Kas (25-100 Jt)', icon: 'fa-check-double' },
    { id: 'htlr_vault', label: '2. Vault & Drop Kas Teller', icon: 'fa-vault' }
  ],
  bosm: [
    { id: 'bosm_auth', label: '1. Otorisasi Jumbo & Gadai', icon: 'fa-stamp' },
    { id: 'bosm_eod', label: '2. Open Branch & End of Day', icon: 'fa-clock' },
    { id: 'bosm_audit', label: '3. Live Audit Trail', icon: 'fa-shield-alt' }
  ],
  back_office: [
    { id: 'bo_gl', label: '1. General Ledger (Jurnal)', icon: 'fa-book' },
    { id: 'bo_lap', label: '2. Neraca & Laba Rugi', icon: 'fa-chart-pie' },
    { id: 'bo_biaya', label: '3. Input Biaya Cabang', icon: 'fa-file-invoice-dollar' }
  ],
  ftrm: [
    { id: 'ftrm_dep', label: '1. Buka Bilyet Deposito', icon: 'fa-piggy-bank' },
    { id: 'ftrm_list', label: '2. Daftar Deposito & Nisbah', icon: 'fa-list-alt' }
  ],
  cbrm: [
    { id: 'rm_input', label: '1. Pengajuan Konsumer', icon: 'fa-home' },
    { id: 'rm_pipe', label: '2. Pipeline & Kolektibilitas', icon: 'fa-tasks' }
  ],
  mbrm: [
    { id: 'rm_input', label: '1. Pengajuan Usaha & Survei', icon: 'fa-store' },
    { id: 'rm_pipe', label: '2. Pipeline & Kolektibilitas', icon: 'fa-tasks' }
  ],
  pawning: [
    { id: 'pawn_in', label: '1. Taksiran & Input Gadai', icon: 'fa-coins' },
    { id: 'pawn_list', label: '2. Daftar SBG & Pelunasan', icon: 'fa-receipt' }
  ],
  financing_risk: [
    { id: 'risk_inbox', label: '1. Inbox Analisis & SLIK/DSR', icon: 'fa-search-dollar' }
  ],
  admin_financing: [
    { id: 'adm_akad', label: '1. Terbit Akad & Rilis Dana', icon: 'fa-file-signature' },
    { id: 'adm_skl', label: '2. Jadwal Angsuran & SKL Lunas', icon: 'fa-certificate' }
  ],
  branch_manager: [
    { id: 'bm_dash', label: '1. Executive Dashboard', icon: 'fa-chart-line' },
    { id: 'bm_app', label: '2. Final Approval Pembiayaan', icon: 'fa-check-circle' },
    { id: 'bm_nisbah', label: '3. Approval Special Nisbah', icon: 'fa-percent' }
  ]
};

// ==================== HELPER FORMAT & LOGGING ====================
const rp = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID');
const genCode = (prefix) => prefix + '-' + Date.now().toString().slice(-6) + Math.floor(Math.random() * 90 + 10);

function showToast(title, msg) {
  const el = document.getElementById('realtimeToast');
  document.getElementById('toastTitle').innerText = title;
  document.getElementById('toastMsg').innerText = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 5000);
}

async function logAudit(aksi, detail) {
  if (!currentPegawai) return;
  await sb.from('inbi_audit_log').insert([{
    pegawai_email: currentPegawai.email,
    jabatan: currentPegawai.nama_jabatan,
    aksi,
    detail
  }]);
}

async function postJurnal(kode_trx, entries, keterangan) {
  const rows = entries.map(e => ({
    kode_trx,
    kode_coa: e.coa,
    akun_gl: e.akun,
    posisi: e.pos,
    nominal: e.nom,
    keterangan
  }));
  await sb.from('inbi_jurnal_gl').insert(rows);
}

function openReceipt(title, rowsHtml, footerNote = 'Dokumen sah dicetak secara elektronik oleh sistem BANKPBSINBI.') {
  const now = new Date().toLocaleString('id-ID');
  document.getElementById('printArea').innerHTML = `
    <div class="text-center border-b-2 border-dashed border-slate-400 pb-3">
      <img src="logo-inbi.png" class="w-14 h-14 mx-auto object-contain mb-1" />
      <h2 class="font-extrabold text-sm tracking-wider">BANKPBSINBI</h2>
      <p class="text-[10px]">LIVE CORE SYARIAH • CABANG UTAMA (KC-001)</p>
      <p class="text-[10px] mt-1 font-bold uppercase bg-slate-100 py-1">${title}</p>
    </div>
    <div class="space-y-1.5 text-[11px] py-2 border-b border-dashed border-slate-400">
      ${rowsHtml}
    </div>
    <div class="text-[10px] text-slate-600 pt-1 space-y-1">
      <p>Waktu Cetak : ${now}</p>
      <p>Petugas     : ${currentPegawai ? currentPegawai.nama_jabatan : '-'}</p>
      <p class="italic pt-2 text-center">${footerNote}</p>
    </div>
  `;
  document.getElementById('receiptModal').classList.remove('hidden');
}
window.closeReceipt = () => document.getElementById('receiptModal').classList.add('hidden');

// ==================== INISIALISASI LOGIN & ROLEPLAY ====================
window.addEventListener('DOMContentLoaded', () => {
  const box = document.getElementById('roleplayButtons');
  box.innerHTML = ROLES_LIST.map(r => `
    <button type="button" onclick="quickLogin('${r.email}')"
      class="text-left px-2.5 py-1.5 rounded bg-white hover:bg-teal-50 border border-slate-200 hover:border-teal-500 transition flex items-center justify-between shadow-sm">
      <span><strong class="text-teal-800">[${r.code}]</strong> ${r.label}</span>
      <i class="fas fa-arrow-right text-[9px] text-slate-400"></i>
    </button>
  `).join('');

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value.trim();
    await performLogin(email, password);
  });
});

window.quickLogin = async (email) => {
  document.getElementById('loginEmail').value = email;
  document.getElementById('loginPassword').value = 'inbi1234';
  await performLogin(email, 'inbi1234');
};

async function performLogin(email, password) {
  const btn = document.getElementById('btnLogin');
  const alertBox = document.getElementById('loginAlert');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i> Menghubungkan ke Core...';
  alertBox.classList.add('hidden');

  const { data: authData, error: authErr } = await sb.auth.signInWithPassword({ email, password });
  if (authErr) {
    alertBox.innerText = 'Gagal Masuk: ' + authErr.message;
    alertBox.classList.remove('hidden');
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-sign-in-alt mr-2"></i> Masuk ke Meja Kerja';
    return;
  }

  const { data: peg, error: pegErr } = await sb.from('inbi_pegawai').select('*').eq('email', email).single();
  if (pegErr || !peg) {
    alertBox.innerText = 'Data profil jabatan tidak ditemukan di tabel inbi_pegawai.';
    alertBox.classList.remove('hidden');
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-sign-in-alt mr-2"></i> Masuk ke Meja Kerja';
    return;
  }

  currentUser = authData.user;
  currentPegawai = peg;
  await logAudit('LOGIN_CORE', `Masuk ke meja kerja ${peg.nama_jabatan}`);

  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('appView').classList.remove('hidden');
  document.getElementById('userNameDisplay').innerText = peg.nama_lengkap;
  document.getElementById('userRoleBadge').innerText = peg.nama_jabatan;

  btn.disabled = false;
  btn.innerHTML = '<i class="fas fa-sign-in-alt mr-2"></i> Masuk ke Meja Kerja';

  await loadSystemHeader();
  setupRoleNavigation();
  subscribeRealtime();
}

window.logoutUser = async () => {
  await logAudit('LOGOUT_CORE', `Keluar dari meja kerja ${currentPegawai?.nama_jabatan}`);
  await sb.auth.signOut();
  location.reload();
};

async function loadSystemHeader() {
  const { data } = await sb.from('inbi_system_status').select('*').eq('id', 1).single();
  if (data) {
    systemStatus = data;
    document.getElementById('sysDateDisplay').innerText = data.tanggal_sistem;
    document.getElementById('goldPriceDisplay').innerText = rp(data.harga_emas_per_gram);
    const badge = document.getElementById('branchStatusBadge');
    badge.innerText = 'CABANG: ' + data.status_cabang;
    badge.className = data.status_cabang === 'OPEN'
      ? 'px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-500 text-white'
      : 'px-2 py-0.5 text-[10px] font-bold rounded bg-red-600 text-white';
  }
}

function subscribeRealtime() {
  sb.channel('bankpbsinbi-live')
    .on('postgres_changes', { event: '*', schema: 'public' }, async (payload) => {
      await loadSystemHeader();
