const SUPABASE_URL = 'https:/oybnzwswrnmgqqxawbtp./supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_obFhWMjIVbrXfKWARME3nw_7pdsf3FX';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
const rupiah = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID');

const ROLE_MAP = {
    'cs@bankpbsinbi.com': { nip: '1001', role: 'CS', nama: 'Aisyah (Customer Service)' },
    'teller@bankpbsinbi.com': { nip: '1002', role: 'TELLER', nama: 'Budi (Teller Loket 1)' },
    'ao@bankpbsinbi.com': { nip: '1003', role: 'AO', nama: 'Citra (Account Officer)' },
    'spv@bankpbsinbi.com': { nip: '1004', role: 'SPV', nama: 'Dedi (Supervisor / BOSM)' },
    'bm@bankpbsinbi.com': { nip: '1005', role: 'BM', nama: 'Hendra (Branch Manager)' }
};

async function login() {
    const email = document.getElementById('login-email').value.trim().toLowerCase();
    const password = document.getElementById('login-password').value;
    const errEl = document.getElementById('login-error');
    const btn = document.getElementById('btn-login');

    if (!email || !password) {
        errEl.innerText = 'Email dan kata sandi wajib diisi.';
        return;
    }

    btn.innerText = 'Memeriksa Akun...';
    btn.disabled = true;
    errEl.innerText = '';

    const { data, error } = await db.auth.signInWithPassword({ email, password });

    btn.innerText = 'Masuk ke Sistem Core Banking';
    btn.disabled = false;

    if (error) {
        errEl.innerText = 'Login gagal: ' + error.message;
        return;
    }

    const profil = ROLE_MAP[email] || { nip: '1099', role: 'CS', nama: email };
    currentUser = { email, ...profil };

    document.getElementById('user-info').innerText = `${currentUser.nama} | NIP: ${currentUser.nip}`;
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app-screen').classList.remove('hidden');
    document.getElementById('btn-logout').classList.remove('hidden');

    ['CS', 'TELLER', 'AO', 'SPV', 'BM'].forEach(r => document.getElementById('modul-' + r).classList.add('hidden'));
    const modulAktif = document.getElementById('modul-' + currentUser.role);
    if (modulAktif) modulAktif.classList.remove('hidden');

    await muatSemuaData();
    db.channel('bsi-live').on('postgres_changes', { event: '*', schema: 'public' }, () => muatSemuaData()).subscribe();
}

async function logout() {
    await db.auth.signOut();
    location.reload();
}

function toggleFormCS() {
    const aksi = document.getElementById('cs-aksi').value;
    document.getElementById('form-cs-buka').classList.toggle('hidden', aksi !== 'BUKA_REK');
    document.getElementById('cs-norek-existing').classList.toggle('hidden', aksi === 'BUKA_REK');
}

async function prosesCS() {
    const aksi = document.getElementById('cs-aksi').value;
    const ref = 'CS-' + Date.now().toString().slice(-7);
    if (aksi === 'BUKA_REK') {
        const nik = document.getElementById('cs-nik').value;
        const nama = document.getElementById('cs-nama').value;
        if (!nik || !nama) return alert('NIK dan Nama wajib diisi!');
        const norek = '71' + Math.floor(10000000 + Math.random() * 90000000);
        const cif = 'CIF' + Math.floor(100000 + Math.random() * 900000);
        await db.from('rekening_nasabah').insert([{
            no_rekening: norek, no_cif: cif, nik, nama_lengkap: nama,
            nama_ibu_kandung: document.getElementById('cs-ibu').value,
            no_hp: document.getElementById('cs-hp').value,
            alamat: document.getElementById('cs-alamat').value,
            produk_akad: document.getElementById('cs-produk').value,
            saldo: 0, status_rekening: 'PENDING_SETORAN', created_by: currentUser.nip
        }]);
        await catatLog(ref, 'BUKA_REKENING', norek, 0, 'Non-Kas (CIF Baru)', 'Menunggu Setor Awal Teller', currentUser.nip, '-');
        alert(`Rekening ${norek} terbentuk! Arahkan nasabah ke Teller untuk Setor Awal.`);
    } else {
        const norek = document.getElementById('cs-norek-existing').value;
        if (!norek) return alert('Masukkan Nomor Rekening!');
        if (aksi === 'BLOKIR') {
            await db.from('rekening_nasabah').update({ status_rekening: 'TERBLOKIR' }).eq('no_rekening', norek);
            await catatLog(ref, 'BLOKIR_REKENING', norek, 0, 'Rekening Dikunci', 'Permintaan Nasabah', currentUser.nip, '-');
            alert('Rekening DIBLOKIR.');
        } else if (aksi === 'AKTIVASI_DIGITAL') {
            await db.from('rekening_nasabah').update({ fasilitas_kartu: 'ATM GPN AKTIF', mbanking_aktif: true }).eq('no_rekening', norek);
            await catatLog(ref, 'AKTIVASI_MBANKING', norek, 0, 'E-Channel Aktif', 'Kartu & M-Banking Aktif', currentUser.nip, '-');
            alert('ATM & M-Banking Aktif.');
        } else {
            await db.from('antrean_otorisasi').insert([{ kode_ref: ref, modul_asal: 'CS', jenis_aksi: aksi, no_rekening: norek, nominal: 0, maker_nip: currentUser.nip, target_role: 'SPV' }]);
            alert('Permintaan berhasil masuk ke antrean SPV.');
        }
    }
    await muatSemuaData();
}
async function prosesTeller() {
    const jenis = document.getElementById('tel-jenis').value;
    const norek = document.getElementById('tel-norek').value.trim();
    const tujuan = document.getElementById('tel-tujuan').value.trim();
    const nominal = Number(document.getElementById('tel-nominal').value);
    const ket = document.getElementById('tel-ket').value || '-';
    const ref = 'TRX-' + Date.now().toString().slice(-7);

    if (jenis === 'OPEN_TILL') {
        const { data: v } = await db.from('manajemen_kas').select('*').eq('id', 'VAULT_CABANG').single();
        if (!v || Number(v.saldo_fisik) < 50000000) return alert('Saldo Brankas tidak mencukupi!');
        await db.from('manajemen_kas').update({ saldo_fisik: Number(v.saldo_fisik) - 50000000 }).eq('id', 'VAULT_CABANG');
        await db.from('manajemen_kas').update({ saldo_fisik: 50000000, status_kas: 'BUKA' }).eq('id', 'TILL_1002');
        await catatLog(ref, 'OPEN_TILL', '-', 50000000, '(D) Kas Laci Teller', '(K) Brankas Vault', currentUser.nip, 'AUTO');
        alert('Kas Teller dibuka dengan modal Rp50.000.000.');
        return await muatSemuaData();
    }

    if (jenis === 'CLOSE_TILL') {
        const { data: t } = await db.from('manajemen_kas').select('*').eq('id', 'TILL_1002').single();
        const { data: v } = await db.from('manajemen_kas').select('*').eq('id', 'VAULT_CABANG').single();
        const sisa = Number(t?.saldo_fisik || 0);
        await db.from('manajemen_kas').update({ saldo_fisik: Number(v?.saldo_fisik || 0) + sisa }).eq('id', 'VAULT_CABANG');
        await db.from('manajemen_kas').update({ saldo_fisik: 0, status_kas: 'TUTUP' }).eq('id', 'TILL_1002');
        await catatLog(ref, 'CLOSE_TILL', '-', sisa, '(D) Brankas Vault', '(K) Kas Laci Teller', currentUser.nip, 'AUTO');
        alert('Kas Teller ditutup & disetor ke Brankas.');
        return await muatSemuaData();
    }

    if (!norek || nominal <= 0) return alert('Nomor Rekening & Nominal wajib diisi!');
    const { data: rek } = await db.from('rekening_nasabah').select('*').eq('no_rekening', norek).single();
    if (!rek || rek.status_rekening === 'TERBLOKIR' || rek.status_rekening === 'TUTUP') {
        return alert('Rekening tidak ditemukan / sedang terblokir / sudah tutup!');
    }

    const { data: till } = await db.from('manajemen_kas').select('*').eq('id', 'TILL_1002').single();

    if (jenis === 'SETOR_TUNAI') {
        await db.from('rekening_nasabah').update({ saldo: Number(rek.saldo) + nominal, status_rekening: 'AKTIF' }).eq('no_rekening', norek);
        await db.from('manajemen_kas').update({ saldo_fisik: Number(till?.saldo_fisik || 0) + nominal }).eq('id', 'TILL_1002');
        await catatLog(ref, 'SETOR_TUNAI', norek, nominal, '(D) Kas Teller', `(K) ${rek.produk_akad}`, currentUser.nip, '-');
        alert(`Setor Tunai ${rupiah(nominal)} SUKSES!`);
    } else if (jenis === 'TARIK_TUNAI' || jenis === 'TRANSFER_SESAMA') {
        if (Number(rek.saldo) < nominal) return alert('Saldo nasabah tidak cukup!');
        if (jenis === 'TARIK_TUNAI' && nominal >= 10000000) {
            const target = nominal > 50000000 ? 'BM' : 'SPV';
            await db.from('antrean_otorisasi').insert([{ kode_ref: ref, modul_asal: 'TELLER', jenis_aksi: jenis, no_rekening: norek, no_rekening_tujuan: tujuan, nominal, maker_nip: currentUser.nip, target_role: target }]);
            alert(`Transaksi >= Rp10 Jt! Masuk antrean ACC ${target}.`);
        } else {
            await eksekusiDebitTeller(ref, jenis, norek, tujuan, nominal, rek, till);
            alert(`Transaksi ${rupiah(nominal)} SUKSES!`);
        }
    } else if (jenis === 'BAYAR_ANGSURAN') {
        await db.from('manajemen_kas').update({ saldo_fisik: Number(till?.saldo_fisik || 0) + nominal }).eq('id', 'TILL_1002');
        await catatLog(ref, 'BAYAR_ANGSURAN', norek, nominal, '(D) Kas Teller', '(K) Piutang Syariah / ZISWAF', currentUser.nip, '-');
        alert('Pembayaran Angsuran / ZISWAF tercatat.');
    }
    await muatSemuaData();
}

async function eksekusiDebitTeller(ref, jenis, norek, tujuan, nominal, rek, till) {
    await db.from('rekening_nasabah').update({ saldo: Number(rek.saldo) - nominal }).eq('no_rekening', norek);
    if (jenis === 'TRANSFER_SESAMA' && tujuan) {
        const { data: rt } = await db.from('rekening_nasabah').select('*').eq('no_rekening', tujuan).single();
        if (rt) await db.from('rekening_nasabah').update({ saldo: Number(rt.saldo) + nominal }).eq('no_rekening', tujuan);
        await catatLog(ref, jenis, norek, nominal, `(D) ${rek.produk_akad}`, `(K) Rek Tujuan ${tujuan}`, currentUser.nip, '-');
    } else {
        await db.from('manajemen_kas').update({ saldo_fisik: Math.max(0, Number(till?.saldo_fisik || 0) - nominal) }).eq('id', 'TILL_1002');
        await catatLog(ref, jenis, norek, nominal, `(D) ${rek.produk_akad}`, '(K) Kas Teller', currentUser.nip, '-');
    }
}
async function prosesAO() {
    const norek = document.getElementById('ao-norek').value.trim();
    const plafon = Number(document.getElementById('ao-plafon').value);
    const margin = Number(document.getElementById('ao-margin').value);
    const tenor = Number(document.getElementById('ao-tenor').value);
    const agunan = document.getElementById('ao-agunan').value;
    if (!norek || plafon <= 0 || !agunan) return alert('Data pembiayaan wajib lengkap!');
    const angsuran = Math.round((plafon + margin) / tenor);
    const kode = 'FIN-' + Date.now().toString().slice(-7);
    await db.from('pembiayaan_syariah').insert([{
        kode_pembiayaan: kode, no_rekening_nasabah: norek, jenis_akad: document.getElementById('ao-akad').value,
        plafon_pokok: plafon, margin_ujrah_nisbah: margin, tenor_bulan: tenor,
        angsuran_bulanan: angsuran, detail_agunan: agunan, slik_ojk: document.getElementById('ao-slik').value,
        ao_nip: currentUser.nip, status_pembiayaan: 'REVIEW_SPV'
    }]);
    alert(`Pengajuan ${kode} dikirim ke SPV untuk verifikasi!`);
    await muatSemuaData();
}

async function prosesACC(id, setuju) {
    const { data: item } = await db.from('antrean_otorisasi').select('*').eq('id', id).single();
    if (!item) return;
    if (!setuju) {
        await db.from('antrean_otorisasi').update({ status: 'DITOLAK', approver_nip: currentUser.nip }).eq('id', id);
        alert('Pengajuan DITOLAK.');
    } else {
        const { data: rek } = await db.from('rekening_nasabah').select('*').eq('no_rekening', item.no_rekening).single();
        const { data: till } = await db.from('manajemen_kas').select('*').eq('id', 'TILL_1002').single();
        if (item.jenis_aksi === 'BUKA_BLOKIR') await db.from('rekening_nasabah').update({ status_rekening: 'AKTIF' }).eq('no_rekening', item.no_rekening);
        if (item.jenis_aksi === 'TUTUP_REK') await db.from('rekening_nasabah').update({ status_rekening: 'TUTUP', saldo: 0 }).eq('no_rekening', item.no_rekening);
        if (item.jenis_aksi === 'TARIK_TUNAI' && rek) await eksekusiDebitTeller(item.kode_ref, 'TARIK_TUNAI', item.no_rekening, item.no_rekening_tujuan, Number(item.nominal), rek, till);
        await db.from('antrean_otorisasi').update({ status: 'DISETUJUI', approver_nip: currentUser.nip }).eq('id', id);
        alert('Otorisasi DISETUJUI!');
    }
    await muatSemuaData();
}

async function verifikasiSPV(id, lolos) {
    await db.from('pembiayaan_syariah').update({ status_pembiayaan: lolos ? 'MENUNGGU_ACC_BM' : 'DITOLAK', spv_nip: currentUser.nip }).eq('id', id);
    alert(lolos ? 'Berkas diteruskan ke Branch Manager!' : 'Pengajuan pembiayaan ditolak SPV.');
    await muatSemuaData();
}

async function cairkanBM(id, acc) {
    const { data: fin } = await db.from('pembiayaan_syariah').select('*').eq('id', id).single();
    if (!fin) return;
    if (!acc) {
        await db.from('pembiayaan_syariah').update({ status_pembiayaan: 'DITOLAK', bm_nip: currentUser.nip }).eq('id', id);
        alert('Pembiayaan ditolak Branch Manager.');
    } else {
        const { data: rek } = await db.from('rekening_nasabah').select('*').eq('no_rekening', fin.no_rekening_nasabah).single();
        if (rek) await db.from('rekening_nasabah').update({ saldo: Number(rek.saldo) + Number(fin.plafon_pokok), status_rekening: 'AKTIF' }).eq('no_rekening', fin.no_rekening_nasabah);
        await db.from('pembiayaan_syariah').update({ status_pembiayaan: 'CAIR_AKTIF', bm_nip: currentUser.nip }).eq('id', id);
        await catatLog(fin.kode_pembiayaan, 'PENCAIRAN_PEMBIAYAAN', fin.no_rekening_nasabah, fin.plafon_pokok, `(D) Piutang ${fin.jenis_akad}`, '(K) Rek Nasabah', fin.ao_nip, currentUser.nip);
        alert(`Pembiayaan ${fin.kode_pembiayaan} CAIR ke rekening nasabah!`);
    }
    await muatSemuaData();
}

async function catatLog(ref, jenis, norek, nominal, debit, kredit, maker, checker) {
    await db.from('jurnal_transaksi').insert([{ kode_ref: ref, jenis_transaksi: jenis, no_rekening: norek, nominal, jurnal_debit: debit, jurnal_kredit: kredit, maker_nip: maker, checker_nip: checker }]);
}

async function muatSemuaData() {
    const [{ data: reks }, { data: fins }, { data: accs }, { data: kas }, { data: logs }] = await Promise.all([
        db.from('rekening_nasabah').select('*').order('created_at', { ascending: false }),
        db.from('pembiayaan_syariah').select('*').order('created_at', { ascending: false }),
        db.from('antrean_otorisasi').select('*').eq('status', 'MENUNGGU_ACC').order('created_at', { ascending: false }),
        db.from('manajemen_kas').select('*'),
        db.from('jurnal_transaksi').select('*').order('created_at', { ascending: false }).limit(20)
    ]);

    const listRek = reks || [];
    const listFin = fins || [];
    const listAcc = accs || [];
    const listKas = kas || [];
    const listLog = logs || [];

    document.getElementById('kpi-nasabah').innerText = listRek.length;
    document.getElementById('kpi-dpk').innerText = rupiah(listRek.reduce((s, r) => s + Number(r.saldo || 0), 0));
    document.getElementById('kpi-pembiayaan').innerText = rupiah(listFin.filter(f => f.status_pembiayaan === 'CAIR_AKTIF').reduce((s, f) => s + Number(f.plafon_pokok || 0), 0));

    const vault = listKas.find(k => k.id === 'VAULT_CABANG')?.saldo_fisik || 0;
    const till = listKas.find(k => k.id === 'TILL_1002')?.saldo_fisik || 0;
    document.getElementById('kpi-kas').innerText = `${rupiah(vault)} / ${rupiah(till)}`;

    const antSpv = listAcc.filter(a => a.target_role === 'SPV').length + listFin.filter(f => f.status_pembiayaan === 'REVIEW_SPV').length;
    const antBm = listAcc.filter(a => a.target_role === 'BM').length + listFin.filter(f => f.status_pembiayaan === 'MENUNGGU_ACC_BM').length;
    document.getElementById('kpi-antrean').innerText = `${antSpv} / ${antBm}`;

    document.getElementById('tabel-acc-spv').innerHTML = listAcc.filter(a => a.target_role === 'SPV').map(a =>
        `<tr><td>${a.kode_ref}</td><td>${a.modul_asal}</td><td>${a.jenis_aksi}</td><td>${a.no_rekening}</td><td>${rupiah(a.nominal)}</td><td><button class="btn-acc" onclick="prosesACC('${a.id}',true)">ACC</button><button class="btn-rej" onclick="prosesACC('${a.id}',false)">Tolak</button></td></tr>`
    ).join('') || '<tr><td colspan="6">Tidak ada antrean SPV</td></tr>';

    document.getElementById('tabel-pembiayaan-spv').innerHTML = listFin.filter(f => f.status_pembiayaan === 'REVIEW_SPV').map(f =>
        `<tr><td>${f.kode_pembiayaan}</td><td>${f.no_rekening_nasabah}</td><td>${f.jenis_akad}</td><td>${rupiah(f.plafon_pokok)}</td><td>${f.slik_ojk}</td><td><button class="btn-acc" onclick="verifikasiSPV('${f.id}',true)">Lolos ke BM</button><button class="btn-rej" onclick="verifikasiSPV('${f.id}',false)">Tolak</button></td></tr>`
    ).join('') || '<tr><td colspan="6">Tidak ada berkas pembiayaan baru</td></tr>';

    document.getElementById('tabel-acc-bm').innerHTML = listAcc.filter(a => a.target_role === 'BM').map(a =>
        `<tr><td>${a.kode_ref}</td><td>${a.modul_asal}</td><td>${a.jenis_aksi}</td><td>${a.no_rekening}</td><td>${rupiah(a.nominal)}</td><td><button class="btn-acc" onclick="prosesACC('${a.id}',true)">ACC Final</button><button class="btn-rej" onclick="prosesACC('${a.id}',false)">Tolak</button></td></tr>`
    ).join('') || '<tr><td colspan="6">Tidak ada antrean BM</td></tr>';

    document.getElementById('tabel-pembiayaan-bm').innerHTML = listFin.filter(f => f.status_pembiayaan === 'MENUNGGU_ACC_BM').map(f =>
        `<tr><td>${f.kode_pembiayaan}</td><td>${f.no_rekening_nasabah}</td><td>${f.jenis_akad}</td><td>${rupiah(f.plafon_pokok)}</td><td>${rupiah(f.angsuran_bulanan)}</td><td><button class="btn-acc" onclick="cairkanBM('${f.id}',true)">Cairkan</button><button class="btn-rej" onclick="cairkanBM('${f.id}',false)">Tolak</button></td></tr>`
    ).join('') || '<tr><td colspan="6">Tidak ada pembiayaan menunggu ACC BM</td></tr>';

    document.getElementById('tabel-rekening').innerHTML = listRek.map(r =>
        `<tr><td>${r.no_rekening}</td><td>${r.no_cif}</td><td>${r.nama_lengkap}</td><td>${r.produk_akad}</td><td>${rupiah(r.saldo)}</td><td><span class="status-badge ${r.status_rekening}">${r.status_rekening}</span></td></tr>`
    ).join('') || '<tr><td colspan="6">Belum ada data nasabah</td></tr>';

    document.getElementById('tabel-jurnal').innerHTML = listLog.map(l =>
        `<tr><td>${l.kode_ref}</td><td>${l.jenis_transaksi}</td><td>${l.no_rekening}</td><td>${rupiah(l.nominal)}</td><td>${l.jurnal_debit} / ${l.jurnal_kredit}</td><td>${l.maker_nip}</td></tr>`
    ).join('') || '<tr><td colspan="6">Belum ada transaksi</td></tr>';
                                                                                                              }
