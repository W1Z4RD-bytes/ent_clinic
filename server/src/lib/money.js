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

const sum = (list) => round2(list.reduce((t, x) => t + (Number(x.amount) || 0), 0));

// True when payments and waivers together come to more than the patient's share.
export const overCovered = (m) => round2(m.patientPaid + m.patientWaived) > m.patientShare;

// What the patient and the medical aid each still owe.
export function accountMoney(a) {
  const aid = a.medicalAid || {};
  const hasAid = Boolean(aid.name) && aid.claimAmount > 0;
  const aidCovers = hasAid && aid.status !== 'rejected' ? aid.claimAmount : 0;
  const patientShare = round2(Math.max(0, (a.fee || 0) - aidCovers));
  const patientPaid = sum(a.payments || []);
  // Amounts the clinic agreed not to collect from the patient.
  const patientWaived = sum(a.waivers || []);
  const aidOutstanding = !hasAid ? 0
    : ['not_claimed', 'submitted'].includes(aid.status) ? aid.claimAmount
      : aid.status === 'part_paid' ? round2(Math.max(0, aid.claimAmount - aid.amountReceived)) : 0;
  return {
    patientShare,
    patientPaid,
    patientWaived,
    patientOwes: round2(Math.max(0, patientShare - patientPaid - patientWaived)),
    aidOutstanding,
  };
}

