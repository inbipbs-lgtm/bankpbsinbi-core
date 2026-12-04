const SUPABASE_URL = 'https://supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_obPwHMj1VbzXFkuARWE3hw_7pdsfIFX';

let sb = null;
if (window.supabase) {
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
} else {
  alert('Library Supabase gagal dimuat. Periksa koneksi internet lalu refresh!');
}

let profilAktif = null;
const rp = (angka) => 'Rp ' + Number(angka || 0).toLocaleString('id-ID');

window.addEventListener('DOMContentLoaded', async () => {
  if (!sb) return;
  const { data: { session } } = await sb.auth.getSession();
  if (session) {
    await muatProfilPegawai(session.user.id);
  }
});

document.getElementById('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!sb) return alert('Koneksi Supabase belum siap!');
  
  const btn = document.getElementById('btn-login');
  const msg = document.getElementById('login-msg');
  btn.textContent = 'Memverifikasi Kredensial...';
  btn.disabled = true;
  msg.classList.add('hidden');

  try {
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-pass').value;

    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      msg.textContent = 'Gagal masuk: ' + error.message;
      msg.classList.remove('hidden');
      btn.textContent = 'Masuk ke Terminal Cabang';
      btn.disabled = false;
      return;
    }
    await muatProfilPegawai(data.user.id);
  } catch (err) {
    alert('Error: ' + err.message);
    btn.textContent = 'Masuk ke Terminal Cabang';
    btn.disabled = false;
  }
});

async function muatProfilPegawai(userId) {
  const { data, error } = await sb.from('pegawai').select('*').eq('id', userId).single();
  if (error || !data) {
    alert('Login berhasil, tetapi UID (' + userId + ') belum didaftarkan di tabel pegawai!');
    await sb.auth.signOut();
    location.reload();
    return;
  }

  profilAktif = data;
  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('app-screen').classList.remove('hidden');
  document.getElementById('info-pegawai').textContent = `${data.nama} (${data.jabatan}) • NIP: ${data.nip}`;

  if (data.jabatan === 'CS' || data.jabatan === 'BM') document.getElementById('modul-cs').classList.remove('hidden');
  if (data.jabatan === 'TELLER' || data.jabatan === 'BM') document.getElementById('modul-teller').classList.remove('hidden');
  if (data.jabatan === 'AO' || data.jabatan === 'BM') document.getElementById('modul-ao').classList.remove('hidden');
  if (data.jabatan === 'BM') document.getElementById('modul-bm').classList.remove('hidden');

  await muatSemuaData();
  setInterval(muatSemuaData, 3000);
}

async function prosesLogout() {
  await sb.auth.signOut();
  location.reload();
}

async function muatSemuaData() {
  const { data: listRek } = await sb.from('rekening').select('*').order('created_at', { ascending: false });
  const { data: listTrx } = await sb.from('transaksi').select('*').order('created_at', { ascending: false }).limit(15);

  if (listRek) {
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
  }

  if (listTrx) {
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
  }
}

document.getElementById('form-cs').addEventListener('submit', async (e) => {
  e.preventDefault();
  const [produk, akad] = document.getElementById('cs-produk').value.split('|');
  const setoran = Number(document.getElementById('cs-setoran').value);
  const noRek = '710' + Math.floor(1000000 + Math.random() * 9000000);

  const { error } = await sb.from('rekening').insert([{
    no_rek: noRek,
    nik: document.getElementById('cs-nik').value,
    nama_nasabah: document.getElementById('cs-nama').value,
    ibu_kandung: document.getElementById('cs-ibu').value,
    no_hp: document.getElementById('cs-hp').value,
    produk, akad, saldo: setoran
  }]);

  if (error) return alert('Gagal buka rekening: ' + error.message);

  const trx = {
    kode_ref: 'CS-' + Date.now().toString().slice(-6),
    jenis: 'PEMBUKAAN REKENING',
    rek_asal: noRek,
    nominal: setoran,
    keterangan: `Setoran awal ${produk}`,
    status: 'BERHASIL',
    petugas: profilAktif.nama
  };
  await sb.from('transaksi').insert([trx]);
  e.target.reset();
  tampilStruk(trx);
  await muatSemuaData();
});

document.getElementById('form-teller').addEventListener('submit', async (e) => {
  e.preventDefault();
  const jenis = document.getElementById('tl-jenis').value;
  const rekAsal = document.getElementById('tl-rek-asal').value.trim();
  const rekTujuan = document.getElementById('tl-rek-tujuan').value.trim();
  const nominal = Number(document.getElementById('tl-nominal').value);
  const ket = document.getElementById('tl-ket').value;

  const { data: nasabah } = await sb.from('rekening').select('*').eq('no_rek', rekAsal).single();
  if (!nasabah) return alert('Nomor rekening asal tidak ditemukan!');

  if (jenis === 'TARIK TUNAI' && nominal >= 10000000) {
    if (nasabah.saldo < nominal) return alert('Saldo nasabah tidak mencukupi!');
    await sb.from('transaksi').insert([{
      kode_ref: 'TL-' + Date.now().toString().slice(-6),
      jenis, rek_asal: rekAsal, nominal, keterangan: ket,
      status: 'PENDING_BM', petugas: profilAktif.nama
    }]);
    alert('Nominal >= Rp 10.000.000 masuk ke antrean otorisasi Branch Manager!');
    e.target.reset();
    return muatSemuaData();
  }

  let saldoBaru = Number(nasabah.saldo);
  if (jenis === 'SETOR TUNAI') {
    saldoBaru += nominal;
  } else if (jenis === 'TARIK TUNAI') {
    if (saldoBaru < nominal) return alert('Saldo tidak cukup!');
    saldoBaru -= nominal;
  } else if (jenis === 'TRANSFER') {
    if (!rekTujuan) return alert('Masukkan rekening tujuan!');
    const { data: tujuan } = await sb.from('rekening').select('*').eq('no_rek', rekTujuan).single();
    if (!tujuan) return alert('Rekening tujuan tidak ditemukan!');
    if (saldoBaru < nominal) return alert('Saldo pengirim tidak cukup!');
    saldoBaru -= nominal;
    await sb.from('rekening').update({ saldo: Number(tujuan.saldo) + nominal }).eq('no_rek', rekTujuan);
  }

  await sb.from('rekening').update({ saldo: saldoBaru }).eq('no_rek', rekAsal);
  const trx = {
    kode_ref: 'TL-' + Date.now().toString().slice(-6),
    jenis, rek_asal: rekAsal, rek_tujuan: rekTujuan || null,
    nominal, keterangan: ket, status: 'BERHASIL', petugas: profilAktif.nama
  };
  await sb.from('transaksi').insert([trx]);
  e.target.reset();
  tampilStruk(trx);
  await muatSemuaData();
});

async function accTransaksi(idTrx, noRek, nominal) {
  const { data: nasabah } = await sb.from('rekening').select('*').eq('no_rek', noRek).single();
  if (!nasabah || nasabah.saldo < nominal) return alert('Saldo nasabah tidak mencukupi!');

  await sb.from('rekening').update({ saldo: Number(nasabah.saldo) - nominal }).eq('no_rek', noRek);
  await sb.from('transaksi').update({ status: 'BERHASIL' }).eq('id', idTrx);
  alert('Transaksi berhasil diotorisasi!');
  await muatSemuaData();
}

document.getElementById('form-ao').addEventListener('submit', async (e) => {
  e.preventDefault();
  const noRek = document.getElementById('ao-rek').value.trim();
  const akad = document.getElementById('ao-akad').value;
  const pokok = Number(document.getElementById('ao-pokok').value);
  const margin = Number(document.getElementById('ao-margin').value);
  const tenor = Number(document.getElementById('ao-tenor').value);

  const { data: nasabah } = await sb.from('rekening').select('*').eq('no_rek', noRek).single();
  if (!nasabah) return alert('Rekening pencairan tidak ditemukan!');

  await sb.from('pembiayaan').insert([{
    no_akad: 'AKD-' + Date.now().toString().slice(-6),
    no_rek: noRek, akad, pokok, margin, tenor
  }]);

  await sb.from('rekening').update({ saldo: Number(nasabah.saldo) + pokok }).eq('no_rek', noRek);
  const trx = {
    kode_ref: 'AO-' + Date.now().toString().slice(-6),
    jenis: 'PENCAIRAN ' + akad.toUpperCase(),
    rek_asal: noRek, nominal: pokok,
    keterangan: `Tenor ${tenor} bln | Margin ${rp(margin)}`,
    status: 'BERHASIL', petugas: profilAktif.nama
  };
  await sb.from('transaksi').insert([trx]);
  e.target.reset();
  tampilStruk(trx);
  await muatSemuaData();
});

function tampilStruk(trx) {
