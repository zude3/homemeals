export const number = new Intl.NumberFormat('id-ID');
export const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 2,
});

export const dateTime = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Jakarta',
});

export const month = new Intl.DateTimeFormat('id-ID', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
});

export const monthYear = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export const monthYearShort = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: '2-digit',
  timeZone: 'UTC',
});

export const date = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'long',
  timeZone: 'UTC',
});

export const compact = new Intl.NumberFormat('id-ID', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

export const percent = new Intl.NumberFormat('id-ID', {
  style: 'percent',
  maximumFractionDigits: 2,
});

export const currency = (value) => value == null ? '—' : rupiah.format(value);
export const currencyWhole = (value) => value == null ? '—' : new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
}).format(value);
export const quantity = (value) => value == null ? '—' : number.format(value);
