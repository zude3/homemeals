import './globals.css';
import TopNav from './components/TopNav';

export const metadata = { title: 'HomeMeals BI', description: 'Impor dan analisis data penjualan HomeMeals' };

export default function Layout({ children }) {
  return <html lang="id"><body>
    <TopNav />
    {children}
    <footer className="app-footer">Data diperbarui dari data penjualan dan stok yang tersimpan di HomeMeals.</footer>
  </body></html>;
}
