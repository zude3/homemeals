export default function ChartCard({ title, description, children, action }) {
  return <section className="chart-card card">
    <div className="chart-card-header">
      <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
      {action}
    </div>
    {children}
  </section>;
}
