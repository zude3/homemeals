export default function EmptyState({
  title = 'Belum ada data',
  description = 'Data untuk halaman ini belum tersedia.',
}) {
  return <div className="empty-state card"><div><strong>{title}</strong><p>{description}</p></div></div>;
}
