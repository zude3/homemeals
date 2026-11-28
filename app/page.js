import HomeMeals from './home-meals';

export const dynamic = 'force-dynamic';

export default function Page() {
  let reportUrl = '';
  try {
    const url = new URL(process.env.POWER_BI_REPORT_URL || '');
    if (url.origin === 'https://app.powerbi.com' && /\/(reports|links)\//i.test(url.pathname)) {
      reportUrl = url.href;
    }
  } catch {
    // No report link was configured.
  }
  return <HomeMeals reportUrl={reportUrl} />;
}
