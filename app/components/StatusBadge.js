export default function StatusBadge({ status = 'info', children }) {
  const icons = { success: '✓', warning: '⚠', danger: '×', info: 'i' };
  return <span className={`status-badge ${status}`}><span aria-hidden="true">{icons[status] || icons.info}</span><span>{children}</span></span>;
}
