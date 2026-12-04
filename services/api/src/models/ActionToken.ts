import { Schema, model, type InferSchemaType } from 'mongoose';

/** Single-use tokens for email verification, password reset and staff invitations. */
const actionTokenSchema = new Schema(
  {
    purpose: { type: String, enum: ['EMAIL_VERIFICATION', 'PASSWORD_RESET', 'INVITATION'], required: true },
    hashedToken: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    email: { type: String, lowercase: true, trim: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', default: null },
    role: { type: String },
    name: { type: String },
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
    /** Set when an invitation is withdrawn; usedAt is set too, so the token can never be consumed. */
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

actionTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600 });

export type ActionTokenAttrs = InferSchemaType<typeof actionTokenSchema>;
export const ActionToken = model('ActionToken', actionTokenSchema);
