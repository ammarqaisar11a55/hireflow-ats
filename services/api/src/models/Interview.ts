import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { INTERVIEW_STATUSES, INTERVIEW_TYPES } from '../domain/constants.js';

const criterionSchema = new Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    description: { type: String },
  },
  { _id: false },
);

const interviewSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    applicationId: { type: Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
    jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    candidateId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    round: { type: Number, default: 1, min: 1 },
    title: { type: String, trim: true, maxlength: 160 },
    interviewers: [{ type: Schema.Types.ObjectId, ref: 'User', index: true }],
    scheduledAt: { type: Date, required: true, index: true },
    duration: { type: Number, required: true, min: 10, max: 480 },
    interviewType: { type: String, enum: INTERVIEW_TYPES, required: true },
    location: { type: String, trim: true, maxlength: 300 },
    meetingUrl: { type: String, trim: true, maxlength: 500 },
    status: { type: String, enum: INTERVIEW_STATUSES, default: 'SCHEDULED', index: true },
    notes: { type: String, maxlength: 4000 },
    questions: { type: [String], default: [] },
    criteria: { type: [criterionSchema], default: [] },
    scheduledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    rescheduleHistory: [
      {
        _id: false,
        from: Date,
        to: Date,
        by: { type: Schema.Types.ObjectId, ref: 'User' },
        reason: String,
        at: { type: Date, default: Date.now },
      },
    ],
    cancellationReason: { type: String, maxlength: 1000 },
    completedAt: { type: Date },
  },
  { timestamps: true },
);

export type InterviewAttrs = InferSchemaType<typeof interviewSchema>;
export type InterviewDoc = HydratedDocument<InterviewAttrs>;
export const Interview = model('Interview', interviewSchema);
