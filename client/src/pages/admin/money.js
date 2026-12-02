// Labels and formatting shared by the register screens.
export const CURRENCIES = ['USD', 'ZiG'];

export const PAY_METHODS = { cash: 'Cash', ecocash: 'EcoCash', bank: 'Bank transfer', swipe: 'Card swipe' };

export const CLAIM_STATUSES = {
  not_claimed: 'Not claimed yet',
  submitted: 'Claim submitted',
  paid: 'Paid by aid',
  part_paid: 'Part paid by aid',
  rejected: 'Rejected',
};

export const VISIT_REASONS = { consultation: 'Consultation', review: 'Review', procedure: 'Procedure', other: 'Other' };

export const EXPENSE_KINDS = { expense: 'Expense', drawing: 'Cash drawing', salary: 'Salary' };

export const EXPENSE_CATEGORIES = {
  rent: 'Rent', utilities: 'Utilities (power, water, internet)', supplies: 'Medical supplies', equipment: 'Equipment',
  maintenance: 'Repairs and maintenance', transport: 'Transport', fees: 'Bank and other fees', other: 'Other',
};

const fmtNumber = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmt = (amount, currency) => `${currency} ${fmtNumber.format(Number(amount) || 0)}`;

// The clinic's day in Harare, as YYYY-MM-DD.
export function todayHarare() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Harare', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date());
}

export function shiftDay(day, by) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}

export function longDay(day) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// "USD 20.00 · ZiG 500.00", leaving out currencies with nothing in them.
export function bothCurrencies(totals, { showZero = false } = {}) {
  const parts = CURRENCIES.filter((c) => showZero || totals?.[c]).map((c) => fmt(totals[c], c));
  return parts.length ? parts.join(' · ') : '–';
}
