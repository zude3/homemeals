export function hitungPembanding(tanggalTerakhir, kunci) {
  // Contoh:
  // hitungPembanding('2024-10-31', 'bulan-ini') ->
  //   { awal:'2024-10-01', akhir:'2024-10-31',
  //     awalPembanding:'2024-09-01', akhirPembanding:'2024-09-30' }
  // hitungPembanding('2024-10-31', '3-bulan') ->
  //   { awal:'2024-08-01', akhir:'2024-10-31',
  //     awalPembanding:'2024-05-01', akhirPembanding:'2024-07-31' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalTerakhir)) {
    throw new TypeError('tanggalTerakhir harus berformat YYYY-MM-DD');
  }
  if (!['bulan-ini', '3-bulan', 'tahun-ini'].includes(kunci)) {
    throw new TypeError('Kunci periode tidak dikenali');
  }

  const akhir = new Date(`${tanggalTerakhir}T00:00:00Z`);
  if (Number.isNaN(akhir.getTime()) || akhir.toISOString().slice(0, 10) !== tanggalTerakhir) {
    throw new RangeError('tanggalTerakhir bukan tanggal kalender yang valid');
  }
  let awal;

  if (kunci === '3-bulan') {
    awal = new Date(Date.UTC(akhir.getUTCFullYear(), akhir.getUTCMonth() - 2, 1));
  } else if (kunci === 'tahun-ini') {
    awal = new Date(Date.UTC(akhir.getUTCFullYear(), 0, 1));
  } else {
    awal = new Date(Date.UTC(akhir.getUTCFullYear(), akhir.getUTCMonth(), 1));
  }

  const MILLI_DETIK_PER_HARI = 24 * 60 * 60 * 1000;
  const panjang = Math.round((akhir.getTime() - awal.getTime()) / MILLI_DETIK_PER_HARI) + 1;
  const awalPembanding = new Date(awal);
  awalPembanding.setUTCDate(awalPembanding.getUTCDate() - panjang);

  let akhirPembanding = new Date(awal);
  akhirPembanding.setUTCDate(akhirPembanding.getUTCDate() - 1);

  const toIso = (value) => value.toISOString().slice(0, 10);
  return {
    awal: toIso(awal),
    akhir: toIso(akhir),
    awalPembanding: toIso(awalPembanding),
    akhirPembanding: toIso(akhirPembanding),
  };
}

export function hitungSemua(tanggalAwal, tanggalTerakhir) {
  const toDate = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new TypeError('Tanggal harus berformat YYYY-MM-DD');
    }
    const parsed = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
      throw new RangeError('Tanggal bukan tanggal kalender yang valid');
    }
    return parsed;
  };
  const awal = toDate(tanggalAwal);
  const akhir = toDate(tanggalTerakhir);
  if (awal > akhir) throw new RangeError('Tanggal awal harus sebelum tanggal akhir');

  const MILLI_DETIK_PER_HARI = 24 * 60 * 60 * 1000;
  const panjang = Math.round((akhir.getTime() - awal.getTime()) / MILLI_DETIK_PER_HARI) + 1;
  const akhirPembanding = new Date(awal.getTime() - MILLI_DETIK_PER_HARI);
  const awalPembanding = new Date(akhirPembanding.getTime() - (panjang - 1) * MILLI_DETIK_PER_HARI);
  const toIso = (value) => value.toISOString().slice(0, 10);

  return {
    awal: toIso(awal),
    akhir: toIso(akhir),
    awalPembanding: toIso(awalPembanding),
    akhirPembanding: toIso(akhirPembanding),
  };
}

export function bulanValid(value) {
  return typeof value === 'string'
    && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
    && Number(value.slice(0, 4)) >= 1000;
}

export function hitungBulanCustom(value) {
  if (!bulanValid(value)) {
    throw new TypeError('Bulan harus berformat YYYY-MM');
  }

  const [year, month] = value.split('-').map(Number);
  const awal = new Date(Date.UTC(year, month - 1, 1));
  const akhir = new Date(Date.UTC(year, month, 0));
  const panjang = akhir.getUTCDate();
  const akhirPembanding = new Date(awal);
  akhirPembanding.setUTCDate(akhirPembanding.getUTCDate() - 1);
  const awalPembanding = new Date(akhirPembanding);
  awalPembanding.setUTCDate(awalPembanding.getUTCDate() - panjang + 1);
  const toIso = (date) => date.toISOString().slice(0, 10);

  return {
    awal: toIso(awal),
    akhir: toIso(akhir),
    awalPembanding: toIso(awalPembanding),
    akhirPembanding: toIso(akhirPembanding),
  };
}
