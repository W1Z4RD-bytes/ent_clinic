import { useState } from 'react';
import FormField from '../../components/FormField.jsx';
import { staffApi, can } from './session.js';
import { mayChange } from './VisitCard.jsx';
import { CURRENCIES, PAY_METHODS, EXPENSE_KINDS, EXPENSE_CATEGORIES, fmt } from './money.js';

// Money out for the day: expenses (anyone who records money), cash drawings
// (manager) and salaries (manager only; never shown to other staff).
const EMPTY = { kind: 'expense', category: 'supplies', description: '', amount: '', currency: 'USD', method: 'cash' };

export default function MoneyOut({ day, today, user, expenses, onChanged }) {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const kinds = Object.entries(EXPENSE_KINDS).filter(([k]) => (
    k === 'expense' ? can(user, 'expenses.record') : k === 'drawing' ? can(user, 'drawings.record') : can(user, 'salaries.manage')
  ));

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      await staffApi('/expenses', { method: 'POST', body: { ...form, day, amount: Number(form.amount) } });
      setForm(EMPTY); setAdding(false);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(x) {
    setError('');
    try { await staffApi(`/expenses/${x._id}`, { method: 'DELETE' }); onChanged(); } catch (err) { setError(err.message); }
  }

  const describe = (x) => (x.kind === 'expense'
    ? `${EXPENSE_CATEGORIES[x.category] || 'Expense'}${x.description ? `: ${x.description}` : ''}`
    : `${EXPENSE_KINDS[x.kind]}: ${x.description}`);

  return (
    <section className="register-section">
      <div className="admin-head">
        <h2>Money out</h2>
        {can(user, 'expenses.record') && !adding && day <= today && (
          <button className="btn btn-ghost" onClick={() => setAdding(true)}>Add money out</button>
        )}
      </div>

      {adding && (
        <form className="card form register-form" onSubmit={submit}>
          <div className="form-grid">
            <FormField label="Type" name="x-kind" as="select" value={form.kind} onChange={set('kind')}>
              {kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </FormField>
            {form.kind === 'expense' && (
              <FormField label="Category" name="x-category" as="select" value={form.category} onChange={set('category')}>
                {Object.entries(EXPENSE_CATEGORIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </FormField>
            )}
            <FormField
              label={form.kind === 'salary' ? 'Paid to' : form.kind === 'drawing' ? 'Taken by' : 'Details (optional)'}
              name="x-description" value={form.description} onChange={set('description')} required={form.kind !== 'expense'} maxLength={200} />
          </div>
          <div className="form-grid">
            <FormField label="Amount" name="x-amount" type="number" inputMode="decimal" min="0.01" step="0.01" value={form.amount} onChange={set('amount')} required />
            <FormField label="Currency" name="x-currency" as="select" value={form.currency} onChange={set('currency')}>
              {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </FormField>
            <FormField label="Paid by" name="x-method" as="select" value={form.method} onChange={set('method')}>
              {Object.entries(PAY_METHODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </FormField>
          </div>
          {form.kind === 'salary' && <p className="muted small">Salaries are only visible to managers, and only show in reports.</p>}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="admin-actions">
            <button className="btn btn-primary" disabled={busy}>Save</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setAdding(false); setForm(EMPTY); }}>Cancel</button>
          </div>
        </form>
      )}

      {!adding && error && <p className="error" role="alert">{error}</p>}
      {expenses.length === 0 ? <p className="muted">Nothing paid out on this day.</p> : (
        <table className="money-table out-table">
          <thead><tr><th>What</th><th>Paid by</th><th className="num">Amount</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {expenses.map((x) => (
              <tr key={x._id} className={`kind-${x.kind}`}>
                <td>{describe(x)}<div className="muted small">entered by {x.createdBy?.name || 'staff'}</div></td>
                <td>{PAY_METHODS[x.method]}</td>
                <td className="num">{fmt(x.amount, x.currency)}</td>
                <td>{mayChange(user, x, today) && <button className="link-btn" onClick={() => remove(x)}>Remove</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
