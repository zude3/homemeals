'use client';

import { useId, useState } from 'react';
import { COPY } from '../lib/copy';

export default function FilterPanel({
  openLabel = 'Filter lainnya',
  productOptions = [],
  supplierOptions = [],
  productValue = '',
  supplierValue = '',
  statusValue,
  periodMonth = '',
  periodMin = '',
  periodMax = '',
  periodNote = '',
  showPeriodPicker = false,
  supplierNote = '',
  open = false,
  onOpenChange,
  onApply,
  onReset,
}) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(open);
  const expanded = onOpenChange ? open : isOpen;

  function toggle() {
    if (onOpenChange) onOpenChange(!open);
    else setIsOpen((value) => !value);
  }

  return <section className="filter-panel">
    <button type="button" className="filter-button" aria-expanded={expanded} aria-controls={id} onClick={toggle}>
      <svg className="filter-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M4 6h16M4 12h16M4 18h16" />
        <path d="M8 4v4M15 10v4M10 16v4" />
      </svg>
      <span>{openLabel}</span>
      <svg className="filter-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>
    {expanded && <form id={id} className="filter-panel-body" onSubmit={(event) => { event.preventDefault(); onApply?.(new FormData(event.currentTarget)); }}>
      {productOptions.length > 0 && <label>Produk<select name="produk" defaultValue={productValue}><option value="">Semua produk</option>{productOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>}
      {supplierOptions.length > 0 && <label>Pemasok<select name="pemasok" defaultValue={supplierValue}><option value="">Semua pemasok</option>{supplierOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>}
      {statusValue && <label>Status transaksi<select name="status" defaultValue={statusValue}>
        <option value="ALL">Semua</option>
        <option value="OPEN">Open</option>
        <option value="CLOSED">Close</option>
      </select></label>}
      {showPeriodPicker && <label htmlFor={`${id}-bulan`}>{COPY.filterMonthLabel}
        <input key={periodMonth} id={`${id}-bulan`} name="bulan" type="month" defaultValue={periodMonth} min={periodMin || undefined} max={periodMax || undefined} />
      </label>}
      {periodNote && <p className="filter-note">{periodNote}</p>}
      {supplierNote && <p className="filter-note">{supplierNote}</p>}
      <div className="filter-actions">
        <button type="button" className="secondary" onClick={onReset}>Atur ulang</button>
        <button type="submit" className="primary">Terapkan</button>
      </div>
    </form>}
  </section>;
}
