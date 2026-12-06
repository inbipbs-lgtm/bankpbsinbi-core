const SUPABASE_URL = 'https://supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_obFWdMjIVbzXfkWARWE3nw_7pdsfIFX';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
let currentUser = null;
const rupiah = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID');

function login() {
    const val = document.getElementById('login-nip').value.split('|');
    currentUser = { nip: val[0], role: val[1], nama: val[2] };
    document.getElementById('user-info').innerText = `${currentUser.nama} | NIP: ${currentUser.nip}`;
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app-screen').classList.remove('hidden');
    document.getElementById('btn-logout').classList.remove('hidden');
    ['CS', 'TELLER', 'AO', 'SPV', 'BM'].forEach(r => document.getElementById('modul-' + r).classList.add('hidden'));
    document.getElementById('modul-' + currentUser.role).classList.remove('hidden');
    muatSemuaData();
    db.channel('bsi-live').on('postgres_changes', { event: '*', schema: 'public' }, () => muatSemuaData()).subscribe();
}

function logout() { location.reload(); }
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
            await catatLog(ref, 'AKTIVASI_MBANKING', norek, 0, 'E-Channel Aktif', 'Kartu & M-Banking', currentUser.nip, '-');
            alert('ATM & M-Banking Aktif.');
        } else {
            await db.from('antrean_otorisasi').insert([{ kode_ref: ref, modul_asal: 'CS', jenis_aksi: aksi, no_rekening: norek, nominal: 0, maker_nip: currentUser.nip, target_approver: 'SPV' }]);
            alert(`Permintaan ${aksi} masuk ke antrean SPV.`);
        }
    }
}

async function prosesTeller() {
    const jenis = document.getElementById('tel-jenis').value;
    const norek = document.getElementById('tel-norek').value;
    const tujuan = document.getElementById('tel-tujuan').value;
    const nominal = Number(document.getElementById('tel-nominal').value);
    const ref = 'TRX-' + Date.now().toString().slice(-7);

    if (jenis === 'OPEN_TILL') {
        const { data: v } = await db.from('manajemen_kas').select('*').eq('id', 'VAULT_CABANG').single();
        await db.from('manajemen_kas').update({ saldo_fisik: Number(v.saldo_fisik) - 50000000 }).eq('id', 'VAULT_CABANG');
        await db.from('manajemen_kas').update({ saldo_fisik: 50000000, status_kas: 'BUKA' }).eq('id', 'TILL_1002');
        await catatLog(ref, 'OPEN_TILL', '-', 50000000, '(D) Kas Laci Teller', '(K) Brankas Vault', currentUser.nip, 'AUTO');
        return alert('Kas Teller dibuka dengan modal Rp50.000.000.');
    }
    if (jenis === 'CLOSE_TILL') {
        const { data: t } = await db.from('manajemen_kas').select('*').eq('id', 'TILL_1002').single();
        const { data: v } = await db.from('manajemen_kas').select('*').eq('id', 'VAULT_CABANG').single();
        await db.from('manajemen_kas').update({ saldo_fisik: Number(v.saldo_fisik) + Number(t.saldo_fisik) }).eq('id', 'VAULT_CABANG');
        await db.from('manajemen_kas').update({ saldo_fisik: 0, status_kas: 'TUTUP' }).eq('id', 'TILL_1002');
        await catatLog(ref, 'CLOSE_TILL', '-', t.saldo_fisik, '(D) Brankas Vault', '(K) Kas Laci Teller', currentUser.nip, 'AUTO');
        return alert('Kas Teller ditutup.');
    }
    if (!norek || nominal <= 0) return alert('Rekening & Nominal wajib diisi!');
    const { data: rek } = await db.from('rekening_nasabah').select('*').eq('no_rekening', norek).single();
    if (!rek || rek.status_rekening === 'TERBLOKIR' || rek.status_rekening === 'TUTUP') return alert('Rekening tidak valid / terblokir!');

    if (jenis === 'SETOR_TUNAI') {
        await db.from('rekening_nasabah').update({ saldo: Number(rek.saldo) + nominal, status_rekening: 'AKTIF' }).eq('no_rekening', norek);
        await catatLog(ref, 'SETOR_TUNAI', norek, nominal, '(D) Kas Teller', `(K) ${rek.produk_akad}`, currentUser.nip, '-');
        alert(`Setor Tunai ${rupiah(nominal)} SUKSES.`);
    } else if (jenis === 'TARIK_TUNAI' || jenis === 'TRANSFER_SESAMA') {
        if (Number(rek.saldo) < nominal) return alert('Saldo tidak cukup!');
        if (nominal >= 10000000) {
            const target = nominal > 50000000 ? 'BM' : 'SPV';
            await db.from('antrean_otorisasi').insert([{ kode_ref: ref, modul_asal: 'TELLER', jenis_aksi: jenis, no_rekening: norek, no_rekening_tujuan: tujuan, nominal, maker_nip: currentUser.nip, target_approver: target }]);
            return alert(`Nominal >= 10 Jt! Masuk antrean ACC ${target}.`);
        }
        await eksekusiDebit(ref, jenis, rek, tujuan, nominal, currentUser.nip, '-');
        alert(`Transaksi ${jenis} ${rupiah(nominal)} SUKSES.`);
    } else if (jenis === 'BAYAR_ANGSURAN') {
        await catatLog(ref, 'BAYAR_ANGSURAN', norek, nominal, '(D) Kas Teller', '(K) Piutang Syariah', currentUser.nip, '-');
        alert('Pembayaran Angsuran/ZISWAF tercatat.');
    }
}

async function eksekusiDebit(ref, jenis, rek, tujuan, nominal, maker, checker) {
    await db.from('rekening_nasabah').update({ saldo: Number(rek.saldo) - nominal }).eq('no_rekening', rek.no_rekening);
    if (jenis === 'TRANSFER_SESAMA' && tujuan) {
        const { data: rt } = await db.from('rekening_nasabah').select('*').eq('no_rekening', tujuan).single();
        if (rt) await db.from('rekening_nasabah').update({ saldo: Number(rt.saldo) + nominal }).eq('no_rekening', tujuan);
    }
    await catatLog(ref, jenis, rek.no_rekening, nominal, `(D) ${rek.produk_akad}`, '(K) Kas / Rek Tujuan', maker, checker);
}

async function prosesAO() {
    const norek = document.getElementById('ao-norek').value;
    const plafon = Number(document.getElementById('ao-plafon').value);
    const margin = Number(document.getElementById('ao-margin').value);
    const tenor = Number(document.getElementById('ao-tenor').value);
    const agunan = document.getElementById('ao-agunan').value;
    if (!norek || plafon <= 0 || !agunan) return alert('Data pembiayaan wajib lengkap!');
    const angsuran = Math.round((plafon + margin) / tenor);
    const kode = 'FIN-' + Date.now().toString().slice(-7);
    await db.from('pembiayaan_syariah').insert([{
        kode_akad: kode, no_rekening_nasabah: norek, jenis_akad: document.getElementById('ao-akad').value,
        plafon_pokok: plafon, margin_ujrah_nisbah: margin, tenor_bulan: tenor,
        angsuran_per_bulan: angsuran, detail_agunan: agunan, slik_ojk: document.getElementById('ao-slik').value,
        ao_nip: currentUser.nip, status_pembiayaan: 'REVIEW_SPV'
    }]);
    alert(`Proposal ${kode} terkirim ke SPV untuk verifikasi!`);
}

async function keputusanOtorisasi(id, setuju) {
    const { data: item } = await db.from('antrean_otorisasi').select('*').eq('id', id).single();
    if (!setuju) {
        await db.from('antrean_otorisasi').update({ status: 'DITOLAK', approver_nip: currentUser.nip }).eq('id', id);
        return alert('Transaksi DITOLAK.');
    }
    const { data: rek } = await db.from('rekening_nasabah').select('*').eq('no_rekening', item.no_rekening).single();
    if (item.jenis_aksi === 'BUKA_BLOKIR') await db.from('rekening_nasabah').update({ status_rekening: 'AKTIF' }).eq('no_rekening', item.no_rekening);
    else if (item.jenis_aksi === 'TUTUP_REK') await db.from('rekening_nasabah').update({ status_rekening: 'TUTUP', saldo: 0 }).eq('no_rekening', item.no_rekening);
    else await eksekusiDebit(item.kode_ref, item.jenis_aksi, rek, item.no_rekening_tujuan, Number(item.nominal), item.maker_nip, currentUser.nip);
    await db.from('antrean_otorisasi').update({ status: 'DISETUJUI', approver_nip: currentUser.nip }).eq('id', id);
    alert('Otorisasi BERHASIL!');
}

async function reviewPembiayaanSPV(id, lolos) {
    await db.from('pembiayaan_syariah').update({ status_pembiayaan: lolos ? 'MENUNGGU_ACC_BM' : 'DITOLAK', spv_nip: currentUser.nip }).eq('id', id);
