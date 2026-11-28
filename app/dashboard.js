'use client';

import { useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from 'recharts';
import { LoadState, Metrics, number, rupiah, useRead } from './ui';

const pages = { penjualan: 'Penjualan', produk: 'Produk', persediaan: 'Persediaan', supplier: 'Supplier', retur: 'Retur' };
const month = new Intl.DateTimeFormat('id-ID', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' });
const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat('id-ID', { style: 'percent', maximumFractionDigits: 2 });
const colors = ['#276248', '#397d8f', '#aa6635', '#655896', '#648440', '#995968', '#826b30', '#547986'];
const stockColors = { Negatif: '#9d4c33', Nol: '#947126', Positif: '#276248', 'Tidak tercatat': '#606a67' };
const currency = (value) => value == null ? '—' : rupiah.format(value);
const quantity = (value) => value == null ? '—' : number.format(value);
const product = (row) => `${row.nama || 'Tanpa nama'} — ${row.barcode}`;
const monthLabel = (value) => month.format(new Date(value));
const dateLabel = (value) => value ? date.format(new Date(value)) : '—';

function Panel({ title, note, children }) {
  return <section className="panel report-visual"><div className="panel-title"><h2>{title}</h2>{note && <span>{note}</span>}</div>{children}</section>;
}

function Empty() {
  return <p className="muted report-empty">Tidak ada data untuk pilihan ini.</p>;
}

function Table({ columns, data, label }) {
  if (!data.length) return <Empty />;
  return <div className="table-scroll report-table" role="region" aria-label={label} tabIndex={0}>
    <table aria-label={label}><thead><tr>{columns.map(([key, name]) => <th scope="col" key={key}>{name}</th>)}</tr></thead>
      <tbody>{data.map((row, index) => <tr key={row.barcode ?? row.bulan ?? index}>
        {columns.map(([key, , display]) => <td key={key}>{display ? display(row[key], row) : (row[key] ?? '—')}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

function Ranking({ data, format = quantity, onSelect, active }) {
  if (!data.length) return <Empty />;
  const peak = Math.max(1, ...data.map((row) => Math.abs(Number(row.nilai))));
  return <div className="report-ranking" tabIndex={data.length > 8 ? 0 : undefined}>
    {data.map((row) => {
      const name = row.barcode ? product(row) : (row.nama || 'Tanpa nama');
      const color = stockColors[row.nama] || (Number(row.nilai) < 0 ? '#9d4c33' : '#357451');
      const content = <><span className="ranking-name">{name}</span><strong>{format(row.nilai)}</strong>
        <span className="bar-track" aria-hidden="true"><i style={{ width: `${Math.abs(Number(row.nilai)) / peak * 100}%`, backgroundColor: color }} /></span></>;
      return onSelect ? <button type="button" key={row.nama} className="ranking-row ranking-button" aria-pressed={active === row.nama} onClick={() => onSelect(active === row.nama ? '' : row.nama)}>{content}</button>
        : <div className="ranking-row" key={row.barcode || row.nama}>{content}</div>;
    })}
  </div>;
}

function MonthlyChart({ data, field, line = false }) {
  if (!data.length) return <Empty />;
  const rows = data.map((row) => ({ label: monthLabel(row.bulan), nilai: Number(row[field]) }));
  const Chart = line ? LineChart : BarChart;
  return <ResponsiveContainer width="100%" height={310} minWidth={0}>
    <Chart data={rows} margin={{ top: 10, right: 16, bottom: 4, left: 0 }} accessibilityLayer>
      <CartesianGrid stroke="#e3ede6" vertical={false} />
      <XAxis dataKey="label" tickLine={false} tickMargin={9} minTickGap={18} />
      <YAxis tickFormatter={(value) => compact.format(value)} axisLine={false} tickLine={false} width={64} />
      <Tooltip formatter={(value) => [currency(value), line ? 'Omzet' : 'Nilai retur']} />
      {line ? <Line dataKey="nilai" type="linear" stroke="#276248" strokeWidth={3} dot={rows.length <= 12} isAnimationActive={false} />
        : <Bar dataKey="nilai" fill="#357451" radius={[4, 4, 0, 0]} maxBarSize={46} isAnimationActive={false} />}
    </Chart>
  </ResponsiveContainer>;
}

function Contribution({ data }) {
  if (!data.length) return <Empty />;
  const rows = data.map((row) => ({ ...row, nilai: Number(row.nilai) }));
  return <div className="contribution">
    {rows.every((row) => row.nilai >= 0) && rows.some((row) => row.nilai > 0) && <ResponsiveContainer width="100%" height={215} minWidth={0}>
      <PieChart accessibilityLayer>
        <Pie data={rows} nameKey="nama" dataKey="nilai" innerRadius="55%" outerRadius="82%" paddingAngle={2} isAnimationActive={false}>
          {rows.map((row, index) => <Cell key={row.nama} fill={colors[index % colors.length]} />)}
        </Pie>
        <Tooltip formatter={(value) => currency(value)} />
      </PieChart>
    </ResponsiveContainer>}
    <Table label="Kontribusi omzet per kelompok produk" data={rows} columns={[
      ['nama', 'Kelompok produk'], ['nilai', 'Omzet', currency], ['bagian', 'Kontribusi', (value) => value == null ? '—' : percent.format(value)],
    ]} />
  </div>;
}

function StockScatter({ data, end }) {
  if (!data.length) return <Empty />;
  const points = data.map((row) => ({ ...row, stok: Number(row.stok), terjual: Number(row.terjual) }));
  return <>
    <p className="muted scatter-note">Periode 30 hari berakhir {dateLabel(end)}. Sumbu stok memakai nilai imputasi bila tersedia.</p>
    <ResponsiveContainer width="100%" height={310} minWidth={0}>
      <ScatterChart margin={{ top: 12, right: 20, bottom: 22, left: 9 }} accessibilityLayer>
        <CartesianGrid stroke="#e3ede6" />
        <XAxis type="number" dataKey="terjual" name="Unit terjual" tickFormatter={(v) => compact.format(v)} label={{ value: 'Unit terjual 30 hari', position: 'bottom' }} />
        <YAxis type="number" dataKey="stok" name="Stok untuk analisis" tickFormatter={(v) => compact.format(v)} />
        <Tooltip content={({ active, payload }) => active && payload?.[0] ? <div className="chart-tooltip">
          <strong>{product(payload[0].payload)}</strong><p>Stok {quantity(payload[0].payload.stok)} · Terjual {quantity(payload[0].payload.terjual)}</p>
        </div> : null} />
        <Scatter data={points} name="Produk" fill="#276248" fillOpacity={0.68} isAnimationActive={false} />
      </ScatterChart>
    </ResponsiveContainer>
  </>;
}

function SalesReport({ data }) {
  return <>
    <Metrics items={[
      ['Total Penjualan', currency(data.total.omzet)], ['Jumlah Transaksi', quantity(data.total.transaksi)],
    ]} />
    <Panel title="Tren omzet bulanan"><MonthlyChart data={data.tren} field="omzet" line /></Panel>
    <Panel title="Pertumbuhan penjualan antarbulan">
      <Table label="Pertumbuhan penjualan antarbulan" data={data.tren} columns={[
        ['bulan', 'Bulan', monthLabel], ['omzet', 'Total penjualan', currency],
        ['omzet_sebelumnya', 'Bulan sebelumnya', currency],
        ['pertumbuhan', 'Pertumbuhan', (value) => value == null ? '—' : percent.format(value)],
      ]} />
    </Panel>
  </>;
}

function ProductReport({ data }) {
  return <>
    <div className="report-grid">
      <Panel title="Produk terlaris berdasarkan kuantitas"><Ranking data={data.terlaris} /></Panel>
      <Panel title="Produk dengan penjualan terendah"><Ranking data={data.terendah} /></Panel>
    </div>
    <Panel title="Kontribusi omzet per kelompok produk"><Contribution data={data.kelompok} /></Panel>
  </>;
}

function InventoryReport({ data }) {
  const [status, setStatus] = useState('');
  const count = Object.keys(stockColors).map((nama) => ({ nama, nilai: data.stok.filter((row) => row.status === nama).length }));
  const selected = status ? data.stok.filter((row) => row.status === status) : data.stok;
  return <>
    <div className="report-grid">
      <Panel title="Jumlah produk per status stok" note={data.snapshot ? `Snapshot ${dateLabel(data.snapshot)}` : undefined}>
        <Ranking data={data.stok.length ? count.filter((row) => row.nilai > 0) : []} onSelect={setStatus} active={status} />
      </Panel>
      <Panel title="Rincian stok per produk" note={status || 'Semua status'}>
        <Table label="Rincian stok per produk" data={selected} columns={[
          ['nama', 'Produk', (_, row) => product(row)], ['status', 'Status'], ['stok', 'Stok snapshot', quantity],
        ]} />
      </Panel>
    </div>
    <Panel title="Kandidat produk slow-moving"><StockScatter end={data.akhir_periode} data={data.slow_moving} /></Panel>
  </>;
}

function SupplierReport({ data }) {
  return <>
    <Metrics items={[
      ['Jumlah Supplier', quantity(data.total.supplier)], ['Total Nilai Retur', currency(data.total.nilai_retur)],
    ]} />
    <div className="report-grid">
      <Panel title="Jumlah produk per supplier"><Ranking data={data.produk} /></Panel>
      <Panel title="Nilai retur per supplier"><Ranking data={data.retur} format={currency} /></Panel>
    </div>
  </>;
}

function ReturnReport({ data }) {
  return <>
    <Metrics items={[
      ['Total Nilai Retur', currency(data.total.nilai_retur)], ['Total Unit Retur', quantity(data.total.unit_retur)],
    ]} />
    <Panel title="Tren nilai retur bulanan"><MonthlyChart data={data.tren} field="nilai" /></Panel>
  </>;
}

const views = { penjualan: SalesReport, produk: ProductReport, persediaan: InventoryReport, supplier: SupplierReport, retur: ReturnReport };

function ReportPage({ page }) {
  const [filters, setFilters] = useState({});
  const [revision, refresh] = useState(0);
  const [supplierOptions, setSupplierOptions] = useState([]);
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  const invalidDates = Boolean(filters.awal && filters.akhir && filters.awal > filters.akhir);
  const state = useRead(`/dashboard/${page}?${params}`, !invalidDates, revision);
  const View = views[page];
  const hasFilters = page === 'penjualan' || page === 'retur';
  const suppliers = state.data?.supplier ?? supplierOptions;

  function change(name, value) {
    if (state.data?.supplier) setSupplierOptions(state.data.supplier);
    setFilters((current) => ({ ...current, [name]: value }));
  }

  return <>
    <div className="report-controls">
      {hasFilters && <div className="report-filters">
        <label>Tanggal awal<input type="date" value={filters.awal || ''} onChange={(event) => change('awal', event.target.value)} /></label>
        <label>Tanggal akhir<input type="date" value={filters.akhir || ''} onChange={(event) => change('akhir', event.target.value)} /></label>
        {page === 'penjualan' && <label>Status transaksi<select value={filters.status || ''} onChange={(event) => change('status', event.target.value)}>
          <option value="">Semua status</option><option>OPEN</option><option>CLOSED</option>
        </select></label>}
        {page === 'retur' && <label>Supplier<select value={filters.supplier || ''} onChange={(event) => change('supplier', event.target.value)}>
          <option value="">Semua supplier</option>{suppliers.map((name) => <option key={name} value={name}>{name}</option>)}
        </select></label>}
        {params.size > 0 && <button type="button" className="text-button" onClick={() => setFilters({})}>Hapus filter</button>}
      </div>}
      <button className="secondary" type="button" onClick={() => { if (state.data?.supplier) setSupplierOptions(state.data.supplier); refresh((value) => value + 1); }}>Perbarui data</button>
    </div>
    {invalidDates ? <p className="error" role="alert">Tanggal awal harus lebih kecil atau sama dengan tanggal akhir.</p>
      : <><LoadState state={state} />{state.data && <View data={state.data} />}</>}
  </>;
}

export default function DashboardPage({ reportUrl }) {
  const [page, setPage] = useState('penjualan');
  return <>
    <header className="heading dashboard-heading"><div><h1>Dashboard HomeMeals</h1><p>Analisis operasional dari data warehouse HomeMeals.</p></div>
      {reportUrl && <a className="secondary" href={reportUrl} target="_blank" rel="noopener noreferrer">Buka Power BI ↗</a>}
    </header>
    <nav className="report-nav" aria-label="Halaman dashboard">
      {Object.entries(pages).map(([key, label]) => <button type="button" key={key} aria-current={page === key ? 'page' : undefined} onClick={() => setPage(key)}>{label}</button>)}
    </nav>
    <ReportPage key={page} page={page} />
  </>;
}
