import { CONFIG } from './config';

export const DEFAULT_TRANSACTION_STATUS = CONFIG.STATUS_OPEN_DEFAULT ? 'ALL' : 'CLOSED';

const VALID_STATUSES = ['ALL', 'OPEN', 'CLOSED'];

export function getTransactionStatus(searchParams) {
  const status = searchParams.get('status');
  if (VALID_STATUSES.includes(status)) return status;

  const legacyOpen = searchParams.get('open');
  if (legacyOpen !== null) return legacyOpen === 'true' ? 'ALL' : 'CLOSED';

  return DEFAULT_TRANSACTION_STATUS;
}
