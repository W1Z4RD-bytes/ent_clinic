// Staff preview: the whole staff side running in the browser with made-up
// sample data, so it can be tried without a server or database.
// Used only by `npm run build:staff-demo`. It follows the same rules as the
// server routes and shares the money, permission and report maths with them.
import { CURRENCIES, PAY_METHODS, CLAIM_STATUSES, isDay, round2, zeroTotals, accountMoney, overCovered } from '../../server/src/lib/money.js';
import { permissionsFor, can, canChange, dayOf, ROLES } from '../../server/src/lib/permissions.js';
import { computeReport, computeOwing, shift, daysIn } from '../../server/src/lib/reportMath.js';

const STORE = 'ent-staff-preview-v3';
const STAFF_PATH = /^\/(auth|users|appointments|referrals|patients|medical-aids|register|visits|expenses|surgeries|owing|reports)(\/|$)/;
const VISIT_REASONS = ['consultation', 'review', 'procedure', 'other'];
const EXPENSE_KINDS = ['expense', 'drawing', 'salary'];
const EXPENSE_CATEGORIES = ['rent', 'utilities', 'supplies', 'equipment', 'maintenance', 'transport', 'fees', 'other'];
const SURGERY_STATUSES = ['booked', 'done', 'cancelled'];
const KIND_PERMISSION = { expense: 'expenses.record', drawing: 'drawings.record', salary: 'salaries.manage' };
const PATIENT_FIELDS = ['name', 'fileNumber', 'phone', 'medicalAidName', 'medicalAidNumber', 'medicalAidSuffix'];
const TEXT_FIELDS = ['procedure', 'hospital', 'surgeon', 'notes', 'time', 'authNumber'];
const BOOKING_FIELDS = ['hospital', 'surgeon', 'time', 'authNumber', 'notes'];

export const DEMO_ACCOUNTS = [
  { username: 'takudzwa', password: 'manager123', name: 'Takudzwa', role: 'manager' },
  { username: 'rita', password: 'reception123', name: 'Rita Moyo', role: 'receptionist' },
  { username: 'drbara', password: 'doctor123', name: 'Dr Bara', role: 'doctor' },
];

const today = () => dayOf(new Date());
let counter = 0;
const newId = () => (Date.now().toString(16) + (counter++).toString(16).padStart(4, '0') + Math.random().toString(16).slice(2, 8)).padEnd(24, '0').slice(0, 24);
const clone = (x) => JSON.parse(JSON.stringify(x));
const pick = (obj, keys) => Object.fromEntries(
  keys.filter((k) => obj?.[k] !== undefined).map((k) => [k, typeof obj[k] === 'string' ? obj[k].trim() : obj[k]])
);
const at = (day, hour = 9) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00+02:00`).toISOString();

class DemoError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (message, status = 400) => { throw new DemoError(status, message); };

// ---- Sample data ----
function seed() {
  const t = today();
  const users = DEMO_ACCOUNTS.map((a) => ({
    _id: newId(), name: a.name, username: a.username, role: a.role, password: a.password,
    active: true, mustChangePassword: false, createdAt: at(shift(t, -120)), lastLoginAt: at(shift(t, -1), 8),
  }));
  const [manager, reception, doctor] = users;

  const aids = ['CIMAS', 'PSMAS', 'First Mutual Health', 'Alliance Health'];
  const people = [
    ['Tendai Chikore', '0772 111 201', 0, '1045522', '00'],
    ['Nyasha Dube', '0773 220 114', 1, '880213', '01'],
    ['Rudo Mhlanga', '0712 334 908', null],
    ['Farai Ncube', '0783 410 552', 2, 'FM55120', '00'],
    ['Chipo Banda', '0774 902 331', 0, '1099841', '02'],
    ['Tatenda Moyo', '0719 556 107', null],
    ['Kudakwashe Sibanda', '0776 381 920', 3, 'AH20931', '00'],
    ['Rumbidzai Zhou', '0771 650 443', 1, '903377', '00'],
    ['Simba Mutasa', '0785 129 664', null],
    ['Ruvimbo Gumbo', '0772 870 215', 0, '1120456', '01'],
    ['Blessing Marufu', '0718 443 019', 2, 'FM61802', '00'],
    ['Anesu Chiweshe', '0777 301 528', null],
    ['Tafadzwa Nyathi', '0784 772 640', 0, '1133702', '00'],
    ['Memory Hove', '0773 905 816', 1, '915540', '03'],
  ];
  const patients = people.map(([name, phone, aid, num, suffix]) => ({
    _id: newId(), name, phone,
    ...(aid !== null && { medicalAidName: aids[aid], medicalAidNumber: num, medicalAidSuffix: suffix }),
    createdAt: at(shift(t, -60)),
  }));

  // A small repeatable random, so the sample looks the same every time.
  let s = 7;
  const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const choose = (list) => list[Math.floor(rand() * list.length)];

  const account = (fields) => ({
    _id: newId(), payments: [], waivers: [], medicalAid: { claimAmount: 0, status: 'not_claimed', amountReceived: 0 }, ...fields,
  });
  const pay = (day, method, amount, by) => ({ _id: newId(), day, method, amount: round2(amount), createdBy: by._id, createdAt: at(day, 10) });
  const aidFor = (p, claimAmount, status, receivedDay, amountReceived) => ({
    name: p.medicalAidName, memberNumber: p.medicalAidNumber, memberSuffix: p.medicalAidSuffix,
    claimAmount, status, amountReceived: amountReceived ?? (status === 'paid' ? claimAmount : 0),
    ...(receivedDay && { receivedDay }),
  });

  const visits = [];
  const seen = new Set();
  for (let back = 20; back >= 0; back -= 1) {
    const day = shift(t, -back);
    if (new Date(`${day}T12:00:00Z`).getUTCDay() === 0) continue; // closed on Sundays
    const count = back === 0 ? 3 : 3 + Math.floor(rand() * 4);
    for (let i = 0; i < count; i += 1) {
      const p = choose(patients);
      const reason = seen.has(p._id) ? choose(['review', 'review', 'consultation', 'procedure']) : choose(['consultation', 'consultation', 'procedure']);
      const zig = rand() < 0.2;
      const usd = reason === 'review' ? 30 : reason === 'procedure' ? 120 : 50;
      const fee = zig ? usd * 26 : usd;
      const by = rand() < 0.75 ? reception : manager;
      const v = account({
        day, patient: p._id, isNewPatient: !seen.has(p._id), reason, currency: zig ? 'ZiG' : 'USD', fee,
        createdBy: by._id, createdAt: at(day, 8 + i),
      });
      seen.add(p._id);
      if (p.medicalAidName && !zig) {
        const claim = round2(fee * 0.8);
        let status = back > 12 ? 'paid' : back > 3 ? 'submitted' : 'not_claimed';
        if (back > 12 && rand() < 0.15) status = 'rejected';
        if (back > 12 && rand() < 0.15) status = 'part_paid';
        const recv = status === 'paid' || status === 'part_paid' ? shift(day, 9) : undefined;
        v.medicalAid = aidFor(p, claim, status, recv && recv <= t ? recv : undefined, status === 'part_paid' ? round2(claim * 0.7) : undefined);
        if (!v.medicalAid.receivedDay && (status === 'paid' || status === 'part_paid')) v.medicalAid = aidFor(p, claim, 'submitted');
      }
      const owes = accountMoney(v).patientOwes;
      const r = rand();
      if (owes > 0 && r > 0.12) {
        const method = zig ? choose(['ecocash', 'swipe', 'cash']) : choose(['cash', 'cash', 'ecocash', 'swipe', 'bank']);
        const amount = r > 0.25 ? owes : round2(owes / 2);
        v.payments.push(pay(day, method, amount, by));
      }
      visits.push(v);
    }
  }

  const P = Object.fromEntries(patients.map((p) => [p.name.split(' ')[0], p]));
  const surgeries = [
    account({
      day: shift(t, -75), status: 'done', patient: P.Farai._id, procedure: 'Septoplasty', hospital: 'Westend Hospital',
      surgeon: 'Dr Bara', authNumber: 'FM-77120', currency: 'USD', fee: 1800,
      medicalAid: aidFor(P.Farai, 1400, 'paid', shift(t, -50)),
      payments: [pay(shift(t, -80), 'bank', 150, reception), pay(shift(t, -40), 'cash', 100, reception)],
      waivers: [{ _id: newId(), day: shift(t, -3), amount: 50, reason: 'Long-standing patient, hardship', createdBy: manager._id, createdAt: at(shift(t, -3), 12) }],
      createdBy: doctor._id, createdAt: at(shift(t, -82)),
    }),
    account({
      day: shift(t, -40), status: 'done', patient: P.Tendai._id, procedure: 'Tonsillectomy', hospital: 'Avenues Clinic',
      surgeon: 'Dr Bara', authNumber: 'CIM-58831', currency: 'USD', fee: 1200,
      medicalAid: aidFor(P.Tendai, 900, 'part_paid', shift(t, -14), 750),
      payments: [pay(shift(t, -45), 'ecocash', 100, reception), pay(shift(t, -20), 'cash', 80, reception)],
      createdBy: reception._id, createdAt: at(shift(t, -47)),
    }),
    account({
      day: shift(t, -5), status: 'done', patient: P.Nyasha._id, procedure: 'Grommet insertion', hospital: 'Westend Hospital',
      surgeon: 'Dr Bara', authNumber: 'PS-20419', currency: 'USD', fee: 950,
      medicalAid: aidFor(P.Nyasha, 760, 'submitted'),
      payments: [pay(shift(t, -9), 'swipe', 190, reception)],
      createdBy: reception._id, createdAt: at(shift(t, -10)),
    }),
    account({
      day: shift(t, -28), status: 'done', patient: P.Simba._id, procedure: 'Nasal polypectomy', hospital: 'Avenues Clinic',
      surgeon: 'Dr Bara', currency: 'ZiG', fee: 26000,
      payments: [pay(shift(t, -28), 'ecocash', 26000, reception)],
      createdBy: manager._id, createdAt: at(shift(t, -30)),
    }),
    account({
      day: shift(t, 3), status: 'booked', time: '08:00', patient: P.Chipo._id, procedure: 'Adenotonsillectomy',
      hospital: 'Westend Hospital', surgeon: 'Dr Bara', authNumber: 'CIM-60112', currency: 'USD', fee: 1500,
      medicalAid: aidFor(P.Chipo, 1150, 'not_claimed'),
      payments: [pay(shift(t, -2), 'cash', 200, reception)],
      createdBy: reception._id, createdAt: at(shift(t, -2)),
    }),
    account({
      day: shift(t, 3), status: 'booked', time: '11:30', patient: P.Rudo._id, procedure: 'Turbinate reduction',
      hospital: 'Westend Hospital', surgeon: 'Dr Bara', currency: 'USD', fee: 1100,
      createdBy: doctor._id, createdAt: at(shift(t, -4)),
    }),
    account({
      day: shift(t, 10), status: 'booked', time: '09:00', patient: P.Kudakwashe._id, procedure: 'Functional endoscopic sinus surgery',
      hospital: 'Avenues Clinic', surgeon: 'Dr Bara', notes: 'CT scan done. Bring films on the day.', currency: 'USD', fee: 2600,
      medicalAid: aidFor(P.Kudakwashe, 2000, 'not_claimed'),
      createdBy: doctor._id, createdAt: at(shift(t, -1)),
    }),
  ];

  const expenses = [];
  const ex = (back, kind, fields, by = manager) => {
    const day = shift(t, -back);
    expenses.push({ _id: newId(), day, kind, ...fields, createdBy: by._id, createdAt: at(day, 15) });
  };
  ex(30, 'expense', { category: 'rent', description: 'Rooms rent', amount: 800, currency: 'USD', method: 'bank' });
  ex(29, 'salary', { description: 'Rita Moyo', amount: 450, currency: 'USD', method: 'bank' });
  ex(25, 'expense', { category: 'utilities', description: 'ZESA tokens', amount: 1300, currency: 'ZiG', method: 'ecocash' }, reception);
  ex(18, 'drawing', { description: 'Dr Bara', amount: 300, currency: 'USD', method: 'cash' });
  ex(12, 'expense', { category: 'supplies', description: 'Gloves and swabs', amount: 65, currency: 'USD', method: 'cash' }, reception);
  ex(6, 'expense', { category: 'transport', description: 'Courier to medical aids', amount: 15, currency: 'USD', method: 'cash' }, reception);
  ex(3, 'expense', { category: 'maintenance', description: 'Aircon service', amount: 90, currency: 'USD', method: 'ecocash' });
  ex(2, 'drawing', { description: 'Dr Bara', amount: 200, currency: 'USD', method: 'cash' });
  ex(1, 'expense', { category: 'supplies', description: 'Printer paper', amount: 520, currency: 'ZiG', method: 'swipe' }, reception);
  ex(0, 'expense', { category: 'utilities', description: 'Internet', amount: 45, currency: 'USD', method: 'bank' });

  const appointments = [
    { _id: newId(), name: 'Grace Mapfumo', phone: '0772 554 210', preferredDate: shift(t, 2), medicalAid: 'CIMAS',
      reason: 'Blocked ear for two weeks', status: 'new', createdAt: at(t, 7) },
    { _id: newId(), name: 'Tinashe Mlambo', phone: '0783 119 044', email: 'tinashe@example.com', preferredDate: shift(t, 5),
      reason: 'Snoring and sore throat', status: 'contacted', createdAt: at(shift(t, -2), 18) },
  ];
  const referrals = [
    { _id: newId(), doctorName: 'Dr Chari', practice: 'Belvedere Family Practice', doctorPhone: '0242 700 120',
      patientName: 'Joseph Zvobgo', patientPhone: '0774 223 901', urgency: 'soon',
      clinicalNotes: 'Recurrent sinusitis, not settling on antibiotics.', status: 'new', createdAt: at(shift(t, -1), 11) },
  ];

  const db = { version: 1, users, patients, visits, surgeries, expenses, appointments, referrals, sessions: {} };
  for (const s2 of db.surgeries) updateBalances(s2);
  for (const v of db.visits) updateBalances(v);
  return db;
}

// ---- Storage (the preview only; each browser keeps its own copy) ----
let db = null;
function load() {
  if (db) return db;
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved?.version === 1) db = saved;
  } catch { /* no storage: start fresh */ }
  if (!db) { db = seed(); save(); }
  return db;
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(db)); } catch { /* keeps working until the page reloads */ }
}
export function resetStaffDemo() {
  try { localStorage.removeItem(STORE); } catch { /* nothing saved */ }
  db = null;
  load();
}

// ---- Shared account helpers (mirror server/src/lib/accounts.js) ----
function updateBalances(doc) {
  const counts = !doc.status || doc.status === 'done';
  const m = accountMoney(doc);
  doc.patientOwes = counts ? m.patientOwes : 0;
  doc.aidOutstanding = counts ? m.aidOutstanding : 0;
}
const userById = (id) => db.users.find((u) => u._id === id);
const staffName = (id) => { const u = userById(id); return u ? { _id: u._id, name: u.name } : id; };
const patientView = (id) => {
  const p = db.patients.find((x) => x._id === id);
  return p ? pick(p, ['_id', ...PATIENT_FIELDS]) : id;
};
function present(doc) {
  const o = clone(doc);
  return {
    ...o,
    patient: patientView(o.patient),
    createdBy: staffName(o.createdBy),
    payments: o.payments.map((p) => ({ ...p, createdBy: staffName(p.createdBy) })),
    waivers: (o.waivers || []).map((w) => ({ ...w, createdBy: staffName(w.createdBy) })),
    money: accountMoney(o),
  };
}
const toPublic = (u) => pick(u, ['_id', 'name', 'username', 'role', 'active', 'mustChangePassword', 'lastLoginAt', 'createdAt']);
const withPermissions = (u) => ({ ...toPublic(u), permissions: permissionsFor(u.role) });

function readMedicalAid(body, existing = {}) {
  const aid = { ...existing };
  if (body?.name !== undefined) aid.name = String(body.name || '').trim();
  if (body?.memberNumber !== undefined) aid.memberNumber = String(body.memberNumber || '').trim();
  if (body?.memberSuffix !== undefined) aid.memberSuffix = String(body.memberSuffix || '').trim();
  if (body?.claimAmount !== undefined) aid.claimAmount = round2(body.claimAmount);
  return aid;
}
function checkAccountMoney({ currency, fee, medicalAid }) {
  if (!CURRENCIES.includes(currency)) return 'Pick USD or ZiG';
  if (!(Number(fee) >= 0)) return 'Enter the fee';
  if (medicalAid?.claimAmount > 0 && !medicalAid.name) return 'Enter the medical aid name';
  if (medicalAid?.claimAmount > fee) return "The medical aid amount can't be more than the fee";
  return null;
}
function resolvePatient(body, medicalAid, user) {
  let patient;
  if (body.patientId) {
    patient = db.patients.find((p) => p._id === body.patientId);
    if (!patient) fail('Patient not found', 404);
  } else {
    const fields = pick(body.patient, PATIENT_FIELDS);
    if (!fields.name) fail("Enter the patient's name");
    if (!fields.fileNumber) delete fields.fileNumber;
    if (fields.fileNumber && db.patients.some((p) => p.fileNumber === fields.fileNumber)) fail('Another patient already has that file number', 409);
    patient = { _id: newId(), ...fields, createdBy: user._id, createdAt: new Date().toISOString() };
    db.patients.push(patient);
  }
  if (medicalAid?.claimAmount > 0) {
    patient.medicalAidName = medicalAid.name;
    if (medicalAid.memberNumber) patient.medicalAidNumber = medicalAid.memberNumber;
    if (medicalAid.memberSuffix) patient.medicalAidSuffix = medicalAid.memberSuffix;
  }
  return patient;
}
const isOpen = (d) => d.patientOwes > 0 || d.aidOutstanding > 0;

// ---- Routes ----
function register(user, q) {
  const day = q.get('day') || today();
  if (!isDay(day)) fail('Pick a valid date');
  const visits = db.visits.filter((v) => v.day === day).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const laterPayments = db.visits.filter((v) => v.day !== day && v.payments.some((p) => p.day === day));
  const aidReceipts = db.visits.filter((v) => v.medicalAid?.receivedDay === day);
  const surgeryPayments = db.surgeries.filter((v) => v.payments.some((p) => p.day === day));
  const surgeryAid = db.surgeries.filter((v) => v.medicalAid?.receivedDay === day);
  const expenses = can(user, 'expenses.view')
    ? db.expenses.filter((e) => e.day === day && (can(user, 'salaries.manage') || e.kind !== 'salary'))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    : [];

  const moneyIn = Object.fromEntries([...PAY_METHODS, 'medical_aid'].map((m) => [m, zeroTotals()]));
  for (const v of [...visits, ...laterPayments, ...surgeryPayments]) {
    for (const p of v.payments) if (p.day === day) moneyIn[p.method][v.currency] = round2(moneyIn[p.method][v.currency] + p.amount);
  }
  for (const v of [...aidReceipts, ...surgeryAid]) {
    moneyIn.medical_aid[v.currency] = round2(moneyIn.medical_aid[v.currency] + (v.medicalAid.amountReceived || 0));
  }
  const totalIn = zeroTotals();
  for (const byCur of Object.values(moneyIn)) for (const c of CURRENCIES) totalIn[c] = round2(totalIn[c] + byCur[c]);

  const billed = zeroTotals();
  const patientOwes = zeroTotals();
  const aidOutstanding = zeroTotals();
  const presented = visits.map(present);
  for (const v of presented) {
    billed[v.currency] = round2(billed[v.currency] + v.fee);
    patientOwes[v.currency] = round2(patientOwes[v.currency] + v.money.patientOwes);
    aidOutstanding[v.currency] = round2(aidOutstanding[v.currency] + v.money.aidOutstanding);
  }
  const waived = zeroTotals();
  for (const d of [...db.visits, ...db.surgeries]) {
    for (const w of d.waivers || []) if (w.day === day) waived[d.currency] = round2(waived[d.currency] + w.amount);
  }
  const moneyOut = Object.fromEntries(EXPENSE_KINDS.map((k) => [k, zeroTotals()]));
  for (const e of expenses) moneyOut[e.kind][e.currency] = round2(moneyOut[e.kind][e.currency] + e.amount);
  if (!can(user, 'salaries.manage')) delete moneyOut.salary;

  return {
    day,
    today: today(),
    visits: presented,
    laterPayments: laterPayments.map((v) => { const pv = present(v); return { ...pv, payments: pv.payments.filter((p) => p.day === day) }; }),
    surgeryPayments: surgeryPayments.map((v) => { const pv = present(v); return { ...pv, kind: 'surgery', payments: pv.payments.filter((p) => p.day === day) }; }),
    aidReceipts: [...aidReceipts.map((v) => ({ ...present(v), kind: 'visit' })), ...surgeryAid.map((v) => ({ ...present(v), kind: 'surgery' }))],
    expenses: expenses.map((e) => ({ ...clone(e), createdBy: staffName(e.createdBy) })),
    totals: {
      seen: visits.length,
      newPatients: visits.filter((v) => v.isNewPatient).length,
      billed, moneyIn, totalIn, patientOwes, aidOutstanding, waived,
      ...(can(user, 'expenses.view') && { moneyOut }),
    },
  };
}

function createVisit(user, b) {
  const day = b.day || today();
  if (!isDay(day)) fail('Pick a valid date');
  if (day > today()) fail("You can't record a visit for a future date");
  if (b.reason && !VISIT_REASONS.includes(b.reason)) fail('Pick a reason for the visit');
  const medicalAid = readMedicalAid(b.medicalAid, { claimAmount: 0, status: 'not_claimed', amountReceived: 0 });
  const fee = round2(b.fee);
  const problem = checkAccountMoney({ currency: b.currency, fee, medicalAid });
  if (problem) fail(problem);
  const payment = b.payment && Number(b.payment.amount) > 0 ? b.payment : null;
  if (payment && !PAY_METHODS.includes(payment.method)) fail('Pick how they paid');
  const patient = resolvePatient(b, medicalAid, user);
  const now = new Date().toISOString();
  const visit = {
    _id: newId(), day, patient: patient._id, isNewPatient: !db.visits.some((v) => v.patient === patient._id),
    reason: b.reason || 'consultation', notes: b.notes, currency: b.currency, fee, medicalAid, payments: [],
    createdBy: user._id, createdAt: now,
  };
  if (payment) {
    const owes = accountMoney(visit).patientOwes;
    if (round2(payment.amount) > owes) fail(`That's more than the patient owes (${owes} ${b.currency})`);
    visit.payments.push({ _id: newId(), day, method: payment.method, amount: round2(payment.amount), createdBy: user._id, createdAt: now });
  }
  updateBalances(visit);
  db.visits.push(visit);
  return present(visit);
}

// Correcting a visit or surgery's money and details (same rules for both).
function correctAccount(user, doc, b, textFields) {
  if (!canChange(user, doc, today())) fail('Only a manager can change this now', 403);
  const next = {
    currency: b.currency ?? doc.currency,
    fee: b.fee !== undefined ? round2(b.fee) : doc.fee,
    medicalAid: readMedicalAid(b.medicalAid, doc.medicalAid || {}),
  };
  if (next.currency !== doc.currency && doc.payments.length) fail('Remove the payments before changing the currency');
  if (next.medicalAid.status === 'paid') next.medicalAid.amountReceived = next.medicalAid.claimAmount;
  const problem = checkAccountMoney(next);
  if (problem) fail(problem);
  const trial = { ...doc, ...pick(b, textFields), currency: next.currency, fee: next.fee, medicalAid: next.medicalAid };
  if (overCovered(accountMoney(trial))) fail("The patient's payments and waivers already come to more than that");
  Object.assign(doc, trial);
  updateBalances(doc);
  return present(doc);
}

function surgeries(q) {
  const show = q.get('show') || 'open';
  if (show === 'upcoming') return db.surgeries.filter((s) => s.status === 'booked').sort((a, b) => a.day.localeCompare(b.day)).map(present);
  let list = db.surgeries.slice().sort((a, b) => b.day.localeCompare(a.day));
  if (show === 'open') list = list.filter(isOpen);
  if (show === 'cancelled') list = list.filter((s) => s.status === 'cancelled');
  if (show === 'settled') list = list.filter((d) => (d.status || 'done') === 'done' && !isOpen(d));
  return list.slice(0, 300).map(present);
}

function createSurgery(user, b) {
  const day = b.day || today();
  if (!isDay(day)) fail('Pick the date of surgery');
  if (!String(b.procedure || '').trim()) fail('Enter the procedure');
  const medicalAid = readMedicalAid(b.medicalAid, { claimAmount: 0, status: 'not_claimed', amountReceived: 0 });
  const fee = round2(b.fee);
  if (!(fee > 0)) fail('Enter the total fee');
  const problem = checkAccountMoney({ currency: b.currency, fee, medicalAid });
  if (problem) fail(problem);
  const deposit = b.payment && Number(b.payment.amount) > 0 ? b.payment : null;
  if (deposit && !PAY_METHODS.includes(deposit.method)) fail('Pick how they paid');
  const patient = resolvePatient(b, medicalAid, user);
  const now = new Date().toISOString();
  const doc = {
    _id: newId(), ...pick(b, TEXT_FIELDS), day, status: day > today() ? 'booked' : 'done',
    patient: patient._id, currency: b.currency, fee, medicalAid, payments: [], createdBy: user._id, createdAt: now,
  };
  if (deposit) {
    const owes = accountMoney(doc).patientOwes;
    if (round2(deposit.amount) > owes) fail(`That's more than the copayment (${owes} ${b.currency})`);
    doc.payments.push({ _id: newId(), day: today(), method: deposit.method, amount: round2(deposit.amount), createdBy: user._id, createdAt: now });
  }
  updateBalances(doc);
  db.surgeries.push(doc);
  return present(doc);
}

function booking(user, doc, b) {
  const status = b.status ?? doc.status ?? 'done';
  if (!SURGERY_STATUSES.includes(status)) fail('Pick a status');
  if (b.day !== undefined && !isDay(b.day)) fail('Pick the date of surgery');
  if (doc.status === 'done' && status !== 'done' && !can(user, 'records.change')) fail('Only a manager can undo a completed surgery', 403);
  let day = b.day ?? doc.day;
  if (status === 'done' && day > today()) day = today();
  if (status === 'booked' && day < today()) fail('Pick a date from today onwards to book it');
  Object.assign(doc, pick(b, BOOKING_FIELDS), { day, status });
  updateBalances(doc);
  return present(doc);
}

function claim(doc, b) {
  if (!(doc.medicalAid?.name && doc.medicalAid.claimAmount > 0)) fail('There is no medical aid claim on this');
  const { status } = b;
  if (!CLAIM_STATUSES.includes(status)) fail('Pick a claim status');
  const aid = doc.medicalAid;
  let received = 0;
  if (status === 'paid') received = aid.claimAmount;
  if (status === 'part_paid') {
    received = round2(b.amountReceived);
    if (!(received > 0 && received < aid.claimAmount)) fail('Enter how much the medical aid paid (less than the claim)');
  }
  const day = b.day || today();
  if (!isDay(day) || day > today()) fail('Pick a valid date');
  const nextAid = { ...aid, status, amountReceived: received, receivedDay: received > 0 ? day : undefined };
  if (overCovered(accountMoney({ ...doc, medicalAid: nextAid }))) {
    fail("The patient's payments and waivers would be more than their share. Remove a payment or waiver first");
  }
  doc.medicalAid = nextAid;
  updateBalances(doc);
  return present(doc);
}

function addPayment(user, doc, b) {
  const amount = round2(b.amount);
  const day = b.day || today();
  if (!isDay(day) || day > today()) fail('Pick a valid date');
  if (!PAY_METHODS.includes(b.method)) fail('Pick how they paid');
  if (!(amount > 0)) fail('Enter the amount paid');
  const owes = accountMoney(doc).patientOwes;
  if (amount > owes) fail(`That's more than the patient owes (${owes} ${doc.currency})`);
  doc.payments.push({ _id: newId(), day, method: b.method, amount, note: b.note, createdBy: user._id, createdAt: new Date().toISOString() });
  updateBalances(doc);
  return present(doc);
}

function owingList(asOf = today()) {
  return computeOwing([
    ...db.visits.filter(isOpen).map((d) => ({ kind: 'visit', ...present(d) })),
    ...db.surgeries.filter(isOpen).map((d) => ({ kind: 'surgery', ...present(d) })),
  ], asOf);
}

function buildReport(from, to, finance) {
  const inRange = (d) => d && d >= from && d <= to;
  const plain = (list) => clone(list);
  return computeReport({
    from, to, finance,
    visits: plain(db.visits.filter((v) => inRange(v.day))),
    visitPays: plain(db.visits.filter((v) => v.payments.some((p) => inRange(p.day)))),
    surgeryPays: plain(db.surgeries.filter((v) => v.payments.some((p) => inRange(p.day)))),
    visitAid: plain(db.visits.filter((v) => inRange(v.medicalAid?.receivedDay))),
    surgeryAid: plain(db.surgeries.filter((v) => inRange(v.medicalAid?.receivedDay))),
    surgeries: db.surgeries.filter((s) => inRange(s.day)).map((s) => ({ ...clone(s), patient: patientView(s.patient) })),
    expenses: finance ? plain(db.expenses.filter((e) => inRange(e.day))) : [],
    visitWaivers: db.visits.filter((v) => (v.waivers || []).some((w) => inRange(w.day))).map((v) => ({ ...clone(v), patient: patientView(v.patient) })),
    surgeryWaivers: db.surgeries.filter((v) => (v.waivers || []).some((w) => inRange(w.day))).map((v) => ({ ...clone(v), patient: patientView(v.patient) })),
  });
}

function reports(user, q) {
  const from = q.get('from');
  const to = q.get('to');
  if (!isDay(from) || !isDay(to) || from > to) fail('Pick a valid period');
  const length = daysIn(from, to);
  if (length > 366) fail('Pick a period of a year or less');
  const finance = can(user, 'reports.finance');
  const current = buildReport(from, to, finance);
  const previous = buildReport(shift(from, -length), shift(from, -1), finance);
  const owing = owingList();
  return {
    ...current,
    finance,
    previous: {
      from: previous.from, to: previous.to,
      visits: previous.patients.visits, newPatients: previous.patients.newPatients,
      surgeries: previous.surgeries.done, totalIn: previous.totalIn, waived: previous.waived,
      ...(finance && { profit: previous.profit }),
    },
    owingNow: {
      patients: owing.totals.patients, medicalAid: owing.totals.medicalAid,
      patientsAll: owing.totals.patientsAll, medicalAidAll: owing.totals.medicalAidAll,
    },
    upcoming: db.surgeries.filter((s) => s.status === 'booked').length,
  };
}

function createExpense(user, b) {
  const kind = b.kind || 'expense';
  if (!EXPENSE_KINDS.includes(kind)) fail('Pick what kind of payment this is');
  if (!can(user, KIND_PERMISSION[kind])) fail("Your account can't record this", 403);
  const day = b.day || today();
  if (!isDay(day) || day > today()) fail('Pick a valid date');
  if (kind === 'expense' && !EXPENSE_CATEGORIES.includes(b.category)) fail('Pick a category');
  if (kind !== 'expense' && !String(b.description || '').trim()) {
    fail(kind === 'salary' ? 'Enter who the salary is for' : 'Enter who took the drawing');
  }
  if (!CURRENCIES.includes(b.currency)) fail('Pick USD or ZiG');
  if (!PAY_METHODS.includes(b.method)) fail('Pick how it was paid');
  if (!(round2(b.amount) > 0)) fail('Enter the amount');
  const e = {
    _id: newId(), day, kind, ...(kind === 'expense' && { category: b.category }), description: b.description,
    amount: round2(b.amount), currency: b.currency, method: b.method, createdBy: user._id, createdAt: new Date().toISOString(),
  };
  db.expenses.push(e);
  return e;
}

const usernameProblem = (u) => (/^[a-z0-9._-]{3,40}$/.test(u) ? null
  : 'Username must be 3 to 40 letters, numbers, dots, dashes or underscores, with no spaces');
const passwordProblem = (p) => (typeof p !== 'string' || p.length < 8 ? 'Password must be at least 8 characters' : null);

function updateUser(user, target, b) {
  const isSelf = target._id === user._id;
  if (b.role !== undefined && !ROLES.includes(b.role)) fail('Pick a role');
  const losingManager = target.role === 'manager' && target.active
    && ((b.role !== undefined && b.role !== 'manager') || b.active === false);
  if (losingManager) {
    if (isSelf) fail("You can't remove your own manager access");
    if (!db.users.some((u) => u.role === 'manager' && u.active && u._id !== target._id)) fail('There must always be at least one active manager');
  }
  if (b.name !== undefined && !String(b.name).trim()) fail('Enter their full name');
  if (b.password !== undefined) { const pr = passwordProblem(b.password); if (pr) fail(pr); }
  if (b.name !== undefined) target.name = String(b.name).trim();
  if (b.role !== undefined) target.role = b.role;
  if (b.active !== undefined) target.active = Boolean(b.active);
  if (b.password !== undefined) { target.password = b.password; target.mustChangePassword = !isSelf; }
  return toPublic(target);
}

function handle(method, path, q, b, token) {
  // Public sign-in
  if (path === '/auth/status' && method === 'GET') return { needsSetup: false };
  if (path === '/auth/login' && method === 'POST') {
    const u = db.users.find((x) => x.username === String(b.username || '').trim().toLowerCase());
    if (!u || u.password !== String(b.password || '') || !u.active) fail('Wrong username or password', 401);
    u.lastLoginAt = new Date().toISOString();
    const t = `preview-${newId()}`;
    db.sessions[t] = u._id;
    return { token: t, user: withPermissions(u) };
  }

  // Public website forms: in the preview they land in the staff "Website requests" tab.
  if (method === 'POST' && (path === '/appointments' || path === '/referrals')) {
    const fields = path === '/appointments'
      ? ['name', 'phone', 'email', 'preferredDate', 'reason', 'medicalAid']
      : ['doctorName', 'practice', 'doctorPhone', 'doctorEmail', 'patientName', 'patientPhone', 'urgency', 'clinicalNotes'];
    const doc = { _id: newId(), ...pick(b, fields), status: 'new', createdAt: new Date().toISOString() };
    if (path === '/referrals' && !doc.urgency) doc.urgency = 'routine';
    db[path.slice(1)].push(doc);
    return { ok: true, id: doc._id };
  }

  // Everything else on the public website (services, team, articles, settings)
  // is answered by the public preview data.
  if (!STAFF_PATH.test(path)) return undefined;

  const user = db.sessions[token] && userById(db.sessions[token]);
  if (!user || !user.active) fail('Please sign in', 401);
  const need = (...perms) => { if (!perms.every((p) => can(user, p))) fail("Your account doesn't have access to this", 403); };
  let m;

  if (path === '/auth/me') return withPermissions(user);
  if (path === '/auth/logout') { delete db.sessions[token]; return { ok: true }; }
  if (path === '/auth/password') {
    if (b.currentPassword !== user.password) fail('Your current password is wrong');
    const pr = passwordProblem(b.newPassword); if (pr) fail(pr);
    if (b.newPassword === b.currentPassword) fail('Choose a different password');
    user.password = b.newPassword;
    user.mustChangePassword = false;
    return withPermissions(user);
  }

  if (path === '/users') {
    need('users.manage');
    if (method === 'GET') return db.users.slice().sort((a, c) => (c.active - a.active) || a.name.localeCompare(c.name)).map(toPublic);
    const username = String(b.username || '').trim().toLowerCase();
    if (!String(b.name || '').trim()) fail('Enter their full name');
    const bu = usernameProblem(username); if (bu) fail(bu);
    if (!ROLES.includes(b.role)) fail('Pick a role');
    const pr = passwordProblem(b.password); if (pr) fail(pr);
    if (db.users.some((u) => u.username === username)) fail('That username is already taken', 409);
    const u = { _id: newId(), name: String(b.name).trim(), username, role: b.role, password: b.password, active: true,
      mustChangePassword: true, createdAt: new Date().toISOString() };
    db.users.push(u);
    return toPublic(u);
  }
  if ((m = path.match(/^\/users\/(\w+)$/))) {
    need('users.manage');
    const target = userById(m[1]);
    if (!target) fail('Account not found', 404);
    return updateUser(user, target, b);
  }

  if (path === '/appointments' || path === '/referrals') {
    need('requests.view');
    return clone(path === '/appointments' ? db.appointments : db.referrals).sort((a, c) => c.createdAt.localeCompare(a.createdAt));
  }
  if ((m = path.match(/^\/(appointments|referrals)\/(\w+)$/))) {
    need('requests.view');
    const r = db[m[1]].find((x) => x._id === m[2]);
    if (!r) fail('Not found', 404);
    if (b.status) r.status = b.status;
    return clone(r);
  }

  if (path === '/patients') {
    need('register.view');
    const s = String(q.get('q') || '').trim().toLowerCase();
    if (s.length < 2) return [];
    return db.patients.filter((p) => [p.name, p.fileNumber, p.phone].some((f) => f && f.toLowerCase().includes(s)))
      .sort((a, c) => a.name.localeCompare(c.name)).slice(0, 10).map((p) => clone(p));
  }
  if (path === '/medical-aids') {
    need('register.view');
    const names = [...db.patients.map((p) => p.medicalAidName), ...db.visits.map((v) => v.medicalAid?.name), ...db.surgeries.map((v) => v.medicalAid?.name)];
    return [...new Set(names.filter(Boolean))].sort((x, y) => x.localeCompare(y));
  }
  if (path === '/register') { need('register.view'); return register(user, q); }
  if (path === '/visits' && method === 'POST') { need('visits.record'); return createVisit(user, b); }
  if (path === '/expenses' && method === 'POST') { need('expenses.record'); return createExpense(user, b); }
  if ((m = path.match(/^\/expenses\/(\w+)$/)) && method === 'DELETE') {
    need('expenses.record');
    const e = db.expenses.find((x) => x._id === m[1]);
    if (!e || (e.kind === 'salary' && !can(user, 'salaries.manage'))) fail('Not found', 404);
    if (!canChange(user, e, today())) fail('Only a manager can remove this now', 403);
    db.expenses = db.expenses.filter((x) => x !== e);
    return { ok: true };
  }

  if (path === '/surgeries' && method === 'GET') { need('surgery.view'); return surgeries(q); }
  if (path === '/surgeries' && method === 'POST') { need('surgery.open'); return createSurgery(user, b); }
  if (path === '/surgeries/upcoming-count') { need('surgery.view'); return { count: db.surgeries.filter((s) => s.status === 'booked').length }; }
  if (path === '/owing') { need('owing.view'); return owingList(); }
  if (path === '/reports') { need('reports.view'); return reports(user, q); }

  if ((m = path.match(/^\/(visits|surgeries)\/(\w+)(?:\/(claim|payments|booking|waivers))?(?:\/(\w+))?$/))) {
    const [, kind, id, action, pid] = m;
    const list = kind === 'visits' ? db.visits : db.surgeries;
    const doc = list.find((x) => x._id === id);
    if (!doc) fail(kind === 'visits' ? 'Visit not found' : 'Surgery account not found', 404);
    if (action === 'claim') { need('payments.record'); return claim(doc, b); }
    if (action === 'payments' && method === 'POST') { need('payments.record'); return addPayment(user, doc, b); }
    if (action === 'payments' && method === 'DELETE') {
      need('payments.record');
      const p = doc.payments.find((x) => x._id === pid);
      if (!p) fail('Payment not found', 404);
      if (!canChange(user, p, today())) fail('Only a manager can remove this now', 403);
      doc.payments = doc.payments.filter((x) => x !== p);
      updateBalances(doc);
      return present(doc);
    }
    if (action === 'booking') { need('surgery.open'); return booking(user, doc, b); }
    if (action === 'waivers' && method === 'POST') {
      need('waivers.give');
      if (doc.status === 'cancelled') fail('This booking is cancelled');
      const amount = round2(b.amount);
      const reason = String(b.reason || '').trim();
      if (!(amount > 0)) fail('Enter the amount to waive');
      if (!reason) fail('Say why it is being waived');
      const owes = accountMoney(doc).patientOwes;
      if (amount > owes) fail(`That's more than the patient owes (${owes} ${doc.currency})`);
      (doc.waivers ||= []).push({ _id: newId(), day: today(), amount, reason, createdBy: user._id, createdAt: new Date().toISOString() });
      updateBalances(doc);
      return present(doc);
    }
    if (action === 'waivers' && method === 'DELETE') {
      need('waivers.give');
      if (!(doc.waivers || []).some((w) => w._id === pid)) fail('Waiver not found', 404);
      doc.waivers = doc.waivers.filter((w) => w._id !== pid);
      updateBalances(doc);
      return present(doc);
    }
    if (!action && method === 'PATCH') {
      need(kind === 'visits' ? 'visits.record' : 'surgery.open');
      if (kind === 'visits' && b.reason !== undefined && !VISIT_REASONS.includes(b.reason)) fail('Pick a reason for the visit');
      if (kind === 'surgeries' && b.procedure !== undefined && !String(b.procedure).trim()) fail('Enter the procedure');
      return correctAccount(user, doc, b, kind === 'visits' ? ['reason', 'notes'] : TEXT_FIELDS);
    }
    if (!action && method === 'DELETE') {
      need(kind === 'visits' ? 'visits.record' : 'surgery.open');
      if (!canChange(user, doc, today())) fail('Only a manager can remove this now', 403);
      if (kind === 'visits') db.visits = db.visits.filter((x) => x !== doc);
      else db.surgeries = db.surgeries.filter((x) => x !== doc);
      return { ok: true };
    }
  }
  return undefined;
}

// Same shape as api(): resolves with the data or throws an Error with the message.
// Returns undefined for paths it doesn't know, so the public preview can answer.
export async function staffDemoApi(path, options = {}) {
  await new Promise((r) => setTimeout(r, 120));
  load();
  const method = (options.method || 'GET').toUpperCase();
  const [p, qs] = path.split('?');
  let body = {};
  try { body = options.body ? JSON.parse(options.body) : {}; } catch { body = {}; }
  const auth = options.headers?.Authorization || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  // Work on a copy, so a refused change leaves nothing half done.
  const before = JSON.stringify(db);
  try {
    const result = handle(method, p, new URLSearchParams(qs), body || {}, token);
    if (result !== undefined) save();
    return result === undefined ? undefined : clone(result);
  } catch (err) {
    db = JSON.parse(before);
    throw err;
  }
}
