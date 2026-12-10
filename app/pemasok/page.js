'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import PageHeader from '../components/PageHeader';
import ChartCard from '../components/ChartCard';
import FilterPanel from '../components/FilterPanel';
import EmptyState from '../components/EmptyState';
import InfoBox from '../components/InfoBox';
import PeriodButtons from '../components/PeriodButtons';
import { request } from '../lib/api';
import { CONFIG } from '../lib/config';
import { COPY } from '../lib/copy';
import { currency, date, monthYear, number, quantity } from '../lib/format';
import { bulanValid, hitungBulanCustom, hitungPembanding, hitungSemua } from '../lib/periode';

const PERIOD_KEYS = { month: 'bulan-ini', quarter: '3-bulan', year: 'tahun-ini' };
const PAGE_SIZE = 5;

function PemasokContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedPeriod = searchParams.get('periode');
  const customMonth = searchParams.get('bulan') || '';
  const periodKey = requestedPeriod === 'custom' && bulanValid(customMonth)
    ? 'custom'
    : ['month', 'quarter', 'year', 'all'].includes(requestedPeriod) ? requestedPeriod : 'month';
  const supplierValue = searchParams.get('pemasok') || '';
  const productValue = searchParams.get('produk') || '';
  const [meta, setMeta] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    request('/dashboard/meta').then(
      (value) => { if (active) setMeta(value); },
      (failure) => { if (active) setError(failure.message); },
    );
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    if (!meta?.retur?.akhir && !meta?.penjualan?.akhir) {
      setLoading(meta === null);
      return;
    }
    let active = true;
    const lastDate = meta.retur?.akhir || meta.penjualan?.akhir;
    const period = periodKey === 'all'
      ? meta.retur?.awal && meta.retur?.akhir
        ? hitungSemua(meta.retur.awal, meta.retur.akhir)
        : null
      : periodKey === 'custom'
        ? hitungBulanCustom(customMonth)
        : hitungPembanding(lastDate, PERIOD_KEYS[periodKey]);
    const params = new URLSearchParams();
    if (period) {
      params.set('awal', period.awal);
      params.set('akhir', period.akhir);
    }
    if (supplierValue) params.set('supplier', supplierValue);
    if (productValue) params.set('produk', productValue);
    setLoading(true);
    setError('');
    request(`/dashboard/supplier?${params}`).then(
      (value) => { if (active) { setData(value); setLoading(false); } },
      (failure) => { if (active) { setError(failure.message); setLoading(false); } },
    );
    return () => { active = false; };
  }, [meta, periodKey, customMonth, supplierValue, productValue, revision]);

  const updateUrl = (changes) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => params[value == null || value === '' ? 'delete' : 'set'](key, value));
    router.replace(`/pemasok${params.size ? `?${params}` : ''}`);
  };

  const knownProducts = useMemo(() => (data?.produk || [])
    .filter((row) => !row.tak_dikenal)
    .sort((a, b) => Number(b.nilai || 0) - Number(a.nilai || 0) || String(a.nama || '').localeCompare(String(b.nama || '')))
    .slice(0, CONFIG.TOP_N), [data]);
  const unknownProducts = Number(data?.tak_dikenal?.produk || 0);
  const knownReturns = useMemo(() => (data?.retur || [])
    .filter((row) => !row.tak_dikenal)
    .sort((a, b) => Number(b.nilai || 0) - Number(a.nilai || 0) || String(a.nama || '').localeCompare(String(b.nama || '')))
    .slice(0, CONFIG.TOP_N), [data]);
  const unknownReturns = Number(data?.tak_dikenal?.retur || 0);
  const snapshotLabel = data?.snapshot ? date.format(new Date(`${data.snapshot}T00:00:00Z`)) : null;
  const pageHeader = <PageHeader title="Ringkasan Pemasok" description="Lihat siapa saja pemasok barang Anda.">
    <FilterPanel
      open={filterOpen}
      onOpenChange={setFilterOpen}
      periodMonth={periodKey === 'custom' ? customMonth : ''}
      showPeriodPicker
      supplierOptions={(data?.supplier || []).map((name) => ({ value: name, label: name }))}
      productOptions={(meta?.produk || [])}
      productValue={productValue}
      supplierValue={supplierValue}
      supplierNote="Filter pemasok memakai hubungan pemasok pada data persediaan; pada barang dikembalikan memakai data retur."
      onApply={(form) => {
        const selectedMonth = form.get('bulan');
        updateUrl({
          ...(selectedMonth ? { periode: 'custom', bulan: selectedMonth } : periodKey === 'custom' ? { periode: 'month', bulan: null } : {}),
          pemasok: form.get('pemasok') || '',
          produk: form.get('produk') || '',
        });
        setFilterOpen(false);
      }}
      onReset={() => updateUrl({ periode: 'month', bulan: null, pemasok: '', produk: '' })}
    />
  </PageHeader>;

  if (error) return <main className="workspace">
    {pageHeader}
    <div className="error" role="alert">{COPY.loadErrorTitle}: {error}</div>
    <button type="button" className="primary" onClick={() => setRevision((value) => value + 1)}>{COPY.retryAction}</button>
  </main>;
  if (loading) return <main className="workspace">
    {pageHeader}
    <p className="muted" role="status">{COPY.loading}</p>
  </main>;

  const productPeak = Math.max(1, ...knownProducts.map((row) => Number(row.nilai || 0)));
  const returnPeak = Math.max(1, ...knownReturns.map((row) => Number(row.nilai || 0)));
  const periodLabel = periodKey === 'all' ? 'Semua periode'
    : periodKey === 'month' ? 'Bulan ini'
      : periodKey === 'quarter' ? '3 bulan'
        : periodKey === 'year' ? 'Tahun ini'
          : monthYear.format(new Date(`${customMonth}-01T00:00:00Z`));

  return <main className="workspace">
    {pageHeader}

    <div className="kpi-grid supplier-kpi-grid">
      <section className="kpi-card">
        <h2>Total Pemasok</h2>
        <strong>{quantity(data?.total?.supplier)}</strong>
        <p>Pemasok tercatat di toko</p>
      </section>
      <InfoBox title="Catatan Data Pemasok">
        {quantity(unknownProducts)} produk belum punya data pemasok, dan {quantity(unknownReturns)} data barang dikembalikan belum jelas pemasoknya. Data itu ditampilkan sebagai "Tidak diketahui".
      </InfoBox>
    </div>

    <div className="supplier-grid">
      <ChartCard title="Jumlah Produk per Pemasok" description={snapshotLabel ? `Kondisi saat ini · ${snapshotLabel}` : 'Kondisi saat ini'}>
        {knownProducts.length ? <div className="ranked-list supplier-ranked-list">
          {knownProducts.map((row, index) => <div className="ranked-row" key={row.nama || index}>
            <span><strong>{index + 1}.</strong> {row.nama}</span>
            <strong>{quantity(row.nilai)} produk</strong>
            <span className="ranked-track" aria-hidden="true"><i style={{ width: `${Number(row.nilai || 0) / productPeak * 100}%` }} /></span>
          </div>)}
          {unknownProducts > 0 && <div className="ranked-row supplier-unknown-row">
            <span>Tidak diketahui</span><strong>{quantity(unknownProducts)} produk</strong>
            <span className="ranked-track" aria-hidden="true"><i style={{ width: `${unknownProducts / Math.max(productPeak, unknownProducts) * 100}%` }} /></span>
          </div>}
        </div> : unknownProducts > 0 ? <div className="ranked-row supplier-unknown-row">
          <span>Tidak diketahui</span><strong>{quantity(unknownProducts)} produk</strong>
        </div> : <EmptyState title="Belum ada data untuk periode ini" />}
        <Link className="text-button" href={`/pemasok/daftar${searchParams.size ? `?${searchParams}` : ''}`}>Lihat daftar lengkap</Link>
      </ChartCard>

      <ChartCard title="Barang Dikembalikan per Pemasok" description={
        knownReturns.length
          ? `${knownReturns[0].nama} paling banyak mengembalikan barang ${periodLabel.toLowerCase()}.`
          : `Ringkasan barang dikembalikan untuk ${periodLabel.toLowerCase()}.`
      }>
        <div className="supplier-chart-period">
          <PeriodButtons value={periodKey} includeAll onChange={(key) => updateUrl({ periode: key, bulan: null })} />
        </div>
        {knownReturns.length ? <div className="ranked-list supplier-ranked-list">
          {knownReturns.map((row, index) => <div className="ranked-row" key={row.nama || index}>
            <span><strong>{index + 1}.</strong> {row.nama}</span>
            <div className="supplier-return-value">
              <strong>{quantity(row.unit)} unit</strong>
              <span>{currency(row.nilai)}</span>
            </div>
            <span className="ranked-track" aria-hidden="true"><i style={{ width: `${Number(row.nilai || 0) / returnPeak * 100}%` }} /></span>
          </div>)}
          {unknownReturns > 0 && <div className="ranked-row supplier-unknown-row">
            <span>Tidak diketahui</span>
            <div className="supplier-return-value"><strong>{quantity(unknownReturns)} data</strong></div>
          </div>}
        </div> : unknownReturns > 0 ? <EmptyState title="Hanya ada data pemasok yang belum diketahui" /> : <EmptyState
          title="Belum ada barang dikembalikan pada periode ini"
          description="Pilih periode lain atau kembali ke bulan ini."
        />}
        <Link className="text-button" href="/retur">Lihat halaman Barang Dikembalikan</Link>
      </ChartCard>
    </div>
  </main>;
}

export default function PemasokPage() {
  return <Suspense fallback={<main className="workspace"><p className="muted" role="status">{COPY.loading}</p></main>}>
    <PemasokContent />
  </Suspense>;
}
