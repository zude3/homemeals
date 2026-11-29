'use client';

export default function PeriodButtons({ value, onChange, includeAll = false }) {
  const items = [
    ...(includeAll ? [['all', 'Semua']] : []),
    ['year', 'Tahun ini'],
    ['quarter', '3 Bulan'],
    ['month', 'Bulan ini'],
  ];
  return <div className="period-buttons" aria-label="Periode ringkasan">
    {items.map(([key, label]) => <button type="button" key={key} className={`period-button${value === key ? ' active' : ''}`} aria-pressed={value === key} onClick={() => onChange(key)}>{label}</button>)}
  </div>;
}
