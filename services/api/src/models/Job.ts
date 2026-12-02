import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { EDUCATION_LEVELS, EMPLOYMENT_TYPES, JOB_STATUSES, WORKPLACE_TYPES } from '../domain/constants.js';

const jobSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    department: { type: String, trim: true, maxlength: 120 },
    description: { type: String, required: true, maxlength: 20000 },
    requirements: { type: [String], default: [] },
    requiredSkills: { type: [String], default: [] },
    niceToHaveSkills: { type: [String], default: [] },
    experienceRequirements: {
      minYears: { type: Number, default: 0, min: 0, max: 50 },
      description: { type: String, trim: true, maxlength: 1000 },
    },
    educationRequirements: {
      minLevel: { type: String, enum: EDUCATION_LEVELS, default: 'NONE' },
      fieldsOfStudy: { type: [String], default: [] },
      description: { type: String, trim: true, maxlength: 1000 },
    },
    location: { type: String, required: true, trim: true, maxlength: 200 },
    workplaceType: { type: String, enum: WORKPLACE_TYPES, default: 'ONSITE' },
    employmentType: { type: String, enum: EMPLOYMENT_TYPES, required: true },
    salaryRange: {
      min: { type: Number },
      max: { type: Number },
      currency: { type: String, maxlength: 3 },
    },
    openings: { type: Number, default: 1, min: 1 },
    deadline: { type: Date, default: null },
    status: { type: String, enum: JOB_STATUSES, default: 'DRAFT', index: true },
    allowReapplication: { type: Boolean, default: false },
    assignedHiringManagers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    publishedAt: { type: Date },
    archivedAt: { type: Date },
  },
  { timestamps: true },
);

jobSchema.index({ status: 1, deadline: 1 });
jobSchema.index({ title: 'text', description: 'text', requiredSkills: 'text', department: 'text' });

export type JobAttrs = InferSchemaType<typeof jobSchema>;
export type JobDoc = HydratedDocument<JobAttrs>;
export const Job = model('Job', jobSchema);
