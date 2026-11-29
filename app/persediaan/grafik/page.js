'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  CartesianGrid,
  LabelList,
  ReferenceArea,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import PageHeader from '../../components/PageHeader';
import ChartCard from '../../components/ChartCard';
import EmptyState from '../../components/EmptyState';
import { request } from '../../lib/api';
import { COPY } from '../../lib/copy';
import { number } from '../../lib/format';

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function GrafikPersediaanContent() {
  const searchParams = useSearchParams();
  const supplierValue = searchParams.get('pemasok') || '';
  const productValue = searchParams.get('produk') || '';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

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

  const chart = useMemo(() => {
    const points = (data?.slow_moving || [])
      .map((row) => ({
        nama: row.nama,
        barcode: row.barcode,
        terjual: Number(row.terjual || 0),
        stok: Number(row.stok || 0),
      }))
      .filter((row) => row.stok > 0);
    if (!points.length) return null;
    const soldMedian = median(points.map((row) => row.terjual));
    const stockMedian = median(points.map((row) => row.stok));
    const extreme = points
      .filter((row) => row.terjual <= soldMedian && row.stok >= stockMedian)
      .sort((a, b) => a.terjual - b.terjual || b.stok - a.stok)
      .slice(0, 5);
    const labels = extreme.length ? extreme : [...points]
      .sort((a, b) => b.stok - a.stok || a.terjual - b.terjual)
      .slice(0, 5);
    const maxSold = Math.max(1, ...points.map((row) => row.terjual));
    const maxStock = Math.max(1, ...points.map((row) => row.stok));
    return { points, soldMedian, stockMedian, labels, maxSold, maxStock };
  }, [data]);

  if (error) return <main className="workspace">
    <PageHeader title="Grafik Stok" description="Hubungan stok dengan penjualan produk." />
    <div className="error" role="alert">{COPY.loadErrorTitle}: {error}</div>
    <button type="button" className="primary" onClick={() => setRevision((value) => value + 1)}>{COPY.retryAction}</button>
  </main>;
  if (loading) return <main className="workspace">
    <PageHeader title="Grafik Stok" description="Hubungan stok dengan penjualan produk." />
    <p className="muted" role="status">{COPY.loading}</p>
  </main>;

  return <main className="workspace">
    <PageHeader title="Grafik Stok" description="Hubungan stok dengan penjualan produk.">
      <Link className="secondary scatter-back" href={`/persediaan${searchParams.size ? `?${searchParams}` : ''}`}>Kembali</Link>
    </PageHeader>
    {chart ? <ChartCard title="Stok dan Penjualan" description="Daerah arsir menandai stok banyak dan penjualan rendah.">
      <div className="scatter-chart" role="img" aria-label="Scatter stok dan penjualan produk">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <ScatterChart margin={{ top: 36, right: 24, bottom: 24, left: 12 }}>
            <CartesianGrid stroke="var(--border)" />
            <XAxis
              type="number"
              dataKey="terjual"
              name="Terjual"
              domain={[0, chart.maxSold]}
              tickFormatter={(value) => number.format(value)}
              label={{ value: 'Jumlah terjual', position: 'insideBottom', offset: -12 }}
            />
            <YAxis
              type="number"
              dataKey="stok"
              name="Stok"
              domain={[0, chart.maxStock]}
              tickFormatter={(value) => number.format(value)}
              label={{ value: 'Stok', angle: -90, position: 'insideLeft' }}
            />
            <ZAxis range={[120, 120]} />
            <Tooltip content={({ active, payload }) => active && payload?.[0] ? <div className="scatter-tooltip">
              <strong>{payload[0].payload.nama}</strong>
            </div> : null} />
            <ReferenceArea
              x1={0}
              x2={chart.soldMedian}
              y1={chart.stockMedian}
              y2={chart.maxStock}
              fill="#FBF1DC"
              fillOpacity={0.9}
              stroke="#E9D3A3"
            />
            <Scatter data={chart.points} fill="#F26A1B" isAnimationActive={false}>
              <LabelList
                dataKey="nama"
                position="top"
                formatter={(value, entry) => chart.labels.some((row) => row.barcode === entry?.barcode) ? value : ''}
              />
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </ChartCard> : <EmptyState title="Belum ada data stok untuk ditampilkan" />}
  </main>;
}

export default function GrafikPersediaanPage() {
  return <Suspense fallback={<main className="workspace"><p className="muted" role="status">{COPY.loading}</p></main>}>
    <GrafikPersediaanContent />
  </Suspense>;
}
