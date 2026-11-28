'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import TextSizeToggle from './TextSizeToggle';

const items = [
  ['penjualan', 'Penjualan', '▥'],
  ['produk', 'Produk', '▱'],
  ['persediaan', 'Persediaan', '▧'],
  ['pemasok', 'Pemasok', '▤'],
  ['retur', 'Barang Dikembalikan', '↶'],
];

export default function TopNav() {
  const pathname = usePathname();
  return (
    <header className="topnav-wrap">
      <div className="topnav">
        <Link className="brand" href="/" aria-label="Beranda HomeMeals BI">HomeMeals</Link>
        <nav className="topnav-menu" aria-label="Menu utama">
          {items.map(([slug, label, icon]) => {
            const active = pathname === `/${slug}` || pathname?.startsWith(`/${slug}/`);
            return <Link key={slug} className="nav-pill" href={`/${slug}`} aria-current={active ? 'page' : undefined}>
              <span className="nav-icon" aria-hidden="true">{icon}</span>{label}
            </Link>;
          })}
        </nav>
        <Link className="update-link" href="/impor">Perbarui Data</Link>
        <TextSizeToggle />
      </div>
    </header>
  );
}
