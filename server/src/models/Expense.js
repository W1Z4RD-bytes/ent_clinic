import mongoose from 'mongoose';
import { CURRENCIES, PAY_METHODS, money } from '../lib/money.js';

// Money out. "kind" keeps running costs, owner's cash drawings and salaries
// apart, so reports can treat them differently. Salaries are only ever shown
// to managers.
export const EXPENSE_KINDS = ['expense', 'drawing', 'salary'];
export const EXPENSE_CATEGORIES = ['rent', 'utilities', 'supplies', 'equipment', 'maintenance', 'transport', 'fees', 'other'];

const expenseSchema = new mongoose.Schema(
  {
    day: { type: String, required: true, index: true },
    kind: { type: String, enum: EXPENSE_KINDS, required: true, default: 'expense' },
    category: { type: String, enum: EXPENSE_CATEGORIES },
    description: { type: String, trim: true, maxlength: 200 },
    amount: { ...money, required: true },
    currency: { type: String, enum: CURRENCIES, required: true },
    method: { type: String, enum: PAY_METHODS, required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.model('Expense', expenseSchema);
