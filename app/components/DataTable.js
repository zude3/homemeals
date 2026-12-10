export default function DataTable({ columns = [], data = [], label = 'Tabel data', getRowKey }) {
  if (!data.length) return <p className="muted">Tidak ada data.</p>;
  return <div className="table-scroll" role="region" aria-label={label} tabIndex={0}>
    <table><thead><tr>{columns.map((column) => <th key={column.key} scope="col">{column.label}</th>)}</tr></thead>
      <tbody>{data.map((row, index) => <tr key={getRowKey ? getRowKey(row, index) : row.id || row.barcode || row.bulan || index}>
        {columns.map((column) => <td key={column.key}>{column.format ? column.format(row[column.key], row) : (row[column.key] ?? '—')}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}
