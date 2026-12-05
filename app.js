const SB_URL = 'https://' + 'oybnzwswrnmgqqxawbtp.supabase.co';
const SB_KEY = 'sb_publishable_obPwHMj1VbzXFkuARWE3hw_7pdsfIFX';

let profilAktif = null;
let tokenAktif = null;
const rp = (angka) => 'Rp ' + Number(angka || 0).toLocaleString('id-ID');

// Fungsi bantu akses database Supabase langsung
async function dbQuery(endpoint, method = 'GET', body = null) {
  const headers = {
    'apikey': SB_KEY,
    'Authorization': 'Bearer ' + (tokenAktif || SB_KEY),
    'Content-Type': 'application/json',
    'Prefer': 'return=representation'
  };
  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${SB_URL}/rest/v1/${endpoint}`, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal akses database');
  return data;
}

// 1. PROSES LOGIN PEGAWAI
document.getElementById('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btn-login');
  const msg = document.getElementById('login-msg');
  btn.textContent = 'Memverifikasi...';
  btn.disabled = true;
  msg.classList.add('hidden');

  try {
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-pass').value;

    const res = await fetch(`${SB_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const authData = await res.json();

    if (!res.ok) {
      throw new Error(authData.error_description || authData.msg || 'Email atau sandi salah');
    }

    tokenAktif = authData.access_token;
    const listPegawai = await dbQuery(`pegawai?id=eq.${authData.user.id}&select=*`);
    
    if (!listPegawai || listPegawai.length === 0) {
      throw new Error(`Akun valid, tapi UID (${authData.user.id}) belum dimasukkan ke tabel pegawai!`);
    }

    profilAktif = listPegawai[0];
    masukKeDashboard();
  } catch (err) {
    msg.textContent = err.message;
    msg.classList.remove('hidden');
    btn.textContent = 'Masuk ke Terminal Cabang';
    btn.disabled = false;
  }
});

function masukKeDashboard() {
  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('app-screen').classList.remove('hidden');
  document.getElementById('info-pegawai').textContent = `${profilAktif.nama} (${profilAktif.jabatan}) • NIP: ${profilAktif.nip}`;

  const jab = profilAktif.jabatan.toUpperCase();
  if (jab === 'CS' || jab === 'BM') document.getElementById('modul-cs').classList.remove('hidden');
  if (jab === 'TELLER' || jab === 'BM') document.getElementById('modul-teller').classList.remove('hidden');
  if (jab === 'AO' || jab === 'BM') document.getElementById('modul-ao').classList.remove('hidden');
  if (jab === 'BM') document.getElementById('modul-bm').classList.remove('hidden');

  muatSemuaData();
  setInterval(muatSemuaData, 3000);
}

function prosesLogout() {
  location.reload();
}

// 2. MUAT DATA REAL-TIME
async function muatSemuaData() {
  try {
    const listRek = await dbQuery('rekening?select=*&order=created_at.desc');
    const listTrx = await dbQuery('transaksi?select=*&order=created_at.desc&limit=15');

    document.getElementById('stat-nasabah').textContent = listRek.length;
    const totalDpk = listRek.reduce((acc, item) => acc + Number(item.saldo), 0);
    document.getElementById('stat-dpk').textContent = rp(totalDpk);

    document.getElementById('tbody-rekening').innerHTML = listRek.map(r => `
      <tr>
        <td><strong>${r.no_rek}</strong></td>
        <td>${r.nama_nasabah}</td>
        <td>${r.produk}<br><small>${r.akad}</small></td>
        <td><strong>${rp(r.saldo)}</strong></td>
        <td>${r.status}</td>
      </tr>
    `).join('');

    const pending = listTrx.filter(t => t.status === 'PENDING_BM');
    document.getElementById('stat-pending').textContent = pending.length;

    document.getElementById('daftar-otorisasi').innerHTML = pending.length === 0
      ? '<p><small>Tidak ada transaksi menunggu otorisasi.</small></p>'
      : pending.map(p => `
        <div style="border:1px solid #ddd; padding:10px; border-radius:8px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center;">
          <div><strong>${p.jenis}</strong> • Rek: ${p.rek_asal} • <strong>${rp(p.nominal)}</strong><br><small>Petugas: ${p.petugas}</small></div>
          <button onclick="accTransaksi(${p.id}, '${p.rek_asal}', ${p.nominal})" class="btn-primary">Setujui (ACC)</button>
        </div>
      `).join('');

    document.getElementById('tbody-transaksi').innerHTML = listTrx.map(t => `
      <tr>
        <td>${t.kode_ref}</td>
        <td>${t.jenis}</td>
        <td>${t.rek_asal || '-'} ${t.rek_tujuan ? '→ ' + t.rek_tujuan : ''}</td>
        <td>${rp(t.nominal)}</td>
        <td><strong>${t.status}</strong></td>
        <td><button onclick='tampilStruk(${JSON.stringify(t)})' class="btn-outline">Resi</button></td>
      </tr>
    `).join('');
  } catch (e) {
    console.error(e);
  }
}

// 3. CUSTOMER SERVICE
document.getElementById('form-cs').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const [produk, akad] = document.getElementById('cs-produk').value.split('|');
    const setoran = Number(document.getElementById('cs-setoran').value);
    const noRek = '710' + Math.floor(1000000 + Math.random() * 9000000);

    await dbQuery('rekening', 'POST', {
      no_rek: noRek,
      nik: document.getElementById('cs-nik').value,
      nama_nasabah: document.getElementById('cs-nama').value,
      ibu_kandung: document.getElementById('cs-ibu').value,
      no_hp: document.getElementById('cs-hp').value,
      produk, akad, saldo: setoran
    });

    const trx = {
      kode_ref: 'CS-' + Date.now().toString().slice(-6),
      jenis: 'PEMBUKAAN REKENING',
      rek_asal: noRek, nominal: setoran,
      keterangan: `Setoran awal ${produk}`,
      status: 'BERHASIL', petugas: profilAktif.nama
    };
    await dbQuery('transaksi', 'POST', trx);
    e.target.reset();
    tampilStruk(trx);
    muatSemuaData();
  } catch (err) { alert('Gagal: ' + err.message); }
});

// 4. TELLER
document.getElementById('form-teller').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const jenis = document.getElementById('tl-jenis').value;
    const rekAsal = document.getElementById('tl-rek-asal').value.trim();
    const rekTujuan = document.getElementById('tl-rek-tujuan').value.trim();
    const nominal = Number(document.getElementById('tl-nominal').value);
    const ket = document.getElementById('tl-ket').value;

    const listAsal = await dbQuery(`rekening?no_rek=eq.${rekAsal}&select=*`);
    if (!listAsal.length) return alert('Nomor rekening asal tidak ditemukan!');
    const nasabah = listAsal[0];

    if (jenis === 'TARIK TUNAI' && nominal >= 10000000) {
      if (Number(nasabah.saldo) < nominal) return alert('Saldo nasabah tidak mencukupi!');
      await dbQuery('transaksi', 'POST', {
        kode_ref: 'TL-' + Date.now().toString().slice(-6),
        jenis, rek_asal: rekAsal, nominal, keterangan: ket,
        status: 'PENDING_BM', petugas: profilAktif.nama
      });
      alert('Nominal >= Rp 10 Juta masuk ke antrean otorisasi Branch Manager!');
      e.target.reset();
      return muatSemuaData();
    }

    let saldoBaru = Number(nasabah.saldo);
    if (jenis === 'SETOR TUNAI') saldoBaru += nominal;
    else if (jenis === 'TARIK TUNAI') {
      if (saldoBaru < nominal) return alert('Saldo tidak cukup!');
      saldoBaru -= nominal;
    } else if (jenis === 'TRANSFER') {
      if (!rekTujuan) return alert('Masukkan rekening tujuan!');
      const listTuj = await dbQuery(`rekening?no_rek=eq.${rekTujuan}&select=*`);
      if (!listTuj.length) return alert('Rekening tujuan tidak ditemukan!');
      if (saldoBaru < nominal) return alert('Saldo pengirim tidak cukup!');
      saldoBaru -= nominal;
      await dbQuery(`rekening?no_rek=eq.${rekTujuan}`, 'PATCH', { saldo: Number(listTuj[0].saldo) + nominal });
    }

    await dbQuery(`rekening?no_rek=eq.${rekAsal}`, 'PATCH', { saldo: saldoBaru });
    const trx = {
      kode_ref: 'TL-' + Date.now().toString().slice(-6),
      jenis, rek_asal: rekAsal, rek_tujuan: rekTujuan || null,
      nominal, keterangan: ket, status: 'BERHASIL', petugas: profilAktif.nama
    };
    await dbQuery('transaksi', 'POST', trx);
    e.target.reset();
    tampilStruk(trx);
    muatSemuaData();
  } catch (err) { alert('Gagal: ' + err.message); }
});

// 5. OTORISASI BM
async function accTransaksi(idTrx, noRek, nominal) {
  try {
    const listAsal = await dbQuery(`rekening?no_rek=eq.${noRek}&select=*`);
    if (!listAsal.length || Number(listAsal[0].saldo) < nominal) return alert('Saldo tidak cukup!');
    await dbQuery(`rekening?no_rek=eq.${noRek}`, 'PATCH', { saldo: Number(listAsal[0].saldo) - nominal });
    await dbQuery(`transaksi?id=eq.${idTrx}`, 'PATCH', { status: 'BERHASIL' });
    alert('Transaksi berhasil diotorisasi!');
    muatSemuaData();
  } catch (err) { alert('Gagal ACC: ' + err.message); }
}

// 6. ACCOUNT OFFICER
document.getElementById('form-ao').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const noRek = document.getElementById('ao-rek').value.trim();
    const akad = document.getElementById('ao-akad').value;
    const pokok = Number(document.getElementById('ao-pokok').value);
    const margin = Number(document.getElementById('ao-margin').value);
    const tenor = Number(document.getElementById('ao-tenor').value);

    const listAsal = await dbQuery(`rekening?no_rek=eq.${noRek}&select=*`);
    if (!listAsal.length) return alert('Rekening pencairan tidak ditemukan!');
    });
    await dbQuery(`rekening?no_rek=eq.${noRek}`, 'PATCH', { saldo: Number(listAsal[0].saldo) + pokok });

    const trx = {
      kode_ref: 'AO-' + Date.now().toString().slice(-6),
      jenis: 'PENCAIRAN ' + akad.toUpperCase(),
      rek_asal: noRek, nominal: pokok,
      keterangan: `Tenor ${tenor} bln | Margin ${rp(margin)}`,
      status: 'BERHASIL', petugas: profilAktif.nama
    };
    await dbQuery('transaksi', 'POST', trx);
    e.target.reset();
    tampilStruk(trx);
    muatSemuaData();
  } catch (err) { alert('Gagal: ' + err.message); }
});

function tampilStruk(trx) {
  document.getElementById('konten-struk').innerHTML = `
    <div><strong>NO. REF :</strong> ${trx.kode_ref}</div>
    <div><strong>JENIS   :</strong> ${trx.jenis}</div>
    <div><strong>REKENING:</strong> ${trx.rek_asal || '-'}</div>
    ${trx.rek_tujuan ? `<div><strong>TUJUAN  :</strong> ${trx.rek_tujuan}</div>` : ''}
    <div><strong>NOMINAL :</strong> ${rp(trx.nominal)}</div>
    <div><strong>STATUS  :</strong> ${trx.status}</div>
    <div><strong>PETUGAS :</strong> ${trx.petugas}</div>
  `;
  document.getElementById('modal-struk').classList.remove('hidden');
}

function tutupStruk() {
  document.getElementById('modal-struk').classList.add('hidden');
}
