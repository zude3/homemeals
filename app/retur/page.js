'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import PageHeader from '../components/PageHeader';
import PeriodButtons from '../components/PeriodButtons';
import FilterPanel from '../components/FilterPanel';
import ChartCard from '../components/ChartCard';
import EmptyState from '../components/EmptyState';
import StatusBadge from '../components/StatusBadge';
import { request } from '../lib/api';
import { COPY } from '../lib/copy';
import { currencyWhole, monthYear, quantity } from '../lib/format';
import { bulanValid, hitungBulanCustom, hitungPembanding, hitungSemua } from '../lib/periode';

const PERIOD_KEYS = { month: 'bulan-ini', quarter: '3-bulan', year: 'tahun-ini' };

function monthLabel(value) {
  if (!value) return '';
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' }).format(date);
}

function deltaInfo(current, previous) {
  if (!previous) return null;
  const value = (current - previous) / previous;
  return { value, direction: value >= 0 ? 'naik' : 'turun', abs: Math.abs(value * 100) };
}

function ReturContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedPeriod = searchParams.get('periode');
  const customMonth = searchParams.get('bulan') || '';
  const periodKey = requestedPeriod === 'custom' && bulanValid(customMonth)
    ? 'custom'
    : ['month', 'quarter', 'year', 'all'].includes(requestedPeriod) ? requestedPeriod : 'month';
  const supplier = searchParams.get('pemasok') || '';
  const product = searchParams.get('produk') || '';
  const [meta, setMeta] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [metric, setMetric] = useState('unit');
  const [rankTab, setRankTab] = useState('produk');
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
    if (!meta?.retur?.akhir) {
      setLoading(meta === null);
      return;
    }
    let active = true;
    const period = periodKey === 'all'
      ? hitungSemua(meta.retur.awal, meta.retur.akhir)
      : periodKey === 'custom'
        ? hitungBulanCustom(customMonth)
        : hitungPembanding(meta.retur.akhir, PERIOD_KEYS[periodKey]);
    const params = new URLSearchParams({
      awal: period.awal,
      akhir: period.akhir,
      awal_pembanding: period.awalPembanding,
      akhir_pembanding: period.akhirPembanding,
    });
    if (periodKey === 'custom') params.set('tahun_tren', customMonth.slice(0, 4));
    if (supplier) params.set('supplier', supplier);
    if (product) params.set('produk', product);
    setLoading(true);
    setError('');
    request(`/dashboard/retur?${params}`).then(
      (value) => { if (active) { setData(value); setLoading(false); } },
      (failure) => { if (active) { setError(failure.message); setLoading(false); } },
    );
    return () => { active = false; };
  }, [meta, periodKey, customMonth, supplier, product, revision]);

  const updateUrl = (changes) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => {
      if (!value) params.delete(key);
      else params.set(key, String(value));
    });
    router.replace(`/retur${params.size ? `?${params}` : ''}`);
  };

  const unit = Number(data?.total?.unit_retur || 0);
  const value = Number(data?.total?.nilai_retur || 0);
  const documents = Number(data?.total?.dokumen || 0);
  const chartRows = useMemo(() => {
    if (periodKey !== 'all' || !meta?.retur?.awal || !meta?.retur?.akhir) {
      return (data?.tren || []).map((row) => ({
        ...row,
        label: monthLabel(row.bulan),
        unit: Number(row.unit || 0),
        nilai: Number(row.nilai || 0),
      }));
    }
    if (!Array.isArray(data?.tren_semua)) return [];

    const annualRows = new Map(data.tren_semua.map((row) => [
      String(row.tahun).slice(0, 4),
      { unit: Number(row.unit || 0), nilai: Number(row.nilai || 0) },
    ]));
    const startYear = Number(meta.retur.awal.slice(0, 4));
    const endYear = Number(meta.retur.akhir.slice(0, 4));
    const rows = [];
    for (let year = startYear; year <= endYear; year += 1) {
      const tahun = String(year);
      const values = annualRows.get(tahun) || { unit: 0, nilai: 0 };
      rows.push({
        bulan: `${tahun}-01-01`,
        label: tahun,
        ...values,
      });
    }
    return rows;
  }, [data, meta, periodKey]);
  const chartDataUnavailable = periodKey === 'all' && !Array.isArray(data?.tren_semua);

  const rankRows = rankTab === 'produk'
    ? (data?.per_produk || []).filter((row) => row.nama).slice(0, 5)
    : (data?.per_supplier || []).filter((row) => row.nama).slice(0, 5);
  const unknownRow = rankTab === 'supplier'
    ? (data?.per_supplier || []).find((row) => row.tak_dikenal)
    : null;
  const chartKey = metric === 'unit' ? 'unit' : 'nilai';
  const chartMax = Math.max(0, ...chartRows.map((row) => Number(row[chartKey] || 0)));
  const highestPeriod = chartRows.find((row) => Number(row[chartKey]) === chartMax);
  const chartDescription = chartDataUnavailable
    ? 'Data tahunan perlu dimuat ulang dari backend.'
    : periodKey === 'all'
      ? `Grafik total per tahun dari ${chartRows[0]?.label || '-'} hingga ${chartRows.at(-1)?.label || '-'}.`
      : periodKey === 'custom'
        ? `Ringkasan untuk ${monthYear.format(new Date(`${customMonth}-01T00:00:00Z`))}; grafik menampilkan perkembangan tiap bulan pada tahun ${customMonth.slice(0, 4)}.`
        : 'Grafik selalu menampilkan 12 bulan';
  const firstReturnMonth = meta?.retur?.awal?.slice(0, 7) || '';
  const lastReturnMonth = meta?.retur?.akhir?.slice(0, 7) || '';
  const customMonthOutsideData = periodKey === 'custom'
    && firstReturnMonth
    && lastReturnMonth
    && (customMonth < firstReturnMonth || customMonth > lastReturnMonth);
  const pageHeader = <PageHeader title="Barang Dikembalikan" description="Pantau tren dan nilai barang dikembalikan.">
    <PeriodButtons value={periodKey} includeAll onChange={(key) => updateUrl({ periode: key, bulan: null })} />
    <FilterPanel
      open={filterOpen}
      onOpenChange={setFilterOpen}
      periodMonth={periodKey === 'custom' ? customMonth : ''}
      periodMin={firstReturnMonth}
      periodMax={lastReturnMonth}
      periodNote={lastReturnMonth ? `Data tersedia hingga ${monthYear.format(new Date(`${lastReturnMonth}-01T00:00:00Z`))}.` : ''}
      showPeriodPicker
      supplierOptions={(data?.supplier || []).map((name) => ({ value: name, label: name }))}
      productOptions={(meta?.produk || [])}
      productValue={product}
      supplierValue={supplier}
      supplierNote="Filter pemasok memakai data pemasok pada barang dikembalikan."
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
  if (!unit && !value) return <main className="workspace">
    {pageHeader}
    <EmptyState
      title="Belum ada barang dikembalikan pada periode ini"
      description={customMonthOutsideData
        ? `Data barang dikembalikan tersedia sampai ${monthYear.format(new Date(`${lastReturnMonth}-01T00:00:00Z`))}. Pilih bulan dalam rentang data atau kembali ke bulan terakhir yang tersedia.`
        : "Pilih periode lain atau kembali ke bulan ini."}
    />
    <button type="button" className="primary" onClick={() => updateUrl({ periode: 'month', bulan: null, pemasok: '' })}>{COPY.emptyAction}</button>
  </main>;

  const unitDelta = deltaInfo(unit, Number(data?.sebelumnya?.unit_retur || 0));
  const valueDelta = deltaInfo(value, Number(data?.sebelumnya?.nilai_retur || 0));

  const DeltaText = ({ delta }) => {
    if (!delta) return <span className="return-delta return-delta-none">Belum ada pembanding</span>;
    const bad = delta.direction === 'naik';
    return <span className={bad ? 'return-delta return-delta-up' : 'return-delta return-delta-down'}>
      {bad ? '▲' : '▼'} {delta.direction} {delta.abs.toLocaleString('id-ID', { maximumFractionDigits: 1 })}% dibanding periode sebelumnya
    </span>;
  };

  return <main className="workspace">
    {pageHeader}

    <div className="kpi-grid return-kpi-grid">
      <section className="kpi-card card">
        <h2><span aria-hidden="true">↩</span> Jumlah Barang Dikembalikan</h2>
        <strong>{quantity(unit)} unit</strong>
        <div><DeltaText delta={unitDelta} /><p>dari {quantity(documents)} dokumen retur</p></div>
      </section>
      <section className="kpi-card card">
        <h2>Nilai Barang Dikembalikan</h2>
        <strong>{currencyWhole(value)}</strong>
        <div><DeltaText delta={valueDelta} /></div>
      </section>
    </div>

    <div className="return-grid">
      <ChartCard title={periodKey === 'all' ? 'Perkembangan Setiap Tahun' : 'Perkembangan Setiap Bulan'} description={chartDescription}>
        <div className="tab-pills" role="tablist" aria-label="Ukuran grafik retur">
          <button type="button" role="tab" aria-selected={metric === 'unit'} className={metric === 'unit' ? 'active' : ''} onClick={() => setMetric('unit')}>Jumlah Barang</button>
          <button type="button" role="tab" aria-selected={metric === 'nilai'} className={metric === 'nilai' ? 'active' : ''} onClick={() => setMetric('nilai')}>Nilai (Rp)</button>
        </div>
        {chartDataUnavailable ? <div className="error" role="alert">{COPY.annualTrendUnavailable}</div>
          : chartRows.length ? <div className="return-chart" role="img" aria-label={`Perkembangan barang dikembalikan ${periodKey === 'all' ? 'setiap tahun' : 'selama 12 bulan'}. ${periodKey === 'all' ? 'Tahun' : 'Bulan'} tertinggi ${highestPeriod?.label || '-'}.`}>
          <ResponsiveContainer width="100%" height={320} minWidth={0}>
            <BarChart data={chartRows} margin={{ top: 34, right: 12, bottom: 8, left: 4 }} accessibilityLayer>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tickMargin={12} interval={periodKey === 'all' ? 'preserveStartEnd' : 'preserveEnd'} />
              <YAxis axisLine={false} tickLine={false} width={72} tickFormatter={(tick) => metric === 'unit' ? quantity(tick) : `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(tick / 1000000)} jt`} />
              <Bar dataKey={chartKey} radius={[6, 6, 0, 0]} maxBarSize={44} isAnimationActive={false}>
                {chartRows.map((row) => <Cell key={row.bulan} fill="var(--accent)" />)}
                <LabelList dataKey={chartKey} position="top" formatter={(tick) => metric === 'unit' ? `${quantity(tick)} unit` : currencyWhole(tick)} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div> : <EmptyState title="Belum ada data bulan" />}
      </ChartCard>

      <ChartCard title="Paling Banyak Dikembalikan">
        <div className="tab-pills" role="tablist" aria-label="Peringkat barang dikembalikan">
          <button type="button" role="tab" aria-selected={rankTab === 'produk'} className={rankTab === 'produk' ? 'active' : ''} onClick={() => setRankTab('produk')}>Per Produk</button>
          <button type="button" role="tab" aria-selected={rankTab === 'supplier'} className={rankTab === 'supplier' ? 'active' : ''} onClick={() => setRankTab('supplier')}>Per Pemasok</button>
        </div>
        {rankRows.length ? <div className="ranked-list return-ranked-list">
          {rankRows.map((row, index) => <div className="ranked-row" key={`${row.nama}-${index}`}>
            <span><strong>{index + 1}</strong> {row.nama}{row.supplier && <small>{row.supplier}</small>}</span>
            <strong>{quantity(row.unit)} unit</strong>
            <span className="ranked-track" aria-hidden="true"><i style={{ width: `${rankRows.length ? Number(row.unit || 0) / Math.max(...rankRows.map((item) => Number(item.unit || 0))) * 100 : 0}%` }} /></span>
          </div>)}
          {unknownRow && !rankRows.some((row) => row.tak_dikenal) && <div className="ranked-row supplier-unknown-row"><span>Tidak diketahui</span><strong>{quantity(unknownRow.unit)} unit</strong></div>}
        </div> : <EmptyState title="Belum ada barang dikembalikan pada periode ini" />}
        <Link className="text-button" href={`/retur/daftar${searchParams.size ? `?${searchParams}` : ''}`}>Lihat daftar lengkap</Link>
      </ChartCard>
    </div>
  </main>;
}

export default function ReturPage() {
  return <Suspense fallback={<main className="workspace"><p className="muted" role="status">{COPY.loading}</p></main>}><ReturContent /></Suspense>;
}
