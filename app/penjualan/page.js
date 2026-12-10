'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import PageHeader from '../components/PageHeader';
import PeriodButtons from '../components/PeriodButtons';
import FilterPanel from '../components/FilterPanel';
import KpiCard from '../components/KpiCard';
import ChartCard from '../components/ChartCard';
import EmptyState from '../components/EmptyState';
import StatusBadge from '../components/StatusBadge';
import { request } from '../lib/api';
import { COPY } from '../lib/copy';
import { currencyWhole, quantity, month, monthYear, monthYearShort } from '../lib/format';
import { bulanValid, hitungBulanCustom, hitungPembanding, hitungSemua } from '../lib/periode';
import { DEFAULT_TRANSACTION_STATUS, getTransactionStatus } from '../lib/transaction-status';

const PERIOD_KEYS = {
  month: 'bulan-ini',
  quarter: '3-bulan',
  year: 'tahun-ini',
};

function monthLabel(value) {
  if (!value) return '';
  return month.format(new Date(`${value.slice(0, 10)}T00:00:00Z`));
}

function PenjualanContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedPeriod = searchParams.get('periode');
  const customMonth = searchParams.get('bulan') || '';
  const periodKey = requestedPeriod === 'custom' && bulanValid(customMonth)
    ? 'custom'
    : ['month', 'quarter', 'year', 'all'].includes(requestedPeriod)
      ? requestedPeriod
    : 'month';
  const statusValue = getTransactionStatus(searchParams);
  const productValue = searchParams.get('produk') || '';
  const supplierValue = searchParams.get('pemasok') || '';

  const [meta, setMeta] = useState(null);
  const [data, setData] = useState(null);
  const [metaError, setMetaError] = useState('');
  const [dataError, setDataError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    request('/dashboard/meta').then(
      (value) => { if (active) setMeta(value); },
      (error) => { if (active) setMetaError(error.message); },
    );
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    if (!meta?.penjualan?.akhir) {
      setLoading(Boolean(meta === null));
      return;
    }
    let active = true;
    const period = periodKey === 'all'
      ? hitungSemua(meta.penjualan.awal, meta.penjualan.akhir)
      : periodKey === 'custom'
        ? hitungBulanCustom(customMonth)
        : hitungPembanding(meta.penjualan.akhir, PERIOD_KEYS[periodKey]);
    const params = new URLSearchParams({
      awal: period.awal,
      akhir: period.akhir,
      awal_pembanding: period.awalPembanding,
      akhir_pembanding: period.akhirPembanding,
    });
    if (statusValue !== 'ALL') params.set('status', statusValue);
    if (supplierValue) params.set('supplier', supplierValue);
    if (productValue) params.set('produk', productValue);
    setLoading(true);
    setDataError('');
    request(`/dashboard/penjualan?${params}`).then(
      (value) => {
        if (!active) return;
        setData(value);
        setLoading(false);
      },
      (error) => {
        if (!active) return;
        setDataError(error.message);
        setLoading(false);
      },
    );
    return () => { active = false; };
  }, [meta, periodKey, customMonth, statusValue, supplierValue, productValue, revision]);

  const updateUrl = (changes) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => {
      if (value === null || value === undefined || value === '') params.delete(key);
      else params.set(key, String(value));
    });
    router.replace(`/penjualan${params.size ? `?${params}` : ''}`);
  };

  const chartRows = useMemo(() => {
    if (periodKey === 'custom') {
      const [year, monthNumber] = customMonth.split('-').map(Number);
      const omzetByMonth = new Map((data?.tren || []).map((row) => [
        String(row.bulan).slice(0, 7),
        Number(row.omzet || 0),
      ]));
      return Array.from({ length: 7 }, (_, index) => {
        const date = new Date(Date.UTC(year, monthNumber - 1 + index - 3, 1));
        const value = date.toISOString().slice(0, 10);
        return {
          bulan: value,
          label: monthYearShort.format(date),
          omzet: omzetByMonth.get(value.slice(0, 7)) || 0,
        };
      });
    }

    const trend = periodKey === 'all' ? data?.tren || [] : data?.tren12 || [];
    if (periodKey !== 'all' || !meta?.penjualan?.awal || !meta?.penjualan?.akhir) {
      return trend.map((row) => ({
        bulan: row.bulan,
        label: monthLabel(row.bulan),
        omzet: Number(row.omzet || 0),
      }));
    }

    const omzetByYear = new Map();
    trend.forEach((row) => {
      const year = String(row.bulan).slice(0, 4);
      omzetByYear.set(year, (omzetByYear.get(year) || 0) + Number(row.omzet || 0));
    });
    const startYear = Number(meta.penjualan.awal.slice(0, 4));
    const endYear = Number(meta.penjualan.akhir.slice(0, 4));
    const rows = [];
    for (let year = startYear; year <= endYear; year += 1) {
      const tahun = String(year);
      rows.push({
        bulan: `${tahun}-01-01`,
        label: tahun,
        omzet: omzetByYear.get(tahun) || 0,
      });
    }
    return rows;
  }, [data, meta, periodKey, customMonth]);

  const periodLabel = periodKey === 'all' ? 'semua periode'
    : periodKey === 'month' ? 'bulan ini'
    : periodKey === 'quarter' ? '3 bulan'
      : periodKey === 'year' ? 'tahun ini'
        : monthYear.format(new Date(`${customMonth}-01T00:00:00Z`));
  const total = Number(data?.total?.omzet || 0);
  const previous = Number(data?.sebelumnya?.omzet || 0);
  const transactionCount = Number(data?.total?.transaksi || 0);
  const delta = previous > 0 ? (total - previous) / previous : null;
  const trendDirection = delta == null ? '—' : delta >= 0 ? 'naik' : 'turun';
  const trendValue = delta == null ? '-' : `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(Math.abs(delta * 100))}%`;
  const comparisonAmount = delta == null ? '-' : currencyWhole(Math.abs(total - previous));
  const pageHeader = <PageHeader title="Ringkasan Penjualan" description="Pantau penjualan toko Anda dengan mudah.">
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

  if (metaError || dataError) {
    return <main className="workspace">
      {pageHeader}
      <div className="error" role="alert">{COPY.loadErrorTitle}: {metaError || dataError}</div>
      <button type="button" className="primary" onClick={() => { setMetaError(''); setDataError(''); setRevision((value) => value + 1); }}>
        {COPY.retryAction}
      </button>
    </main>;
  }

  if (loading) {
    return <main className="workspace">
      {pageHeader}
      <p className="muted" role="status">{COPY.loading}</p>
    </main>;
  }

  if (!meta?.penjualan?.akhir || (!total && !chartRows.some((row) => row.omzet > 0))) {
    return <main className="workspace">
      {pageHeader}
      <EmptyState title={COPY.emptyPeriodTitle} />
      <button type="button" className="primary" onClick={() => updateUrl({ periode: 'month', bulan: null, status: DEFAULT_TRANSACTION_STATUS, open: null })}>
        {COPY.emptyAction}
      </button>
    </main>;
  }

  const lastChartRow = chartRows.at(-1);
  const description = delta == null
    ? `Penjualan ${periodLabel} belum punya pembanding.`
    : `Penjualan ${periodLabel} ${trendDirection} ${trendValue} dibanding periode sebelumnya.`;

  return <main className="workspace">
    {pageHeader}

    <div className="kpi-grid sales-kpi-grid">
      <KpiCard
        title="Total Penjualan"
        value={currencyWhole(total)}
        note={delta == null ? 'Belum ada data pembanding' : `${trendDirection === 'naik' ? '▲' : '▼'} dibanding periode sebelumnya`}
      />
      <section className="kpi-card card">
        <h2><span className="mini-bars" aria-hidden="true"><i /><i /><i /><i /></span>Naik atau Turun</h2>
        <strong>{trendValue}</strong>
        {delta != null && <StatusBadge status={trendDirection === 'naik' ? 'success' : 'danger'}>
          {trendDirection === 'naik' ? '▲ Naik' : '▼ Turun'}
        </StatusBadge>}
        <p>{COPY.salesComparisonAmount(comparisonAmount)}</p>
      </section>
      <KpiCard title="Jumlah Penjualan" value={quantity(transactionCount)} note="Penjualan (struk)" />
    </div>

    <ChartCard title="Perkembangan Penjualan" description={description}>
      <div className="sales-shortcuts">
        <Link className="text-button" href="/produk">Lihat Produk Terlaris</Link>
        <Link className="text-button" href="/persediaan">Cek Stok Menipis</Link>
      </div>
      {chartRows.length === 0 || !chartRows.some((row) => row.omzet > 0)
        ? <EmptyState title="Belum ada data untuk periode ini" />
        : <div className="sales-chart" role="img" aria-label={`Perkembangan penjualan ${periodKey === 'custom' ? `7 bulan di sekitar ${periodLabel}` : periodKey === 'all' ? 'semua periode' : '12 bulan'}. ${periodKey === 'all' ? 'Tahun' : 'Bulan'} terakhir ${lastChartRow?.label}: ${currencyWhole(lastChartRow?.omzet || 0)}`}>
          <ResponsiveContainer width="100%" height={320} minWidth={0}>
            <LineChart data={chartRows} margin={{ top: 34, right: 12, bottom: 8, left: 4 }} accessibilityLayer>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tickMargin={12} interval={periodKey === 'custom' ? 0 : periodKey === 'all' ? 'preserveStartEnd' : 'preserveEnd'} />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={72}
                tickFormatter={(value) => `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(value / 1000000)} jt`}
              />
              <Line dataKey="omzet" type="monotone" stroke="var(--accent)" strokeWidth={3} dot={{ fill: 'var(--accent)', r: 5 }} isAnimationActive={false}>
                <LabelList dataKey="omzet" position="top" formatter={(value) => `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(Number(value) / 1000000)} jt`} />
              </Line>
            </LineChart>
          </ResponsiveContainer>
        </div>}
      <div className="sales-shortcuts">
        <Link className="text-button" href={`/penjualan/tabel${searchParams.size ? `?${searchParams}` : ''}`}>Lihat tabel penjualan</Link>
      </div>
    </ChartCard>
  </main>;
}

export default function PenjualanPage() {
  return <Suspense fallback={<main className="workspace"><p className="muted" role="status">{COPY.loading}</p></main>}>
    <PenjualanContent />
  </Suspense>;
}
