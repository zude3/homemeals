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
import { currencyWhole, quantity } from '../../lib/format';
import { bulanValid, hitungBulanCustom, hitungPembanding, hitungSemua } from '../../lib/periode';

const PERIOD_KEYS = { month: 'bulan-ini', quarter: '3-bulan', year: 'tahun-ini' };
const PAGE_SIZE = 5;

function DaftarContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedPeriod = searchParams.get('periode');
  const customMonth = searchParams.get('bulan') || '';
  const periodKey = requestedPeriod === 'custom' && bulanValid(customMonth)
    ? 'custom'
    : ['month', 'quarter', 'year', 'all'].includes(requestedPeriod) ? requestedPeriod : 'month';
  const supplier = searchParams.get('pemasok') || searchParams.get('supplier') || '';
  const product = searchParams.get('produk') || '';
  const [meta, setMeta] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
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
    if (!meta.retur?.awal || !meta.retur?.akhir) {
      setError('');
      setData({ per_produk: [] });
      setLoading(false);
      return;
    }
    let active = true;
    const period = periodKey === 'all'
      ? hitungSemua(meta.retur.awal, meta.retur.akhir)
      : periodKey === 'custom'
        ? hitungBulanCustom(customMonth)
        : hitungPembanding(meta.retur.akhir, PERIOD_KEYS[periodKey]);
    const params = new URLSearchParams({ awal: period.awal, akhir: period.akhir });
    if (supplier) params.set('supplier', supplier);
    if (product) params.set('produk', product);
    setLoading(true);
    setError('');
    request(`/dashboard/retur?${params}`).then(
      (value) => { if (active) { setData(value); setLoading(false); } },
      (failure) => { if (active) { setError(failure.message); setLoading(false); } },
    );
    return () => { active = false; };
  }, [meta, periodKey, customMonth, supplier, product]);

  const updateUrl = (changes) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => {
      if (value == null || value === '') params.delete(key);
      else params.set(key, String(value));
    });
    router.replace(`/retur/daftar${params.size ? `?${params}` : ''}`);
  };

  const rows = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase('id-ID');
    return (data?.per_produk || []).filter((row) => !needle ||
      `${row.nama} ${row.barcode || ''} ${row.supplier || ''}`.toLocaleLowerCase('id-ID').includes(needle));
  }, [data, search]);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const visible = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => setPage(1), [search, periodKey, customMonth, supplier, product]);

  return <main className="workspace">
    <PageHeader title="Daftar Lengkap Barang Dikembalikan" description="Pantau barang yang dikembalikan dan pemasoknya.">
      <PeriodButtons value={periodKey} includeAll onChange={(key) => updateUrl({ periode: key, bulan: null })} />
      <Link className="secondary" href={`/retur${searchParams.size ? `?${searchParams}` : ''}`}>Kembali</Link>
    </PageHeader>
    {error ? <div className="error" role="alert">{COPY.loadErrorTitle}: {error}</div>
      : loading ? <p className="muted" role="status">{COPY.loading}</p>
        : <>
          <label className="stock-search">
            <span className="muted">Cari nama produk</span>
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama produk..." />
          </label>
          {visible.length ? <>
            <DataTable
              label="Daftar barang dikembalikan"
              columns={[
                { key: 'nama', label: 'Produk' },
                { key: 'supplier', label: 'Pemasok' },
                { key: 'unit', label: 'Jumlah', format: (value) => `${quantity(value)} unit` },
                { key: 'nilai', label: 'Nilai', format: (value) => currencyWhole(value) },
              ]}
              data={visible}
              getRowKey={(row) => JSON.stringify([row.barcode, row.nama, row.supplier])}
            />
            <nav className="pagination" aria-label="Paginasi daftar barang dikembalikan">
              <button type="button" className="secondary" disabled={page === 1} onClick={() => setPage((value) => value - 1)}>‹ Sebelumnya</button>
              <span>Halaman {page} dari {pageCount}</span>
              <button type="button" className="secondary" disabled={page === pageCount} onClick={() => setPage((value) => value + 1)}>Berikutnya ›</button>
            </nav>
          </> : <EmptyState title="Belum ada barang dikembalikan pada periode ini" />}
        </>}
  </main>;
}

export default function DaftarReturPage() {
  return <Suspense fallback={<main className="workspace"><p className="muted" role="status">{COPY.loading}</p></main>}><DaftarContent /></Suspense>;
}
