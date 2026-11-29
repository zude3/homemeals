'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Pie, PieChart, ResponsiveContainer, Cell } from 'recharts';
import PageHeader from '../components/PageHeader';
import ChartCard from '../components/ChartCard';
import DataTable from '../components/DataTable';
import EmptyState from '../components/EmptyState';
import InfoBox from '../components/InfoBox';
import StatusBadge from '../components/StatusBadge';
import FilterPanel from '../components/FilterPanel';
import { request } from '../lib/api';
import { CONFIG } from '../lib/config';
import { COPY } from '../lib/copy';
import { date, number, percent, quantity } from '../lib/format';

const COLORS = ['#C62828', '#5E5852', '#B7791F', '#2E7D32', '#D9D4CF'];
const PAGE_SIZE = 5;

function classifyStock(row) {
  if (row.stok == null) return 'Belum tercatat';
  const stock = Number(row.stok);
  if (stock < 0) return 'Stok minus';
  if (stock === 0) return 'Habis';
  if (stock <= CONFIG.AMBANG_MENIPIS) return 'Menipis';
  return 'Aman';
}

function statusMeta(status) {
  if (status === 'Stok minus') return { key: 'danger', icon: '✖' };
  if (status === 'Habis') return { key: 'info', icon: '○' };
  if (status === 'Menipis') return { key: 'warning', icon: '⚠' };
  if (status === 'Aman') return { key: 'success', icon: '✔' };
  return { key: 'info', icon: '—' };
}

function PersediaanContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const productValue = searchParams.get('produk') || '';
  const supplierValue = searchParams.get('pemasok') || '';
  const [meta, setMeta] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [tab, setTab] = useState('Menipis');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [filterOpen, setFilterOpen] = useState(false);

  useEffect(() => {
    let active = true;
    request('/dashboard/meta').then(
      (value) => { if (active) setMeta(value); },
      (failure) => { if (active) setError(failure.message); },
    );
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (supplierValue) params.set('supplier', supplierValue);
    if (productValue) params.set('produk', productValue);
    request(`/dashboard/persediaan${params.size ? `?${params}` : ''}`).then(
      (value) => { if (active) { setData(value); setLoading(false); } },
      (failure) => { if (active) { setError(failure.message); setLoading(false); } },
    );
    return () => { active = false; };
  }, [revision, supplierValue, productValue]);

  const updateUrl = (changes) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => {
      if (!value) params.delete(key);
      else params.set(key, String(value));
    });
    router.replace(`/persediaan${params.size ? `?${params}` : ''}`);
  };

  const stockRows = useMemo(() => (data?.stok || []).map((row) => ({
    ...row,
    status: classifyStock(row),
  })), [data]);

  const summary = useMemo(() => {
    const statuses = ['Stok minus', 'Habis', 'Menipis', 'Aman', 'Belum tercatat'];
    const total = stockRows.length;
    return statuses.map((name) => {
      const count = stockRows.filter((row) => row.status === name).length;
      return { name, count, bagian: total ? count / total : 0 };
    }).filter((row) => row.name !== 'Belum tercatat' || row.count > 0);
  }, [stockRows]);

  const slowMoving = useMemo(() => {
    const positives = (data?.slow_moving || [])
      .map((row) => ({ ...row, stok: Number(row.stok || 0), terjual: Number(row.terjual || 0) }))
      .filter((row) => row.stok > 0);
    const threshold = CONFIG.AMBANG_STOK_BANYAK ?? (() => {
      const values = positives.map((row) => row.stok).sort((a, b) => a - b);
      if (!values.length) return 0;
      const middle = Math.floor(values.length / 2);
      return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
    })();
    return positives
      .filter((row) => row.stok > threshold)
      .sort((a, b) => a.terjual - b.terjual || b.stok - a.stok || a.nama.localeCompare(b.nama))
      .slice(0, CONFIG.TOP_N);
  }, [data]);

  const filteredRows = useMemo(() => stockRows.filter((row) => {
    const matchesTab = tab === 'Semua' || row.status === tab;
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || row.nama?.toLowerCase().includes(term) || String(row.barcode || '').toLowerCase().includes(term);
    return matchesTab && matchesSearch;
  }), [stockRows, tab, search]);

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const tableRows = filteredRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const snapshotLabel = data?.snapshot ? date.format(new Date(`${data.snapshot}T00:00:00Z`)) : null;
  const minusCount = summary.find((row) => row.name === 'Stok minus')?.count || 0;

  if (error) return <main className="workspace">
    <PageHeader title="Persediaan" description="Pantau stok dan produk yang jarang laku." />
    <div className="error" role="alert">{COPY.loadErrorTitle}: {error}</div>
    <button type="button" className="primary" onClick={() => setRevision((value) => value + 1)}>{COPY.retryAction}</button>
  </main>;
  if (loading) return <main className="workspace">
    <PageHeader title="Persediaan" description="Pantau stok dan produk yang jarang laku." />
    <p className="muted" role="status">{COPY.loading}</p>
  </main>;
  if (!data?.stok?.length) return <main className="workspace">
    <PageHeader title="Persediaan" description="Pantau stok dan produk yang jarang laku." />
    <EmptyState title="Belum ada data persediaan" />
  </main>;

  const columns = [
    { key: 'nama', label: 'Produk', format: (value, row) => <><strong>{value}</strong><br /><span className="muted">{row.barcode || 'Tanpa barcode'}</span></> },
    { key: 'stok', label: 'Stok', format: (value) => value == null ? 'Belum tercatat' : quantity(value) },
    { key: 'status', label: 'Status', format: (value) => {
      const meta = statusMeta(value);
      return <StatusBadge status={meta.key}>{meta.icon} {value}</StatusBadge>;
    } },
  ];

  return <main className="workspace">
    <PageHeader title="Persediaan" description="Pantau stok dan produk yang jarang laku." />
    <FilterPanel
      open={filterOpen}
      onOpenChange={setFilterOpen}
      productOptions={meta?.produk || []}
      supplierOptions={meta?.pemasok || []}
      productValue={productValue}
      supplierValue={supplierValue}
      supplierNote="Filter pemasok memakai hubungan pemasok pada data persediaan."
      onApply={(form) => { updateUrl({ produk: form.get('produk') || '', pemasok: form.get('pemasok') || '' }); setFilterOpen(false); }}
      onReset={() => updateUrl({ produk: '', pemasok: '' })}
    />
    {snapshotLabel && <div className="snapshot-chip" aria-label={`Kondisi stok per ${snapshotLabel}`}>
      Kondisi stok per {snapshotLabel}
    </div>}

    <div className="inventory-grid">
      <ChartCard title="Ringkasan Status Stok" description="Jumlah produk berdasarkan kondisi stok terkini.">
        <div className="inventory-donut-layout">
          <div className="inventory-donut" role="img" aria-label="Donut ringkasan status stok">
            <ResponsiveContainer width="100%" height={260} minWidth={0}>
              <PieChart>
                <Pie data={summary} dataKey="count" nameKey="name" innerRadius={75} outerRadius={112} paddingAngle={2} isAnimationActive={false}>
                  {summary.map((row, index) => <Cell key={row.name} fill={COLORS[index % COLORS.length]} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <strong className="donut-total">{quantity(stockRows.length)}<span>produk</span></strong>
          </div>
          <div className="inventory-summary-list">
            {summary.map((row) => {
              const meta = statusMeta(row.name);
              return <div className="inventory-summary-row" key={row.name}>
                <span>{meta.icon} {row.name}</span>
                <strong>{quantity(row.count)} <small>{percent.format(row.bagian)}</small></strong>
              </div>;
            })}
          </div>
        </div>
      </ChartCard>

      <ChartCard title="Stok banyak, penjualan rendah" description="Produk dengan stok tinggi tetapi penjualan rendah." action={
        <Link className="text-button" href={`/persediaan/grafik${searchParams.size ? `?${searchParams}` : ''}`}>Lihat grafik</Link>
      }>
        {slowMoving.length ? <div className="ranked-list">
          {slowMoving.map((row, index) => <div className="ranked-row slow-moving-row" key={row.barcode || row.nama || index}>
            <span><strong>{index + 1}.</strong> {row.nama}</span>
            <strong>Stok {number.format(row.stok)} · Terjual {number.format(row.terjual)}</strong>
            <span className="ranked-track" aria-hidden="true"><i style={{ width: `${slowMoving.length ? Math.max(8, row.stok / Math.max(...slowMoving.map((item) => item.stok)) * 100) : 0}%` }} /></span>
          </div>)}
        </div> : <EmptyState title="Tidak ada produk stok banyak dan jarang laku" />}
      </ChartCard>
    </div>

    {minusCount > 0 && <InfoBox tone="warning" title="Catatan Stok Minus">
      Stok minus bisa terjadi karena pencatatan barang masuk atau keluar belum sesuai. Mohon dicek, belum tentu barangnya habis.
    </InfoBox>}

    <ChartCard title="Daftar Stok Produk" description="Cari dan lihat stok produk menurut status.">
      <div className="tab-pills stock-tabs" role="tablist" aria-label="Status stok">
        {['Semua', 'Habis', 'Menipis', 'Stok minus', 'Aman'].map((name) => <button
          type="button"
          role="tab"
          aria-selected={tab === name}
          className={tab === name ? 'active' : ''}
          key={name}
          onClick={() => { setTab(name); setPage(1); }}
        >{name}</button>)}
      </div>
      <label className="stock-search">
        <span>Cari nama atau barcode</span>
        <input
          type="search"
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(1); }}
          placeholder="Ketik nama produk atau barcode"
        />
      </label>
      <DataTable columns={columns} data={tableRows} label={`Daftar stok status ${tab}`} />
      {filteredRows.length > PAGE_SIZE && <div className="pagination" aria-label="Navigasi halaman tabel">
        <button type="button" className="secondary" disabled={currentPage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Sebelumnya</button>
        <span>Halaman {currentPage} dari {pageCount}</span>
        <button type="button" className="secondary" disabled={currentPage === pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}>Berikutnya</button>
      </div>}
    </ChartCard>
  </main>;
}

export default function PersediaanPage() {
  return <Suspense fallback={<main className="workspace"><p className="muted" role="status">{COPY.loading}</p></main>}>
    <PersediaanContent />
  </Suspense>;
}
