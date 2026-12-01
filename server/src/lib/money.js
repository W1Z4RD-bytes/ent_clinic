// Shared money and date helpers for the clinic records.
// USD and ZiG are always kept separate; nothing is converted.
export const CURRENCIES = ['USD', 'ZiG'];
export const PAY_METHODS = ['cash', 'ecocash', 'bank', 'swipe'];
export const CLAIM_STATUSES = ['not_claimed', 'submitted', 'paid', 'part_paid', 'rejected'];

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (v) => typeof v === 'string' && DAY_RE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const money = {
  type: Number, min: 0, max: 100_000_000, set: round2,
};

// { USD: 0, ZiG: 0 }
export const zeroTotals = () => Object.fromEntries(CURRENCIES.map((c) => [c, 0]));
