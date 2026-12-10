'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Pie, PieChart, ResponsiveContainer, Cell } from 'recharts';
import PageHeader from '../components/PageHeader';
import PeriodButtons from '../components/PeriodButtons';
import FilterPanel from '../components/FilterPanel';
import ChartCard from '../components/ChartCard';
import EmptyState from '../components/EmptyState';
import { request } from '../lib/api';
import { CONFIG } from '../lib/config';
import { COPY } from '../lib/copy';
import { quantity, percent } from '../lib/format';
import { bulanValid, hitungBulanCustom, hitungPembanding, hitungSemua } from '../lib/periode';
import { DEFAULT_TRANSACTION_STATUS, getTransactionStatus } from '../lib/transaction-status';

const PERIOD_KEYS = { month: 'bulan-ini', quarter: '3-bulan', year: 'tahun-ini' };
const COLORS = ['#F26A1B', '#F59E5B', '#FAC9A0', '#8A8480', '#D9D4CF'];

function ProdukContent() {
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
  const [meta, setMeta] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [tab, setTab] = useState('terlaris');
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
    if (!meta?.penjualan?.akhir) {
      setLoading(meta === null);
      return;
    }
    let active = true;
    const period = periodKey === 'all'
      ? hitungSemua(meta.penjualan.awal, meta.penjualan.akhir)
      : periodKey === 'custom'
        ? hitungBulanCustom(customMonth)
        : hitungPembanding(meta.penjualan.akhir, PERIOD_KEYS[periodKey]);
    const params = new URLSearchParams({ awal: period.awal, akhir: period.akhir });
    if (statusValue !== 'ALL') params.set('status', statusValue);
    if (supplierValue) params.set('supplier', supplierValue);
    if (productValue) params.set('produk', productValue);
    setLoading(true);
    setError('');
    request(`/dashboard/produk?${params}`).then(
      (value) => { if (active) { setData(value); setLoading(false); } },
      (failure) => { if (active) { setError(failure.message); setLoading(false); } },
    );
    return () => { active = false; };
  }, [meta, periodKey, customMonth, statusValue, supplierValue, productValue, revision]);

  const updateUrl = (changes) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => params[value == null || value === '' ? 'delete' : 'set'](key, value));
    router.replace(`/produk${params.size ? `?${params}` : ''}`);
  };

  const groups = useMemo(() => {
    const rows = (data?.kelompok || []).map((row) => ({ ...row, nilai: Number(row.nilai || 0) }));
    if (rows.length <= 5) return rows;
    const top = rows.slice(0, 4);
    const total = rows.reduce((sum, row) => sum + row.nilai, 0);
    const remainder = rows.slice(4).reduce((sum, row) => sum + row.nilai, 0);
    return [...top, { nama: 'Lainnya', nilai: remainder, bagian: total ? remainder / total : 0 }];
  }, [data]);

  const ranking = tab === 'terlaris' ? (data?.terlaris || []) : (data?.terendah || []);
  const topRanking = ranking.slice(0, CONFIG.TOP_N);
  const peak = Math.max(1, ...topRanking.map((row) => Number(row.nilai || 0)));
  const pageHeader = <PageHeader title="Produk" description="Lihat produk paling laku dan kontribusi penjualan.">
    <PeriodButtons value={periodKey} includeAll onChange={(key) => updateUrl({ periode: key, bulan: null })} />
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
        });
        setFilterOpen(false);
      }}
      onReset={() => updateUrl({ periode: 'month', bulan: null, status: DEFAULT_TRANSACTION_STATUS, open: null, produk: '', pemasok: '' })}
    />
  </PageHeader>;

  if (error) return <main className="workspace">
    {pageHeader}
    <div className="error" role="alert">{COPY.loadErrorTitle}: {error}</div>
    <button type="button" className="primary" onClick={() => { setError(''); setRevision((value) => value + 1); }}>{COPY.retryAction}</button>
  </main>;
  if (loading) return <main className="workspace">
    {pageHeader}
    <p className="muted" role="status">{COPY.loading}</p>
  </main>;
  if (!meta?.penjualan?.akhir || (!topRanking.length && !groups.length)) return <main className="workspace">
    {pageHeader}
    <EmptyState title={COPY.emptyPeriodTitle} />
    <button type="button" className="primary" onClick={() => updateUrl({ periode: 'month', bulan: null, status: DEFAULT_TRANSACTION_STATUS, open: null })}>{COPY.emptyAction}</button>
  </main>;

  return <main className="workspace">
    {pageHeader}

    <div className="product-grid">
      <ChartCard title="Peringkat Produk" description={tab === 'terlaris' ? 'Produk yang paling banyak terjual pada periode ini.' : 'Produk yang terjual paling sedikit pada periode ini.'}>
        <div className="tab-pills" role="tablist" aria-label="Peringkat produk">
          <button type="button" role="tab" aria-selected={tab === 'terlaris'} className={tab === 'terlaris' ? 'active' : ''} onClick={() => setTab('terlaris')}>Paling Laku</button>
          <button type="button" role="tab" aria-selected={tab === 'terendah'} className={tab === 'terendah' ? 'active' : ''} onClick={() => setTab('terendah')}>Kurang Laku</button>
        </div>
        {topRanking.length ? <div className="ranked-list">
          {topRanking.map((row, index) => {
            const value = Number(row.nilai || 0);
            return <div className="ranked-row product-ranked-row" key={row.barcode || row.nama || index}>
              <span><strong>{index + 1}.</strong> {row.nama}</span><strong>{quantity(value)} terjual</strong>
              <span className="ranked-track" aria-hidden="true"><i style={{ width: `${value / peak * 100}%`, background: tab === 'terendah' ? 'var(--muted-bar)' : 'var(--accent)' }} /></span>
            </div>;
          })}
        </div> : <EmptyState title="Belum ada data untuk periode ini" />}
        <Link className="text-button" href={`/produk/peringkat${searchParams.size ? `?${searchParams}` : ''}`}>Lihat detail lainnya</Link>
      </ChartCard>

      <ChartCard title="Penjualan per Kelompok Produk" description="Kontribusi empat kelompok teratas dan kelompok lainnya.">
        {groups.length ? <div className="group-donut-layout">
          <div className="group-donut" role="img" aria-label="Donut kontribusi penjualan per kelompok produk">
            <ResponsiveContainer width="100%" height={240} minWidth={0}>
              <PieChart>
                <Pie data={groups} dataKey="nilai" nameKey="nama" innerRadius={70} outerRadius={105} paddingAngle={2} isAnimationActive={false}>
                  {groups.map((row, index) => <Cell key={row.nama} fill={COLORS[index % COLORS.length]} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="group-list">
            {groups.map((row, index) => <div className="group-row" key={row.nama}>
              <span><i style={{ background: COLORS[index % COLORS.length] }} />{row.nama}</span>
              <strong>{percent.format(Number(row.bagian || 0))}</strong>
            </div>)}
          </div>
        </div> : <EmptyState title="Belum ada data untuk periode ini" />}
      </ChartCard>
    </div>
  </main>;
}

export default function ProdukPage() {
  return <Suspense fallback={<main className="workspace"><p className="muted" role="status">{COPY.loading}</p></main>}>
    <ProdukContent />
  </Suspense>;
}
