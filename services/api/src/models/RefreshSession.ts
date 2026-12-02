import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

const refreshSessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    hashedToken: { type: String, required: true, unique: true },
    // All rotations of one login share a family; reuse of a rotated token revokes the family.
    familyId: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    replacedBy: { type: String, default: null },
    clientType: { type: String, enum: ['web', 'android'], default: 'web' },
    deviceInformation: {
      userAgent: { type: String, maxlength: 400 },
      ip: { type: String, maxlength: 64 },
      deviceName: { type: String, maxlength: 120 },
    },
    lastUsedAt: { type: Date },
  },
  { timestamps: true },
);

// Expired sessions are removed by MongoDB's TTL monitor.
refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RefreshSessionAttrs = InferSchemaType<typeof refreshSessionSchema>;
export type RefreshSessionDoc = HydratedDocument<RefreshSessionAttrs>;
export const RefreshSession = model('RefreshSession', refreshSessionSchema);
