export default function InfoBox({ tone = 'info', title, children }) {
  return <aside className={`info-box ${tone}`} role="note">
    <div><strong>{title}</strong>{children && <p>{children}</p>}</div>
  </aside>;
}
