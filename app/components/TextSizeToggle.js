'use client';

import { useEffect, useState } from 'react';

const sizes = [
  ['A', 18],
  ['A+', 20],
  ['A++', 22],
];

export default function TextSizeToggle() {
  const [size, setSize] = useState('A');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('homemeals-text-size');
      if (saved && sizes.some(([label]) => label === saved)) setSize(saved);
    } catch {}
  }, []);

  useEffect(() => {
    const selected = sizes.find(([label]) => label === size);
    document.documentElement.style.setProperty('--font-size', `${selected?.[1] || 16}px`);
  }, [size]);

  function choose(label) {
    setSize(label);
    try { localStorage.setItem('homemeals-text-size', label); } catch {}
  }

  return <div className="text-tools" aria-label="Ukuran teks">
    {sizes.map(([label]) => <button type="button" className="text-tool" key={label} aria-pressed={size === label} onClick={() => choose(label)}>{label}</button>)}
  </div>;
}
