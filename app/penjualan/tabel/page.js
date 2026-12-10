'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import PageHeader from '../../components/PageHeader';
import PeriodButtons from '../../components/PeriodButtons';
import FilterPanel from '../../components/FilterPanel';
import DataTable from '../../components/DataTable';
import EmptyState from '../../components/EmptyState';
import { request } from '../../lib/api';
import { COPY } from '../../lib/copy';
import { currencyWhole, date, quantity } from '../../lib/format';
import { bulanValid, hitungBulanCustom, hitungPembanding, hitungSemua } from '../../lib/periode';
import { DEFAULT_TRANSACTION_STATUS, getTransactionStatus } from '../../lib/transaction-status';

const PAGE_SIZE = 20;
const PERIOD_KEYS = { month: 'bulan-ini', quarter: '3-bulan', year: 'tahun-ini' };

function salesPeriod(periodKey, customMonth, meta) {
  if (!meta?.penjualan?.akhir) return null;
  if (periodKey === 'all') return hitungSemua(meta.penjualan.awal, meta.penjualan.akhir);
  if (periodKey === 'custom') return hitungBulanCustom(customMonth);
  if (periodKey === 'month') return hitungBulanCustom(meta.penjualan.akhir.slice(0, 7));
  return hitungPembanding(meta.penjualan.akhir, PERIOD_KEYS[periodKey]);
}

function SalesTableContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedPeriod = searchParams.get('periode');
  const customMonth = searchParams.get('bulan') || '';
  const periodKey = requestedPeriod === 'custom' && bulanValid(customMonth)
    ? 'custom'
    : ['month', 'quarter', 'year', 'all'].includes(requestedPeriod) ? requestedPeriod : 'month';
  const statusValue = getTransactionStatus(searchParams);
  const productValue = searchParams.get('produk') || '';
  const supplierValue = searchParams.get('pemasok') || '';
  const searchValue = searchParams.get('cari') || '';
  const pageNumber = Math.max(1, Number(searchParams.get('halaman')) || 1);

  const [meta, setMeta] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchDraft, setSearchDraft] = useState(searchValue);
  const [revision, setRevision] = useState(0);
  const period = salesPeriod(periodKey, customMonth, meta);

  useEffect(() => {
    let active = true;
    request('/dashboard/meta').then(
      (value) => { if (active) setMeta(value); },
      (failure) => { if (active) setError(failure.message); },
    );
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    if (!period) {
      setLoading(meta === null);
      return;
    }
    let active = true;
    const params = new URLSearchParams({
      awal: period.awal,
      akhir: period.akhir,
      halaman: String(pageNumber),
      ukuran: String(PAGE_SIZE),
    });
    if (statusValue !== 'ALL') params.set('status', statusValue);
    if (supplierValue) params.set('supplier', supplierValue);
    if (productValue) params.set('produk', productValue);
    if (searchValue) params.set('cari', searchValue);
    setLoading(true);
    setError('');
    request(`/dashboard/penjualan/tabel?${params}`).then(
      (value) => {
        if (!active) return;
        if (!value || !Array.isArray(value.baris) || !Number.isFinite(value.total)) {
          setError(COPY.salesTableResponseError);
          setLoading(false);
          return;
        }
        setData(value);
        setLoading(false);
      },
      (failure) => {
        if (!active) return;
        setError(failure.message === 'Not Found' ? COPY.salesTableEndpointMissing : failure.message);
        setLoading(false);
      },
    );
    return () => { active = false; };
  }, [period?.awal, period?.akhir, statusValue, supplierValue, productValue, searchValue, pageNumber, revision]);

  useEffect(() => setSearchDraft(searchValue), [searchValue]);

  const updateUrl = (changes) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => {
      if (value == null || value === '') params.delete(key);
      else params.set(key, String(value));
    });
    router.replace(`/penjualan/tabel${params.size ? `?${params}` : ''}`);
  };

  const pageCount = Math.max(1, Math.ceil(Number(data?.total || 0) / PAGE_SIZE));
  const currentPage = Math.min(pageNumber, pageCount);
  const pageHeader = <PageHeader title="Tabel Penjualan" description="Cari dan lihat rincian penjualan pada periode pilihan Anda.">
    <PeriodButtons value={periodKey} includeAll onChange={(key) => updateUrl({ periode: key, bulan: null, halaman: null })} />
    <FilterPanel
      open={filterOpen}
      onOpenChange={setFilterOpen}
      statusValue={statusValue}
      periodMonth={periodKey === 'custom' ? customMonth : ''}
      showPeriodPicker
      productOptions={meta?.produk || []}
      supplierOptions={meta?.pemasok || []}
      productValue={productValue}
      supplierValue={supplierValue}
      supplierNote="Filter pemasok memakai hubungan pemasok pada data persediaan."
      onApply={(form) => {
        const selectedMonth = form.get('bulan');
        updateUrl({
          ...(selectedMonth ? { periode: 'custom', bulan: selectedMonth } : periodKey === 'custom' ? { periode: 'month', bulan: null } : {}),
          status: form.get('status') || DEFAULT_TRANSACTION_STATUS,
          open: null,
          produk: form.get('produk') || '',
          pemasok: form.get('pemasok') || '',
          halaman: null,
        });
        setFilterOpen(false);
      }}
      onReset={() => updateUrl({ periode: 'month', bulan: null, status: DEFAULT_TRANSACTION_STATUS, open: null, produk: '', pemasok: '', cari: '', halaman: null })}
    />
    <Link className="secondary" href={`/penjualan${searchParams.size ? `?${searchParams}` : ''}`}>Kembali</Link>
  </PageHeader>;

  if (error) return <main className="workspace">
    {pageHeader}
    <div className="error" role="alert">{COPY.loadErrorTitle}: {error}</div>
    <button type="button" className="primary" onClick={() => { setError(''); setRevision((value) => value + 1); }}>{COPY.retryAction}</button>
  </main>;
  if (loading) return <main className="workspace">{pageHeader}<p className="muted" role="status">{COPY.loading}</p></main>;
  if (!meta?.penjualan?.akhir) return <main className="workspace">
    {pageHeader}
    <EmptyState title={COPY.emptyPeriodTitle} />
    <Link className="primary" href={`/penjualan/tabel?periode=month`}>{COPY.emptyAction}</Link>
  </main>;

  const rows = Array.isArray(data?.baris) ? data.baris : [];
  return <main className="workspace">
    {pageHeader}
    {period && <p className="muted sales-table-period">
      Rentang tanggal: {date.format(new Date(`${period.awal}T00:00:00Z`))} – {date.format(new Date(`${period.akhir}T00:00:00Z`))}
    </p>}
    <form className="sales-table-search" onSubmit={(event) => {
      event.preventDefault();
      updateUrl({ cari: searchDraft.trim(), halaman: null });
    }}>
      <label className="stock-search">
        <span>Cari nomor transaksi, produk, atau barcode</span>
        <input
          type="search"
          value={searchDraft}
          maxLength={100}
          onChange={(event) => setSearchDraft(event.target.value)}
          placeholder="Ketik kata pencarian..."
        />
      </label>
      <button type="submit" className="secondary">Cari</button>
    </form>
    {rows.length ? <>
      <DataTable
        label="Tabel rincian penjualan"
        columns={[
          { key: 'tanggal', label: 'Tanggal', format: (value) => date.format(new Date(`${String(value).slice(0, 10)}T00:00:00Z`)) },
          { key: 'nomor_transaksi', label: 'No. Transaksi' },
          { key: 'produk', label: 'Produk', format: (value, row) => <>{value}<br /><span className="muted">{row.barcode || 'Tanpa barcode'}</span></> },
          { key: 'kuantitas', label: 'Jumlah', format: (value) => `${quantity(value)} unit` },
          { key: 'harga_jual', label: 'Harga', format: (value) => currencyWhole(value) },
          { key: 'subtotal', label: 'Subtotal', format: (value) => currencyWhole(value) },
          { key: 'status', label: 'Status', format: (value) => value === 'OPEN' ? 'Open' : 'Close' },
        ]}
        data={rows}
        getRowKey={(row) => row.id}
      />
      <nav className="pagination" aria-label="Navigasi halaman tabel penjualan">
        <button type="button" className="secondary" disabled={currentPage === 1} onClick={() => updateUrl({ halaman: currentPage - 1 })}>‹ Sebelumnya</button>
        <span>Halaman {currentPage} dari {pageCount} · {quantity(data.total)} baris</span>
        <button type="button" className="secondary" disabled={currentPage >= pageCount} onClick={() => updateUrl({ halaman: currentPage + 1 })}>Berikutnya ›</button>
      </nav>
    </> : <>
      <EmptyState title={searchValue ? 'Tidak ada penjualan yang cocok dengan pencarian ini' : COPY.emptyPeriodTitle} />
      {searchValue
        ? <button type="button" className="secondary" onClick={() => { setSearchDraft(''); updateUrl({ cari: '', halaman: null }); }}>Hapus pencarian</button>
        : <button type="button" className="secondary" onClick={() => updateUrl({ periode: 'month', bulan: null, halaman: null })}>{COPY.emptyAction}</button>}
    </>}
  </main>;
}

export default function SalesTablePage() {
  return <Suspense fallback={<main className="workspace"><p className="muted" role="status">{COPY.loading}</p></main>}>
    <SalesTableContent />
  </Suspense>;
}
