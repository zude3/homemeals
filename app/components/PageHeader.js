export default function PageHeader({ title, description, children }) {
  return <header className="page-header">
    <div className="page-header-copy"><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {children && <div className="page-header-actions">{children}</div>}
  </header>;
}
