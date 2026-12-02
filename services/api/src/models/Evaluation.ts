import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { EVALUATION_STATUSES, RECOMMENDATIONS } from '../domain/constants.js';

const scoreSchema = new Schema(
  {
    criterionKey: { type: String, required: true },
    score: { type: Number, min: 1, max: 5, required: true },
    comment: { type: String, maxlength: 2000 },
  },
  { _id: false },
);

const evaluationSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    interviewId: { type: Schema.Types.ObjectId, ref: 'Interview', required: true, index: true },
    applicationId: { type: Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
    interviewerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    criteria: [{ key: String, label: String, _id: false }],
    scores: { type: [scoreSchema], default: [] },
    comments: { type: String, maxlength: 6000 },
    recommendation: { type: String, enum: [...RECOMMENDATIONS, null], default: null },
    status: { type: String, enum: EVALUATION_STATUSES, default: 'DRAFT' },
    overallScore: { type: Number },
    submittedAt: { type: Date },
  },
  { timestamps: true },
);

// One evaluation per interviewer per interview: keeps ratings independent and auditable.
evaluationSchema.index({ interviewId: 1, interviewerId: 1 }, { unique: true });

export type EvaluationAttrs = InferSchemaType<typeof evaluationSchema>;
export type EvaluationDoc = HydratedDocument<EvaluationAttrs>;
export const Evaluation = model('Evaluation', evaluationSchema);
