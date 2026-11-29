export default function RankedList({ items = [], format = (value) => value, getName = (row) => row.nama }) {
  if (!items.length) return <p className="muted">Tidak ada data.</p>;
  const peak = Math.max(1, ...items.map((row) => Math.abs(Number(row.nilai || 0))));
  return <div className="ranked-list">
    {items.map((row, index) => <div className="ranked-row" key={row.barcode || row.nama || index}>
      <span>{getName(row)}</span><strong>{format(row.nilai)}</strong>
      <span className="ranked-track" aria-hidden="true"><i style={{ width: `${Math.abs(Number(row.nilai || 0)) / peak * 100}%` }} /></span>
    </div>)}
  </div>;
}
