import StatusBadge from './StatusBadge';

export default function KpiCard({ title, value, note, trend }) {
  return <section className="kpi-card card">
    <h2><span className="mini-bars" aria-hidden="true"><i /><i /><i /><i /></span>{title}</h2>
    <strong>{value}</strong>
    {note && <p>{note}</p>}
    {trend && <StatusBadge status={trend.status}>{trend.text}</StatusBadge>}
  </section>;
}
