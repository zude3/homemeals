export default function Metrics({ items }) {
  return <div className="kpi-grid">
    {items.map(([name, value]) => <section className="kpi-card card" key={name}>
      <h2>{name}</h2><strong>{value}</strong>
    </section>)}
  </div>;
}
