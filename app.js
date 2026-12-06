const SUPABASE_URL = 'https://supabase.co';
const SUPABASE_KEY = 'sb_publishable_obPwHMj1VbzXFkuARWE3hw_7pdsfIFX';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentUser = null;
let currentPegawai = null;
let systemStatus = { tanggal_sistem: '-', status_cabang: 'OPEN', saldo_vault: 0, harga_emas_per_gram: 1450000 };

const ROLES_LIST = [
  { email: 'csr@bankpbsinbi.com', label: '[CSR] Customer Service' },
  { email: 'teller@bankpbsinbi.com', label: '[TLR] Teller Kas' },
  { email: 'headteller@bankpbsinbi.com', label: '[HTLR] Head Teller (SPV)' },
  { email: 'bosm@bankpbsinbi.com', label: '[BOSM] SPV Operasional' },
  { email: 'backoffice@bankpbsinbi.com', label: '[BO_ACC] Back Office' },
  { email: 'ftrm@bankpbsinbi.com', label: '[FTRM] Funding RM' },
  { email: 'cbrm@bankpbsinbi.com', label: '[CBRM] Consumer RM' },
  { email: 'mbrm@bankpbsinbi.com', label: '[MBRM] Micro/SME RM' },
  { email: 'pawning@bankpbsinbi.com', label: '[PAWN] Gadai Emas' },
  { email: 'risk@bankpbsinbi.com', label: '[FRISK] Financing Risk' },
  { email: 'adminfin@bankpbsinbi.com', label: '[FADM] Admin & Legal' },
  { email: 'pincab@bankpbsinbi.com', label: '[BM] Branch Manager' }
];

const rp = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID');
const genCode = (p) => p + '-' + Date.now().toString().slice(-6) + Math.floor(10 + Math.random() * 89);

function showToast(title, msg) {
  const t = document.getElementById('realtimeToast');
  document.getElementById('toastTitle').innerText = title;
  document.getElementById('toastMsg').innerText = msg;
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), 5000);
}

async function logAudit(aksi, detail) {
  if (!currentPegawai) return;
  await sb.from('inbi_audit_log').insert({
    pegawai_email: currentPegawai.email,
    jabatan: currentPegawai.nama_jabatan,
    aksi,
    detail
  });
}

async function postGL(kode_trx, entries, keterangan) {
  const rows = entries.map(e => ({
    kode_trx, kode_coa: e.coa, akun_gl: e.akun, posisi: e.pos, nominal: e.nom, keterangan
  }));
  await sb.from('inbi_jurnal_gl').insert(rows);
}

function openReceipt(title, rowsHtml, footerNote = 'Dokumen sah dicetak secara elektronik oleh sistem BANKPBSINBI.') {
  const now = new Date().toLocaleString('id-ID');
  document.getElementById('printArea').innerHTML = `
    <div class="text-center border-b-2 border-dashed border-slate-400 pb-3">
      <img src="logo-inbi.png" class="w-12 h-12 mx-auto mb-1 object-contain" />
      <h2 class="font-bold text-sm">BANKPBSINBI — SYARIAH</h2>
      <p class="text-[10px]">Kantor Cabang Utama (KC-001)</p>
      <p class="font-bold text-xs mt-2 uppercase underline">${title}</p>
    </div>
    <div class="space-y-1.5 py-2 border-b border-dashed border-slate-400 text-[11px]">
      ${rowsHtml}
    </div>
    <div class="text-[10px] text-slate-600 pt-1">
      <p>Waktu Cetak : ${now}</p>
      <p>Petugas     : ${currentPegawai ? currentPegawai.nama_jabatan : '-'}</p>
      <p class="mt-2 italic">${footerNote}</p>
    </div>
  `;
  document.getElementById('receiptModal').classList.remove('hidden');
}

window.closeReceipt = () => document.getElementById('receiptModal').classList.add('hidden');

// Render Tombol Quick Roleplay
document.getElementById('roleplayButtons').innerHTML = ROLES_LIST.map(r => `
  <button type="button" onclick="quickLogin('${r.email}')"
    class="text-left px-2.5 py-1.5 rounded bg-white hover:bg-teal-50 border border-slate-200 hover:border-teal-400 font-semibold text-slate-700 truncate transition flex items-center justify-between">
    <span>${r.label}</span>
    <i class="fas fa-arrow-right text-[9px] text-teal-600"></i>
  </button>
`).join('');

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value.trim();
  await performLogin(email, password);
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
  await logAudit('LOGOUT_CORE', `Keluar dari meja kerja ${currentPegawai.nama_jabatan}`);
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
      if (payload.table && payload.table.startsWith('inbi_')) {
        showToast('Sinkronisasi Real-Time', `Pembaruan data pada ${payload.table.replace('inbi_', '').toUpperCase()}`);
        if (window.refreshActiveTab) window.refreshActiveTab();
      }
    })
    .subscribe();
}
const ROLE_MENUS = {
  csr: [
    { id: 'csr_cif', label: 'CIF & KYC Baru' },
    { id: 'csr_rek', label: 'Buka Rekening' },
    { id: 'csr_360', label: 'Customer 360 & Mutasi' }
  ],
  teller: [
    { id: 'tlr_kas', label: 'Transaksi Kas & ZISWAF' },
    { id: 'tlr_ovb', label: 'Overbooking' },
    { id: 'tlr_ang', label: 'Pencairan & Angsuran' }
  ],
  head_teller: [
    { id: 'htlr_oto', label: 'Otorisasi Kas (25-100 Jt)' },
    { id: 'htlr_vault', label: 'Vault & Drop Kas' }
  ],
  bosm: [
    { id: 'bosm_oto', label: 'Otorisasi Jumbo & Gadai' },
    { id: 'bosm_eod', label: 'Open/Close Cabang (EOD)' },
    { id: 'bosm_audit', label: 'Live Audit Trail' }
  ],
  back_office: [
    { id: 'bo_gl', label: 'General Ledger (GL)' },
    { id: 'bo_rep', label: 'Neraca & Laba Rugi' },
    { id: 'bo_biaya', label: 'Biaya Operasional' }
  ],
  ftrm: [
    { id: 'ftrm_dep', label: 'Buka Deposito & Special Nisbah' },
    { id: 'ftrm_list', label: 'Portofolio Deposito' }
  ],
  cbrm: [
    { id: 'rm_input', label: 'Input Pembiayaan Konsumer' },
    { id: 'rm_pipe', label: 'Pipeline Konsumer' }
  ],
  mbrm: [
    { id: 'rm_input', label: 'Input Pembiayaan Usaha' },
    { id: 'rm_pipe', label: 'Pipeline & Kolektibilitas' }
  ],
  pawning: [
    { id: 'pawn_in', label: 'Taksiran & Input Gadai' },
    { id: 'pawn_list', label: 'Daftar SBG & Pelunasan' }
  ],
  financing_risk: [
    { id: 'risk_inbox', label: 'Inbox Analisis & SLIK/DSR' }
  ],
  admin_financing: [
    { id: 'adm_akad', label: 'Verifikasi Akad & Pencairan' },
    { id: 'adm_skl', label: 'Jadwal Angsuran & SKL Lunas' }
  ],
  branch_manager: [
    { id: 'bm_dash', label: 'Executive Dashboard' },
    { id: 'bm_app', label: 'Final Approval Pembiayaan & Nisbah' }
  ]
};

function setupRoleNavigation() {
  const menus = ROLE_MENUS[currentPegawai.role] || [];
  const nav = document.getElementById('roleNavMenu');
  nav.innerHTML = menus.map((m, idx) => `
    <button onclick="openTab('${m.id}', this)"
      class="role-tab px-3.5 py-2 rounded-lg font-bold transition ${idx === 0 ? 'bg-amber-400 text-slate-900' : 'text-teal-100 hover:bg-teal-800'}">
      ${m.label}
    </button>
  `).join('');
  if (menus.length > 0) openTab(menus[0].id, nav.querySelector('.role-tab'));
}

window.openTab = async (tabId, btnEl) => {
  document.querySelectorAll('.role-tab').forEach(b => {
    b.className = 'role-tab px-3.5 py-2 rounded-lg font-bold transition text-teal-100 hover:bg-teal-800';
  });
  if (btnEl) btnEl.className = 'role-tab px-3.5 py-2 rounded-lg font-bold transition bg-amber-400 text-slate-900';
  window.refreshActiveTab = () => renderTabContent(tabId);
  await renderTabContent(tabId);
};
  async function renderTabContent(tabId) {
  const area = document.getElementById('workspaceArea');
  area.innerHTML = '<div class="text-center py-10 text-slate-400"><i class="fas fa-spinner fa-spin mr-2"></i>Memuat modul kerja...</div>';

  // ==================== 1. CUSTOMER SERVICE (CSR) ====================
  if (tabId === 'csr_cif') {
    area.innerHTML = `
      <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm max-w-2xl">
        <h2 class="font-bold text-base text-teal-900 mb-3"><i class="fas fa-id-card mr-2"></i>Registrasi CIF & KYC Nasabah Baru</h2>
        <form id="formCif" class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div><label class="font-semibold">NIK (16 Digit)</label><input id="c_nik" required maxlength="16" class="w-full border p-2 rounded mt-1" placeholder="3201012345678901"></div>
          <div><label class="font-semibold">Nama Lengkap Sesuai KTP</label><input id="c_nama" required class="w-full border p-2 rounded mt-1" placeholder="Ahmad Fauzi"></div>
          <div><label class="font-semibold">No. HP / WhatsApp</label><input id="c_hp" required class="w-full border p-2 rounded mt-1" placeholder="081234567890"></div>
          <div><label class="font-semibold">Nama Ibu Kandung</label><input id="c_ibu" required class="w-full border p-2 rounded mt-1" placeholder="Siti Aminah"></div>
          <div><label class="font-semibold">Pekerjaan</label><input id="c_kerja" required class="w-full border p-2 rounded mt-1" placeholder="Karyawan Swasta"></div>
          <div><label class="font-semibold">Penghasilan Bulanan (Rp)</label><input id="c_gaji" type="number" required class="w-full border p-2 rounded mt-1" placeholder="7500000"></div>
          <div class="md:col-span-2"><label class="font-semibold">Alamat Domisili</label><input id="c_alamat" required class="w-full border p-2 rounded mt-1" placeholder="Jl. Merdeka No. 10"></div>
          <div class="md:col-span-2 flex items-center gap-2 bg-amber-50 p-2.5 rounded border border-amber-200">
            <input type="checkbox" id="c_pep"><label for="c_pep" class="font-semibold text-amber-900">Tandai sebagai Nasabah PEP (Pejabat Negara / Risiko Tinggi APU-PPT)</label>
          </div>
          <div class="md:col-span-2"><button type="submit" class="bg-teal-800 text-white font-bold px-4 py-2.5 rounded-lg w-full">Simpan CIF & Cetak Kartu Nasabah</button></div>
        </form>
      </div>`;
    document.getElementById('formCif').onsubmit = async (e) => {
      e.preventDefault();
      const no_cif = genCode('CIF');
      const payload = {
        no_cif,
        nik: document.getElementById('c_nik').value.trim(),
        nama_lengkap: document.getElementById('c_nama').value.trim(),
        no_hp: document.getElementById('c_hp').value.trim(),
        nama_ibu_kandung: document.getElementById('c_ibu').value.trim(),
        pekerjaan: document.getElementById('c_kerja').value.trim(),
        penghasilan_bulanan: Number(document.getElementById('c_gaji').value),
        alamat: document.getElementById('c_alamat').value.trim(),
        is_pep: document.getElementById('c_pep').checked,
        created_by: currentPegawai.email
      };
      const { error } = await sb.from('inbi_nasabah').insert(payload);
      if (error) return alert('Error: ' + error.message);
      await logAudit('CREATE_CIF', `Membuat CIF ${no_cif} a.n ${payload.nama_lengkap}`);
      openReceipt('BUKTI REGISTRASI CIF NASABAH', `
        <p><b>No. CIF :</b> ${no_cif}</p>
        <p><b>Nama    :</b> ${payload.nama_lengkap}</p>
        <p><b>NIK     :</b> ${payload.nik}</p>
        <p><b>Status  :</b> ${payload.is_pep ? 'PEP / High Risk' : 'Reguler (KYC Verified)'}</p>
      `);
      e.target.reset();
    };
  }

  else if (tabId === 'csr_rek') {
    const { data: nasList } = await sb.from('inbi_nasabah').select('*').order('created_at', { ascending: false });
    area.innerHTML = `
      <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm max-w-2xl">
        <h2 class="font-bold text-base text-teal-900 mb-3"><i class="fas fa-book mr-2"></i>Pembukaan Rekening Tabungan Wadiah / Mudharabah</h2>
        <form id="formRek" class="space-y-3 text-xs">
          <div><label class="font-semibold">Pilih Nasabah (CIF)</label>
            <select id="r_cif" required class="w-full border p-2 rounded mt-1">
              ${(nasList || []).map(n => `<option value="${n.no_cif}">${n.no_cif} — ${n.nama_lengkap} (${n.nik})</option>`).join('')}
            </select>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div><label class="font-semibold">Jenis Produk Tabungan</label>
              <select id="r_prod" class="w-full border p-2 rounded mt-1">
                <option value="Tabungan Easy Wadiah">Tabungan Easy Wadiah (Titipan)</option>
                <option value="Tabungan Mudharabah">Tabungan Mudharabah (Bagi Hasil)</option>
                <option value="Tabungan Haji Mabrur">Tabungan Haji & Umrah Mabrur</option>
              </select>
            </div>
            <div><label class="font-semibold">Setoran Awal Wajib (Min Rp 50.000)</label>
              <input id="r_setor" type="number" min="50000" value="100000" required class="w-full border p-2 rounded mt-1">
            </div>
          </div>
          <button type="submit" class="bg-teal-800 text-white font-bold px-4 py-2.5 rounded-lg w-full">Aktifkan Rekening & Cetak Buku Tabungan</button>
        </form>
      </div>`;
    document.getElementById('formRek').onsubmit = async (e) => {
      e.preventDefault();
      if (systemStatus.status_cabang !== 'OPEN') return alert('Cabang sedang CLOSED! Minta BOSM membuka cabang terlebih dahulu.');
      const no_cif = document.getElementById('r_cif').value;
      const nas = nasList.find(x => x.no_cif === no_cif);
      const jenis_produk = document.getElementById('r_prod').value;
      const akad = jenis_produk.includes('Mudharabah') ? 'Mudharabah Muthlaqah' : 'Wadiah Yad Dhamanah';
      const setoran = Number(document.getElementById('r_setor').value);
      const no_rekening = '7' + Math.floor(100000000 + Math.random() * 899999999);
      const kode_trx = genCode('TRX');

      const { error } = await sb.from('inbi_rekening').insert({
        no_rekening, no_cif, nama_nasabah: nas.nama_lengkap, jenis_produk, akad, saldo: setoran
      });
      if (error) return alert('Error: ' + error.message);

      await sb.from('inbi_transaksi').insert({
        kode_trx, no_rekening, jenis_trx: 'SETOR_TUNAI', nominal: setoran, saldo_akhir: setoran,
        status: 'SUCCESS', keterangan: `Setoran awal pembukaan ${jenis_produk}`, dibuat_oleh: currentPegawai.email
      });
      await postGL(kode_trx, [
        { coa: '10101', akun: 'Kas Teller', pos: 'DEBIT', nom: setoran },
        { coa: '20101', akun: 'Dana Pihak Ketiga (DPK) Tabungan', pos: 'KREDIT', nom: setoran }
      ], `Setoran awal rek ${no_rekening}`);
      await logAudit('OPEN_ACCOUNT', `Buka rekening ${no_rekening} a.n ${nas.nama_lengkap}`);

      openReceipt('BUKTI PEMBUKAAN REKENING & SETORAN AWAL', `
        <p><b>No. Rekening :</b> ${no_rekening}</p>
        <p><b>Nama Nasabah :</b> ${nas.nama_lengkap}</p>
        <p><b>Produk/Akad  :</b> ${jenis_produk} (${akad})</p>
        <p><b>Setoran Awal :</b> ${rp(setoran)}</p>
      `);
    };
  }

  else if (tabId === 'csr_360') {
    const { data: reks } = await sb.from('inbi_rekening').select('*').order('created_at', { ascending: false });
    const { data: trxs } = await sb.from('inbi_transaksi').select('*').order('created_at', { ascending: false }).limit(20);
    area.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <h3 class="font-bold text-sm text-teal-900 mb-3">Daftar Rekening Nasabah Aktif</h3>
          <div class="overflow-x-auto"><table class="w-full text-xs text-left">
            <thead class="bg-slate-100"><tr><th class="p-2">No. Rek</th><th class="p-2">Nasabah</th><th class="p-2">Produk</th><th class="p-2 text-right">Saldo</th></tr></thead>
            <tbody>${(reks || []).map(r => `<tr class="border-b"><td class="p-2 font-mono font-bold">${r.no_rekening}</td><td class="p-2">${r.nama_nasabah}</td><td class="p-2">${r.jenis_produk}</td><td class="p-2 text-right font-bold text-emerald-700">${rp(r.saldo)}</td></tr>`).join('')}</tbody>
          </table></div>
        </div>
        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <h3 class="font-bold text-sm text-teal-900 mb-3">Mutasi Transaksi Terakhir (20)</h3>
          <div class="overflow-x-auto"><table class="w-full text-xs text-left">
            <thead class="bg-slate-100"><tr><th class="p-2">Kode</th><th class="p-2">Rekening</th><th class="p-2">Jenis</th><th class="p-2 text-right">Nominal</th><th class="p-2">Status</th></tr></thead>
            <tbody>${(trxs || []).map(t => `<tr class="border-b"><td class="p-2 font-mono">${t.kode_trx}</td><td class="p-2 font-mono">${t.no_rekening}</td><td class="p-2">${t.jenis_trx}</td><td class="p-2 text-right font-bold">${rp(t.nominal)}</td><td class="p-2"><span class="px-1.5 py-0.5 rounded text-[10px] ${t.status === 'SUCCESS' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">${t.status}</span></td></tr>`).join('')}</tbody>
          </table></div>
        </div>
      </div>`;
  }

  // ==================== 2. TELLER (TLR) ====================
  else if (tabId === 'tlr_kas') {
    const { data: reks } = await sb.from('inbi_rekening').select('*').eq('status', 'AKTIF');
    area.innerHTML = `
      <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm max-w-2xl">
        <h2 class="font-bold text-base text-teal-900 mb-1"><i class="fas fa-cash-register mr-2"></i>Transaksi Tunai Teller & ZISWAF</h2>
      else if (tabId === 'tlr_kas') {
    const { data: reks } = await sb.from('inbi_rekening').select('*').eq('status', 'AKTIF');
    area.innerHTML = `<div class="bg-white p-5 rounded-xl border shadow-sm max-w-xl"><h2 class="font-bold text-base text-teal-900 mb-3">Transaksi Tunai Teller</h2><form id="formKas" class="space-y-3 text-xs"><select id="k_jenis" class="w-full border p-2 rounded"><option value="SETOR_TUNAI">Setoran Tunai</option><option value="TARIK_TUNAI">Penarikan Tunai</option><option value="ZISWAF">Setoran ZISWAF</option></select><select id="k_rek" class="w-full border p-2 rounded">${(reks || []).map(r => `<option value="${r.no_rekening}">${r.no_rekening} — ${r.nama_nasabah} (${rp(r.saldo)})</option>`).join('')}</select><input id="k_nom" type="number" min="10000" required class="w-full border p-2 rounded" placeholder="Nominal (Rp)"><button type="submit" class="bg-teal-800 text-white font-bold px-4 py-2 rounded w-full">Proses Transaksi</button></form></div>`;
    document.getElementById('formKas').onsubmit = async (e) => {
      e.preventDefault();
      const jenis = document.getElementById('k_jenis').value, no_rek = document.getElementById('k_rek').value, nom = Number(document.getElementById('k_nom').value);
      const rek = reks.find(x => x.no_rekening === no_rek), kode_trx = genCode('TRX');
      if (jenis === 'TARIK_TUNAI' && Number(rek.saldo) < nom) return alert('Saldo tidak cukup!');
      if (nom >= 25000000) {
        const st = nom > 100000000 ? 'PENDING_BOSM' : 'PENDING_HTLR';
        await sb.from('inbi_transaksi').insert({ kode_trx, no_rekening: no_rek, jenis_trx: jenis, nominal: nom, saldo_akhir: rek.saldo, status: st, dibuat_oleh: currentPegawai.email });
        return alert(`Butuh otorisasi (${st})!`);
      }
      const saldoBaru = jenis === 'TARIK_TUNAI' ? Number(rek.saldo) - nom : (jenis === 'SETOR_TUNAI' ? Number(rek.saldo) + nom : Number(rek.saldo));
      if (jenis !== 'ZISWAF') await sb.from('inbi_rekening').update({ saldo: saldoBaru }).eq('no_rekening', no_rek);
      await sb.from('inbi_transaksi').insert({ kode_trx, no_rekening: no_rek, jenis_trx: jenis, nominal: nom, saldo_akhir: saldoBaru, status: 'SUCCESS', dibuat_oleh: currentPegawai.email });
      await logAudit('TELLER_TRX', `${jenis} ${kode_trx} ${rp(nom)}`);
      openReceipt('STRUK TRANSAKSI TELLER', `<p><b>Kode:</b> ${kode_trx}</p><p><b>Rek:</b> ${no_rek}</p><p><b>Nominal:</b> ${rp(nom)}</p><p><b>Saldo Akhir:</b> ${rp(saldoBaru)}</p>`);
      renderTabContent('tlr_kas');
    };
  }

  else if (tabId === 'tlr_ovb' || tabId === 'tlr_ang') {
    const { data: fins } = await sb.from('inbi_pembiayaan').select('*').in('status', ['READY_DISBURSE', 'ACTIVE']);
    area.innerHTML = `<div class="bg-white p-4 rounded-xl border shadow-sm"><h2 class="font-bold text-base text-teal-900 mb-3">Pencairan & Angsuran Pembiayaan</h2>${(fins || []).map(f => `<div class="border-b py-2 flex justify-between items-center text-xs"><span><b>${f.no_kontrak}</b> — ${f.nama_nasabah} | Sisa: <b>${rp(f.sisa_kewajiban)}</b> (${f.status})</span><button onclick="${f.status === 'READY_DISBURSE' ? `disburseLoan('${f.no_kontrak}')` : `payInstallment('${f.no_kontrak}')`}" class="bg-emerald-600 text-white px-3 py-1 rounded font-bold">${f.status === 'READY_DISBURSE' ? 'Cairkan' : 'Bayar Angsuran'}</button></div>`).join('') || '<p class="text-xs text-slate-500">Belum ada kontrak pembiayaan aktif.</p>'}</div>`;
  }

  else if (tabId === 'htlr_oto' || tabId === 'bosm_oto') {
    const stFilter = tabId === 'htlr_oto' ? 'PENDING_HTLR' : 'PENDING_BOSM';
    const { data: pend } = await sb.from('inbi_transaksi').select('*').eq('status', stFilter);
    area.innerHTML = `<div class="bg-white p-4 rounded-xl border shadow-sm"><h2 class="font-bold text-base text-teal-900 mb-3">Antrean Otorisasi (${stFilter})</h2>${(pend || []).map(p => `<div class="border-b py-2 flex justify-between items-center text-xs"><span><b>${p.kode_trx}</b> — ${p.jenis_trx} ${p.no_rekening} (${rp(p.nominal)})</span><button onclick="approvePendingTrx('${p.kode_trx}')" class="bg-emerald-600 text-white px-3 py-1 rounded font-bold">Otorisasi</button></div>`).join('') || '<p class="text-xs text-slate-500">Tidak ada antrean otorisasi.</p>'}</div>`;
  }

  else if (tabId === 'htlr_vault' || tabId === 'bosm_eod') {
    area.innerHTML = `<div class="bg-white p-5 rounded-xl border shadow-sm max-w-lg space-y-3"><h2 class="font-bold text-base text-teal-900">Kontrol Vault & Cabang (${systemStatus.status_cabang})</h2><p class="text-sm font-bold">Saldo Vault: ${rp(systemStatus.saldo_vault)}</p><div class="flex gap-2"><button onclick="adjustVault(500000000)" class="bg-teal-800 text-white text-xs font-bold px-3 py-2 rounded">+ Vault 500 Jt</button><button onclick="toggleBranch('OPEN')" class="bg-emerald-600 text-white text-xs font-bold px-3 py-2 rounded">Buka Cabang</button><button onclick="toggleBranch('CLOSED')" class="bg-red-600 text-white text-xs font-bold px-3 py-2 rounded">Tutup Cabang</button></div></div>`;
  }

  else if (tabId === 'bosm_audit' || tabId === 'bo_gl' || tabId === 'bo_rep' || tabId === 'bo_biaya') {
    const { data: logs } = await sb.from('inbi_audit_log').select('*').order('created_at', { ascending: false }).limit(20);
    const { data: gls } = await sb.from('inbi_jurnal_gl').select('*').order('created_at', { ascending: false }).limit(20);
    area.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 gap-4"><div class="bg-white p-4 rounded-xl border shadow-sm"><h3 class="font-bold text-sm text-teal-900 mb-2">Jurnal General Ledger</h3>${(gls || []).map(g => `<div class="border-b py-1 text-xs flex justify-between"><span>[${g.posisi}] ${g.akun_gl}</span><b>${rp(g.nominal)}</b></div>`).join('')}</div><div class="bg-white p-4 rounded-xl border shadow-sm"><h3 class="font-bold text-sm text-teal-900 mb-2">Audit Trail Pegawai</h3>${(logs || []).map(l => `<div class="border-b py-1 text-xs"><b>${l.jabatan}:</b> ${l.detail}</div>`).join('')}</div></div>`;
  }

  else {
    const { data: fins } = await sb.from('inbi_pembiayaan').select('*').order('created_at', { ascending: false });
    area.innerHTML = `<div class="bg-white p-5 rounded-xl border shadow-sm"><h2 class="font-bold text-base text-teal-900 mb-3">Meja Kerja ${currentPegawai.nama_jabatan}</h2><div class="space-y-2 text-xs">${(fins || []).map(f => `<div class="border p-3 rounded flex justify-between items-center"><span><b>${f.no_kontrak}</b> — ${f.nama_nasabah} (${rp(f.plafon_pengajuan)}) | Status: <b>${f.status}</b></span><div class="flex gap-1">${f.status === 'SUBMITTED_RISK' ? `<button onclick="recommendRisk('${f.no_kontrak}','RECOMMENDED')" class="bg-blue-600 text-white px-2 py-1 rounded">Rekomendasi Risk</button>` : ''}${f.status === 'RECOMMENDED' ? `<button onclick="bmApproveFin('${f.no_kontrak}',${f.plafon_pengajuan})" class="bg-emerald-600 text-white px-2 py-1 rounded">Approve BM</button>` : ''}${f.status === 'APPROVED_BM' ? `<button onclick="verifyAkad('${f.no_kontrak}')" class="bg-teal-800 text-white px-2 py-1 rounded">Sahkan Akad</button>` : ''}</div></div>`).join('') || '<p class="text-slate-500">Siap memproses portofolio nasabah.</p>'}</div></div>`;
  }
}

window.approvePendingTrx = async (kode) => {
  const { data: t } = await sb.from('inbi_transaksi').select('*').eq('kode_trx', kode).single();
  const { data: r } = await sb.from('inbi_rekening').select('*').eq('no_rekening', t.no_rekening).single();
  const saldoBaru = t.jenis_trx === 'TARIK_TUNAI' ? Number(r.saldo) - Number(t.nominal) : Number(r.saldo) + Number(t.nominal);
  await sb.from('inbi_rekening').update({ saldo: saldoBaru }).eq('no_rekening', t.no_rekening);
  await sb.from('inbi_transaksi').update({ status: 'SUCCESS', saldo_akhir: saldoBaru }).eq('kode_trx', kode);
  window.refreshActiveTab();
};
window.adjustVault = async (n) => { await sb.from('inbi_system_status').update({ saldo_vault: Number(systemStatus.saldo_vault) + n }).eq('id', 1); await loadSystemHeader(); window.refreshActiveTab(); };
window.toggleBranch = async (st) => { await sb.from('inbi_system_status').update({ status_cabang: st }).eq('id', 1); await loadSystemHeader(); window.refreshActiveTab(); };
window.recommendRisk = async (no, st) => { await sb.from('inbi_pembiayaan').update({ status: st }).eq('no_kontrak', no); window.refreshActiveTab(); };
window.bmApproveFin = async (no, p) => { await sb.from('inbi_pembiayaan').update({ status: 'APPROVED_BM', plafon_disetujui: p }).eq('no_kontrak', no); window.refreshActiveTab(); };
window.verifyAkad = async (no) => { await sb.from('inbi_pembiayaan').update({ status: 'READY_DISBURSE' }).eq('no_kontrak', no); window.refreshActiveTab(); };
window.disburseLoan = async (no) => {
  const { data: f } = await sb.from('inbi_pembiayaan').select('*').eq('no_kontrak', no).single();
  const { data: r } = await sb.from('inbi_rekening').select('*').eq('no_rekening', f.no_rekening_pencairan).single();
  await sb.from('inbi_rekening').update({ saldo: Number(r.saldo) + Number(f.plafon_disetujui || f.plafon_pengajuan) }).eq('no_rekening', r.no_rekening);
  await sb.from('inbi_pembiayaan').update({ status: 'ACTIVE' }).eq('no_kontrak', no);
  window.refreshActiveTab();
};
window.payInstallment = async (no) => {
  const { data: f } = await sb.from('inbi_pembiayaan').select('*').eq('no_kontrak', no).single();
  const sisa = Math.max(0, Number(f.sisa_kewajiban) - Number(f.angsuran_bulanan));
  await sb.from('inbi_pembiayaan').update({ sisa_kewajiban: sisa, status: sisa === 0 ? 'PAID_OFF' : 'ACTIVE' }).eq('no_kontrak', no);
  window.refreshActiveTab();
};
      
