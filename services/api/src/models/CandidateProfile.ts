import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { EDUCATION_LEVELS } from '../domain/constants.js';

const educationSchema = new Schema(
  {
    institution: { type: String, trim: true, maxlength: 200 },
    degree: { type: String, trim: true, maxlength: 200 },
    fieldOfStudy: { type: String, trim: true, maxlength: 200 },
    level: { type: String, enum: EDUCATION_LEVELS, default: 'BACHELOR' },
    startYear: { type: Number },
    endYear: { type: Number },
  },
  { _id: true },
);

const experienceSchema = new Schema(
  {
    company: { type: String, trim: true, maxlength: 200 },
    title: { type: String, trim: true, maxlength: 200 },
    location: { type: String, trim: true, maxlength: 200 },
    startDate: { type: Date },
    endDate: { type: Date, default: null },
    current: { type: Boolean, default: false },
    description: { type: String, trim: true, maxlength: 4000 },
  },
  { _id: true },
);

const candidateProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    referenceId: { type: String, required: true, unique: true },
    headline: { type: String, trim: true, maxlength: 200 },
    summary: { type: String, trim: true, maxlength: 4000 },
    education: { type: [educationSchema], default: [] },
    experience: { type: [experienceSchema], default: [] },
    skills: { type: [String], default: [] },
    resumeId: { type: Schema.Types.ObjectId, ref: 'Resume', default: null },
    contactInformation: {
      phone: { type: String, trim: true, maxlength: 40 },
      location: { type: String, trim: true, maxlength: 200 },
      linkedinUrl: { type: String, trim: true, maxlength: 300 },
      portfolioUrl: { type: String, trim: true, maxlength: 300 },
    },
  },
  { timestamps: true },
);

candidateProfileSchema.index({ skills: 1 });

export type CandidateProfileAttrs = InferSchemaType<typeof candidateProfileSchema>;
export type CandidateProfileDoc = HydratedDocument<CandidateProfileAttrs>;
export const CandidateProfile = model('CandidateProfile', candidateProfileSchema);
