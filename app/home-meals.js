'use client';

import { useRef, useState } from 'react';
import DashboardPage from './dashboard';
import { LoadState, Metrics, number, request, useRead } from './ui';

const dateTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' });
const labels = { impor: 'Impor Data', riwayat: 'Riwayat Impor', dashboard: 'Dashboard' };

function Result({ result, expanded = false }) {
  return <section className="panel result">
    <div className="panel-title"><h2>Hasil impor</h2><span>{result.nama_file}</span></div>
    <Metrics items={[
      ['Baris dibaca', number.format(result.dibaca)],
      ['Baris dimuat', number.format(result.dimuat)],
      ['Sudah ada', number.format(result.sudah_ada)],
      ['Perlu ditinjau', number.format(result.perlu_ditinjau)],
    ]} />
    {result.rincian?.length > 0 && <details open={expanded}>
      <summary>Rincian baris perlu ditinjau</summary>
      <div className="table-scroll"><table><thead><tr><th>Baris data impor</th><th>Alasan</th></tr></thead>
        <tbody>{result.rincian.map((row) => <tr key={row.baris}><td>{row.baris}</td><td>{row.alasan}</td></tr>)}</tbody>
      </table></div>
      {!expanded && result.perlu_ditinjau > result.rincian.length && <p className="muted">Rincian selengkapnya tersedia di Riwayat Impor.</p>}
    </details>}
  </section>;
}

function ImportPage({ onDone }) {
  const input = useRef(null);
  const inFlight = useRef(false);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [dragging, setDragging] = useState(false);

  function choose(selected) {
    if (inFlight.current || !selected) return;
    setFile(null);
    setResult(null);
    setError('');
    if (!/\.(dbf|csv)$/i.test(selected.name)) return setError('Pilih file penjualan berformat DBF atau CSV.');
    if (selected.size > 25 * 1024 * 1024) return setError('Ukuran file maksimal 25 MiB.');
    setFile(selected);
  }

  async function submit(event) {
    event.preventDefault();
    if (!file || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const body = new FormData();
      body.append('file', file);
      const data = await request('/impor/penjualan', {
        method: 'POST', body, headers: { 'X-HomeMeals-Client': 'web' },
      });
      setResult(data);
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  return <>
    <header className="heading"><h1>Impor data penjualan</h1><p>Unggah file DBF atau CSV dari sistem kasir untuk memperbarui data HomeMeals.</p></header>
    <div className="import-grid">
      <form className="panel" onSubmit={submit}>
        <div className="panel-title"><h2>File penjualan</h2><span className="tag">DBF · CSV</span></div>
        <input ref={input} hidden type="file" accept=".dbf,.csv,text/csv" aria-label="File DBF atau CSV penjualan" disabled={busy} onChange={(event) => { choose(event.target.files[0]); event.target.value = ''; }} />
        <button type="button" className={`drop-zone${dragging ? ' active' : ''}`} disabled={busy}
          onClick={() => input.current.click()}
          onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files[0]); }}>
          <span className="upload-icon" aria-hidden="true">↑</span>
          <strong>{file ? file.name : 'Pilih atau taruh file di sini'}</strong>
          <span>{file ? `${number.format(Math.ceil(file.size / 1024))} KiB · Klik untuk ganti file` : 'DBF atau CSV · Maksimal 25 MiB'}</span>
        </button>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions"><button className="primary" disabled={!file || busy}>{busy ? 'Memproses impor…' : 'Impor ke Database'}</button></div>
      </form>
      <aside className="panel guide">
        <h2>Format yang diterima</h2>
        <p className="muted">Gunakan DBF penjualan seperti pos.dbf atau CSV UTF-8 dengan kolom berikut.</p>
        <div className="tokens">{['NO_TRANS', 'TANGGAL', 'BARCODE', 'QTTY', 'HJUAL', 'HBELI', 'SUBTOTAL', 'TRANS_STAT'].map((name) => <code key={name}>{name}</code>)}</div>
        <hr />
        <p className="muted">Baris yang sudah ada dilewati. Konflik dan barcode yang belum terdaftar bisa diperiksa di riwayat impor.</p>
      </aside>
    </div>
    {result && <Result result={result} />}
  </>;
}

function HistoryPage() {
  const [selected, select] = useState(null);
  const list = useRead('/impor', true);
  const detail = useRead(`/impor/${selected}`, selected !== null);
  return <>
    <header className="heading"><h1>Riwayat impor</h1><p>Periksa hasil unggahan dan baris yang perlu ditinjau.</p></header>
    <section className="panel">
      <LoadState state={list} />
      {list.data?.length === 0 && <p className="muted">Belum ada riwayat impor.</p>}
      {list.data?.length > 0 && <div className="table-scroll"><table>
        <thead><tr><th>Nama file</th><th>Waktu · WIB</th><th>Dibaca</th><th>Dimuat</th><th>Sudah ada</th><th>Ditinjau</th></tr></thead>
        <tbody>{list.data.map((row) => <tr key={row.id}>
          <td><button type="button" className="text-button" onClick={() => select(row.id)}>{row.nama_file}</button></td>
          <td>{dateTime.format(new Date(row.waktu_impor))}</td><td>{number.format(row.dibaca)}</td>
          <td>{number.format(row.dimuat)}</td><td>{number.format(row.sudah_ada)}</td><td>{number.format(row.perlu_ditinjau)}</td>
        </tr>)}</tbody>
      </table></div>}
    </section>
    {selected !== null && <LoadState state={detail} />}
    {selected !== null && detail.data?.id === selected && <Result result={detail.data} expanded />}
  </>;
}

export default function HomeMeals({ reportUrl }) {
  const [page, setPage] = useState('impor');
  const [historyVersion, bumpHistory] = useState(0);
  return <div className={`shell${page === 'dashboard' ? ' dashboard-shell' : ''}`}>
    <aside className="sidebar">
      <a className="brand" href="/" aria-label="Beranda HomeMeals BI"><span className="brand-mark" aria-hidden="true">H</span><span>HomeMeals<small>Business Intelligence</small></span></a>
      <nav aria-label="Menu utama">
        {Object.entries(labels).map(([key, label], i) => <button type="button" key={key} aria-current={page === key ? 'page' : undefined} onClick={() => setPage(key)}>
          <span aria-hidden="true">{['↑', '≡', '▦'][i]}</span>{label}
        </button>)}
      </nav>
    </aside>
    <main className="main">
      <div className="workspace">
        <div hidden={page !== 'impor'}><ImportPage onDone={() => bumpHistory((value) => value + 1)} /></div>
        {page === 'riwayat' && <HistoryPage key={historyVersion} />}
        {page === 'dashboard' && <DashboardPage reportUrl={reportUrl} />}
      </div>
    </main>
  </div>;
}
