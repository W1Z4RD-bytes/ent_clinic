// Report maths with no database code, so the server and the browser
// preview can share it. Takes plain visit, surgery and expense records.
import { CURRENCIES, PAY_METHODS, round2, zeroTotals } from './money.js';

export const EXPENSE_CATEGORY_ORDER = ['rent', 'utilities', 'supplies', 'equipment', 'maintenance', 'transport', 'fees', 'other'];
const add = (totals, currency, amount) => { totals[currency] = round2(totals[currency] + (Number(amount) || 0)); };
export const shift = (day, by) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + by); return d.toISOString().slice(0, 10); };
export const daysIn = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1;

export function computeReport({
  from, to, finance, visits, visitPays, surgeryPays, visitAid, surgeryAid, surgeries, expenses,
  visitWaivers = [], surgeryWaivers = [],
}) {
  // ---- Patients ----
  const perDay = Object.fromEntries(Array.from({ length: daysIn(from, to) }, (_, i) => [shift(from, i), 0]));
  const byReason = {};
  for (const v of visits) {
    perDay[v.day] = (perDay[v.day] || 0) + 1;
    byReason[v.reason] = (byReason[v.reason] || 0) + 1;
  }
  const uniquePatients = new Set(visits.map((v) => String(v.patient))).size;
  const newPatients = visits.filter((v) => v.isNewPatient).length;
  const withAid = visits.filter((v) => v.medicalAid?.name && v.medicalAid.claimAmount > 0).length;

  // ---- Money in (by the day it was received) ----
  const moneyIn = Object.fromEntries([...PAY_METHODS, 'medical_aid'].map((m) => [m, zeroTotals()]));
  const fromSurgeries = zeroTotals();
  for (const doc of [...visitPays, ...surgeryPays]) {
    for (const p of doc.payments) {
      if (p.day < from || p.day > to) continue;
      add(moneyIn[p.method], doc.currency, p.amount);
    }
  }
  for (const doc of surgeryPays) for (const p of doc.payments) if (p.day >= from && p.day <= to) add(fromSurgeries, doc.currency, p.amount);
  for (const doc of [...visitAid, ...surgeryAid]) add(moneyIn.medical_aid, doc.currency, doc.medicalAid.amountReceived);
  for (const doc of surgeryAid) add(fromSurgeries, doc.currency, doc.medicalAid.amountReceived);
  const totalIn = zeroTotals();
  for (const byCur of Object.values(moneyIn)) for (const c of CURRENCIES) add(totalIn, c, byCur[c]);

  // ---- Waived in the period (by the day it was agreed; not money in) ----
  const waived = zeroTotals();
  const waivedList = [];
  for (const [kind, docs] of [['visit', visitWaivers], ['surgery', surgeryWaivers]]) {
    for (const doc of docs) {
      for (const w of doc.waivers || []) {
        if (w.day < from || w.day > to) continue;
        add(waived, doc.currency, w.amount);
        waivedList.push({
          day: w.day, kind, patient: doc.patient?.name, what: kind === 'surgery' ? doc.procedure : doc.reason,
          amount: w.amount, currency: doc.currency, reason: w.reason,
        });
      }
    }
  }
  waivedList.sort((a, b) => a.day.localeCompare(b.day));

  // ---- Billed in the period (visits seen + surgeries done) ----
  const done = surgeries.filter((s) => (s.status || 'done') === 'done');
  const billed = zeroTotals();
  for (const v of visits) add(billed, v.currency, v.fee);
  for (const s of done) add(billed, s.currency, s.fee);

  // ---- Medical aids: claims made for this period's visits and surgeries ----
  const aids = {};
  for (const doc of [...visits, ...done]) {
    const a = doc.medicalAid;
    if (!(a?.name && a.claimAmount > 0)) continue;
    const row = (aids[`${a.name}|${doc.currency}`] ||= {
      name: a.name, currency: doc.currency, claims: 0, claimed: 0, received: 0, rejected: 0, outstanding: 0,
    });
    row.claims += 1;
    row.claimed = round2(row.claimed + a.claimAmount);
    row.received = round2(row.received + (a.amountReceived || 0));
    if (a.status === 'rejected') row.rejected += 1;
    else row.outstanding = round2(row.outstanding + Math.max(0, a.claimAmount - (a.amountReceived || 0)));
  }

  // ---- Surgeries ----
  const surgeryList = surgeries.map((s) => ({
    _id: s._id, day: s.day, procedure: s.procedure, patient: s.patient?.name, hospital: s.hospital,
    status: s.status || 'done', currency: s.currency, fee: s.fee,
  })).sort((a, b) => a.day.localeCompare(b.day));

  const report = {
    from, to,
    patients: {
      visits: visits.length, uniquePatients, newPatients, returning: visits.length - newPatients, withAid,
      perDay, byReason,
    },
    surgeries: {
      done: done.length,
      booked: surgeries.filter((s) => s.status === 'booked').length,
      cancelled: surgeries.filter((s) => s.status === 'cancelled').length,
      list: surgeryList,
    },
    moneyIn, totalIn, fromSurgeries, billed, waived, waivedList,
    medicalAids: Object.values(aids).sort((a, b) => b.claimed - a.claimed),
  };

  if (finance) {
    const byCategory = {};
    const out = { expense: zeroTotals(), drawing: zeroTotals(), salary: zeroTotals() };
    const salaries = [];
    for (const e of expenses) {
      add(out[e.kind], e.currency, e.amount);
      if (e.kind === 'expense') add((byCategory[e.category] ||= zeroTotals()), e.currency, e.amount);
      if (e.kind === 'salary') salaries.push({ day: e.day, to: e.description, amount: e.amount, currency: e.currency, method: e.method });
    }
    const profit = zeroTotals();
    for (const c of CURRENCIES) profit[c] = round2(totalIn[c] - out.expense[c] - out.salary[c]);
    const afterDrawings = zeroTotals();
    for (const c of CURRENCIES) afterDrawings[c] = round2(profit[c] - out.drawing[c]);
    report.moneyOut = {
      byCategory: EXPENSE_CATEGORY_ORDER.filter((k) => byCategory[k]).map((k) => ({ category: k, ...byCategory[k] })),
      expenses: out.expense, drawings: out.drawing, salaries: out.salary, salaryList: salaries,
    };
    report.profit = profit;
    report.afterDrawings = afterDrawings;
  }
  return report;
}

// ---- Who owes ----
export const AGE_BUCKETS = [['0-30', 30], ['31-60', 60], ['60+', Infinity]];
export const bucketFor = (age) => AGE_BUCKETS.find(([, max]) => age <= max)[0];

// rows: presented visits/surgeries (with kind, day, currency, money) that still owe.
export function computeOwing(rows, asOf) {
  const list = rows.map((r) => {
    const ageDays = Math.max(0, daysIn(r.day, asOf) - 1);
    return { ...r, ageDays, ageBucket: bucketFor(ageDays) };
  }).sort((a, b) => a.day.localeCompare(b.day));

  const empty = () => Object.fromEntries(AGE_BUCKETS.map(([b]) => [b, zeroTotals()]));
  const totals = { patients: empty(), medicalAid: empty(), patientsAll: zeroTotals(), medicalAidAll: zeroTotals() };
  for (const r of list) {
    add(totals.patients[r.ageBucket], r.currency, r.money.patientOwes);
    add(totals.medicalAid[r.ageBucket], r.currency, r.money.aidOutstanding);
    add(totals.patientsAll, r.currency, r.money.patientOwes);
    add(totals.medicalAidAll, r.currency, r.money.aidOutstanding);
  }
  return { asOf, rows: list, totals, currencies: CURRENCIES };
}
