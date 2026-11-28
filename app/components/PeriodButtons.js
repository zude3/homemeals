'use client';

export default function PeriodButtons({ value, onChange, includeAll = false }) {
  const items = [
    ...(includeAll ? [['all', 'Semua']] : []),
    ['month', 'Bulan ini'],
    ['quarter', '3 bulan'],
    ['year', 'Tahun ini'],
  ];
  return <div className="period-buttons" aria-label="Periode ringkasan">
    {items.map(([key, label]) => <button type="button" key={key} className={`period-button${value === key ? ' active' : ''}`} aria-pressed={value === key} onClick={() => onChange(key)}>{label}</button>)}
  </div>;
}
