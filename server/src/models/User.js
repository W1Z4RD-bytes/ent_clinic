import mongoose from 'mongoose';
import { ROLES } from '../lib/permissions.js';

export const USERNAME_RULE = /^[a-z0-9._-]{3,40}$/;
export const usernameProblem = (u) => (USERNAME_RULE.test(u) ? null
  : 'Username must be 3 to 40 letters, numbers, dots, dashes or underscores, with no spaces');

// A staff account for the staff page. Managers create these.
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    username: {
      type: String, required: true, unique: true, lowercase: true, trim: true,
      match: USERNAME_RULE,
    },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ROLES, required: true },
    active: { type: Boolean, default: true },
    // Set when a manager creates the account or resets the password,
    // so the staff member picks their own password on first sign-in.
    mustChangePassword: { type: Boolean, default: false },
    lastLoginAt: Date,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

userSchema.methods.toPublic = function toPublic() {
  return {
    _id: this._id,
    name: this.name,
    username: this.username,
    role: this.role,
    active: this.active,
    mustChangePassword: this.mustChangePassword,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

export default mongoose.model('User', userSchema);
