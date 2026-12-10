'use client';

import { Suspense, useEffect, useState } from 'react';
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
import { getTransactionStatus } from '../../lib/transaction-status';

function PeringkatContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedPeriod = searchParams.get('periode');
  const customMonth = searchParams.get('bulan') || '';
  const periodKey = requestedPeriod === 'custom' && bulanValid(customMonth)
    ? 'custom'
    : ['month', 'quarter', 'year', 'all'].includes(requestedPeriod) ? requestedPeriod : 'month';
  const statusValue = getTransactionStatus(searchParams);
  const supplierValue = searchParams.get('pemasok') || '';
  const productValue = searchParams.get('produk') || '';
  const [meta, setMeta] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('terlaris');

  useEffect(() => {
    let active = true;
    request('/dashboard/meta').then(
      (value) => { if (active) setMeta(value); },
      (failure) => { if (active) setError(failure.message); },
    );
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!meta?.penjualan?.akhir) return;
    let active = true;
    const period = periodKey === 'all'
      ? hitungSemua(meta.penjualan.awal, meta.penjualan.akhir)
      : periodKey === 'custom'
        ? hitungBulanCustom(customMonth)
        : hitungPembanding(meta.penjualan.akhir, { month: 'bulan-ini', quarter: '3-bulan', year: 'tahun-ini' }[periodKey]);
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
  }, [meta, periodKey, customMonth, statusValue, supplierValue, productValue]);

  const updateUrl = (changes) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => {
      if (value == null || value === '') params.delete(key);
      else params.set(key, String(value));
    });
    router.replace(`/produk/peringkat${params.size ? `?${params}` : ''}`);
  };

  const rows = tab === 'terlaris' ? (data?.terlaris || []) : (data?.terendah || []);

  return <main className="workspace">
    <PageHeader title="Peringkat Produk" description="Daftar lengkap produk berdasarkan jumlah terjual.">
      <PeriodButtons value={periodKey} includeAll onChange={(key) => updateUrl({ periode: key, bulan: null })} />
      <Link className="secondary" href={`/produk${searchParams.size ? `?${searchParams}` : ''}`}>Kembali</Link>
    </PageHeader>
    {error ? <div className="error" role="alert">{COPY.loadErrorTitle}: {error}</div>
      : loading ? <p className="muted" role="status">{COPY.loading}</p>
        : <>
          <div className="tab-pills" role="tablist" aria-label="Peringkat produk">
            <button type="button" role="tab" aria-selected={tab === 'terlaris'} className={tab === 'terlaris' ? 'active' : ''} onClick={() => setTab('terlaris')}>Paling Laku</button>
            <button type="button" role="tab" aria-selected={tab === 'terendah'} className={tab === 'terendah' ? 'active' : ''} onClick={() => setTab('terendah')}>Kurang Laku</button>
          </div>
          {rows.length ? <DataTable
            label="Daftar peringkat produk"
            columns={[
              { key: 'nama', label: 'Produk' },
              { key: 'barcode', label: 'Barcode' },
              { key: 'nilai', label: 'Terjual', format: (value) => `${quantity(value)} unit` },
            ]}
            data={rows}
          /> : <EmptyState title={COPY.emptyPeriodTitle} />}
        </>}
  </main>;
}

export default function PeringkatPage() {
  return <Suspense fallback={<main className="workspace"><p className="muted" role="status">{COPY.loading}</p></main>}>
    <PeringkatContent />
  </Suspense>;
}
