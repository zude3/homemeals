'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import PageHeader from '../../components/PageHeader';
import PeriodButtons from '../../components/PeriodButtons';
import DataTable from '../../components/DataTable';
import EmptyState from '../../components/EmptyState';
import { request } from '../../lib/api';
import { COPY } from '../../lib/copy';
import { quantity } from '../../lib/format';
import { bulanValid, hitungBulanCustom, hitungPembanding, hitungSemua } from '../../lib/periode';

const PAGE_SIZE = 5;
const PERIOD_KEYS = { month: 'bulan-ini', quarter: '3-bulan', year: 'tahun-ini' };

function DaftarPemasokContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedPeriod = searchParams.get('periode');
  const customMonth = searchParams.get('bulan') || '';
  const periodKey = requestedPeriod === 'custom' && bulanValid(customMonth)
    ? 'custom'
    : ['month', 'quarter', 'year', 'all'].includes(requestedPeriod) ? requestedPeriod : 'month';
  const supplierValue = searchParams.get('pemasok') || searchParams.get('supplier') || '';
  const productValue = searchParams.get('produk') || '';
  const [meta, setMeta] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    request('/dashboard/meta').then(
      (value) => { if (active) setMeta(value); },
      (failure) => { if (active) setError(failure.message); },
    );
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!meta) return;
    let active = true;
    setLoading(true);
    setError('');
    const lastDate = meta.retur?.akhir || meta.penjualan?.akhir;
    const period = periodKey === 'all'
      ? meta.retur?.awal && meta.retur?.akhir
        ? hitungSemua(meta.retur.awal, meta.retur.akhir)
        : null
      : periodKey === 'custom'
        ? hitungBulanCustom(customMonth)
      : lastDate
        ? hitungPembanding(lastDate, PERIOD_KEYS[periodKey])
        : null;
    const params = new URLSearchParams();
    if (period) {
      params.set('awal', period.awal);
      params.set('akhir', period.akhir);
    }
    if (supplierValue) params.set('supplier', supplierValue);
    if (productValue) params.set('produk', productValue);
    request(`/dashboard/supplier${params.size ? `?${params}` : ''}`).then(
      (value) => { if (active) { setData(value); setLoading(false); } },
      (failure) => { if (active) { setError(failure.message); setLoading(false); } },
    );
    return () => { active = false; };
  }, [meta, periodKey, customMonth, supplierValue, productValue]);

  const updateUrl = (changes) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => {
      if (value == null || value === '') params.delete(key);
      else params.set(key, String(value));
    });
    router.replace(`/pemasok/daftar${params.size ? `?${params}` : ''}`);
  };

  const rows = useMemo(() => {
    const products = new Map();
    (data?.produk || []).forEach((row) => {
      const key = row.tak_dikenal ? 'Tidak diketahui' : (row.nama || 'Tidak diketahui');
      products.set(key, { nama: key, produk: Number(row.nilai || 0), unit: 0, tak_dikenal: row.tak_dikenal });
    });
    (data?.retur || []).forEach((row) => {
      const key = row.tak_dikenal ? 'Tidak diketahui' : (row.nama || 'Tidak diketahui');
      const existing = products.get(key) || { nama: key, produk: 0, unit: 0, tak_dikenal: row.tak_dikenal };
      existing.unit = Number(row.unit || 0);
      products.set(key, existing);
    });
    if (data?.tak_dikenal?.produk && !products.has('Tidak diketahui')) {
      products.set('Tidak diketahui', { nama: 'Tidak diketahui', produk: Number(data.tak_dikenal.produk), unit: Number(data.tak_dikenal.retur || 0), tak_dikenal: true });
    }
    return [...products.values()];
  }, [data]);

  const filtered = rows.filter((row) => row.nama.toLowerCase().includes(search.trim().toLowerCase()));
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const tableRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const columns = [
    { key: 'nama', label: 'Pemasok', format: (value) => <strong>{value}</strong> },
    { key: 'produk', label: 'Jumlah Produk', format: (value) => `${quantity(value)} produk` },
    { key: 'unit', label: 'Barang Dikembalikan', format: (value) => `${quantity(value)} unit` },
  ];
  const pageHeader = <PageHeader title="Daftar Lengkap Pemasok" description="Lihat jumlah produk dan barang dikembalikan.">
    <PeriodButtons value={periodKey} includeAll onChange={(key) => updateUrl({ periode: key, bulan: null })} />
  </PageHeader>;

  if (error) return <main className="workspace">
    {pageHeader}
    <div className="error" role="alert">{COPY.loadErrorTitle}: {error}</div>
  </main>;
  if (loading) return <main className="workspace">
    {pageHeader}
    <p className="muted" role="status">{COPY.loading}</p>
  </main>;
  if (!rows.length) return <main className="workspace">
    {pageHeader}
    <EmptyState title="Belum ada data untuk periode ini" />
  </main>;

  return <main className="workspace">
    {pageHeader}
    <label className="stock-search">
      <span>Cari nama pemasok</span>
      <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Cari nama pemasok..." />
    </label>
    <DataTable columns={columns} data={tableRows} label="Daftar pemasok" />
    {filtered.length > PAGE_SIZE && <div className="pagination" aria-label="Navigasi halaman tabel">
      <button type="button" className="secondary" disabled={currentPage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Sebelumnya</button>
      <span>Halaman {currentPage} dari {pageCount}</span>
      <button type="button" className="secondary" disabled={currentPage === pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}>Berikutnya</button>
    </div>}
  </main>;
}

export default function DaftarPemasokPage() {
  return <Suspense fallback={<main className="workspace"><p className="muted" role="status">{COPY.loading}</p></main>}>
    <DaftarPemasokContent />
  </Suspense>;
}
