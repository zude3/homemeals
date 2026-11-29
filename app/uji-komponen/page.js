'use client';

import PageHeader from '../components/PageHeader';
import KpiCard from '../components/KpiCard';
import ChartCard from '../components/ChartCard';
import PeriodButtons from '../components/PeriodButtons';
import StatusBadge from '../components/StatusBadge';
import RankedList from '../components/RankedList';
import DataTable from '../components/DataTable';
import InfoBox from '../components/InfoBox';
import EmptyState from '../components/EmptyState';
import FilterPanel from '../components/FilterPanel';
import { useState } from 'react';

export default function UjiKomponenPage() {
  const [period, setPeriod] = useState('month');
  return <main className="workspace">
    <PageHeader title="Uji Komponen" description="Pratinjau fondasi desain dan komponen yang dapat dipakai ulang.">
      <PeriodButtons value={period} onChange={setPeriod} />
      <FilterPanel
        openLabel="Filter lainnya"
        productOptions={[{ value: 'nugget', label: 'Nugget ayam 500 g' }]}
        supplierOptions={[{ value: '1', label: 'Pemasok contoh' }]}
      />
    </PageHeader>
    <div className="kpi-grid">
      <KpiCard title="Total Penjualan" value="Rp 143.624.000" note="+8% dibanding bulan lalu" />
      <KpiCard title="Jumlah Penjualan" value="1.248" note="Struk transaksi bulan ini" />
      <KpiCard title="Penjualan Minggu Ini" value="Rp 31.480.000" note="Periode terbaru" />
    </div>
    <div className="report-grid">
      <ChartCard title="Produk terlaris" description="Peringkat berdasarkan kuantitas">
        <RankedList items={[
          { nama: 'Nugget ayam 500 g', nilai: 360 },
          { nama: 'Sosis sapi 500 g', nilai: 270 },
          { nama: 'Daging giling 500 g', nilai: 210 },
        ]} />
      </ChartCard>
      <ChartCard title="Status">
        <StatusBadge status="success">✓ Aman</StatusBadge>{' '}
        <StatusBadge status="warning">⚠ Menipis</StatusBadge>{' '}
        <StatusBadge status="danger">× Stok minus</StatusBadge>
      </ChartCard>
    </div>
    <section className="panel" style={{ marginTop: 18 }}>
      <div className="panel-title"><h2>Tabel data</h2></div>
      <DataTable columns={[
        { key: 'produk', label: 'Produk' },
        { key: 'stok', label: 'Stok' },
        { key: 'status', label: 'Status' },
      ]} data={[
        { produk: 'Nugget ayam 500 g', stok: '84 pak', status: 'Aman' },
        { produk: 'Sosis sapi 500 g', stok: '12 pak', status: 'Menipis' },
      ]} />
    </section>
    <div style={{ display: 'grid', gap: 12, marginTop: 18 }}>
      <InfoBox tone="success" title="Informasi berhasil">Data berhasil dimuat dari sumber.</InfoBox>
      <InfoBox tone="warning" title="Perlu ditinjau">Ada baris yang perlu diperiksa sebelum dimuat.</InfoBox>
      <EmptyState title="Tidak ada data" description="Contoh keadaan kosong untuk komponen." />
    </div>
  </main>;
}
