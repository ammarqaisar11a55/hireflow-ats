import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { APPLICATION_STATUSES } from '../domain/constants.js';

const statusChangeSchema = new Schema(
  {
    from: { type: String, enum: [...APPLICATION_STATUSES, null] },
    to: { type: String, enum: APPLICATION_STATUSES, required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    changedByRole: { type: String },
    reason: { type: String, maxlength: 2000 },
    automatic: { type: Boolean, default: false },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const applicationSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    candidateId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    resumeId: { type: Schema.Types.ObjectId, ref: 'Resume', default: null },
    attempt: { type: Number, default: 1 },
    status: { type: String, enum: APPLICATION_STATUSES, default: 'APPLIED', index: true },
    coverLetter: { type: String, maxlength: 8000 },
    answers: [{ question: String, answer: String, _id: false }],
    // Snapshot of what the candidate submitted, so later profile edits do not rewrite history.
    profileSnapshot: { type: Schema.Types.Mixed, default: {} },
    screeningData: { type: Schema.Types.Mixed, default: {} },
    statusHistory: { type: [statusChangeSchema], default: [] },
    decision: {
      outcome: { type: String, enum: ['OFFERED', 'HIRED', 'REJECTED', null], default: null },
      decidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      decidedAt: { type: Date },
      justification: { type: String, maxlength: 4000 },
    },
    identityReveal: {
      revealed: { type: Boolean, default: false },
      revealedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      revealedAt: { type: Date },
      reason: { type: String, maxlength: 1000 },
    },
    appliedAt: { type: Date, default: Date.now },
    withdrawnAt: { type: Date },
    version: { type: Number, default: 0 },
  },
  { timestamps: true },
);

// One record per (job, candidate, attempt): blocks concurrent duplicate submissions.
applicationSchema.index({ jobId: 1, candidateId: 1, attempt: 1 }, { unique: true });
applicationSchema.index({ organizationId: 1, status: 1, updatedAt: -1 });

export type ApplicationAttrs = InferSchemaType<typeof applicationSchema>;
export type ApplicationDoc = HydratedDocument<ApplicationAttrs>;
export const Application = model('Application', applicationSchema);
