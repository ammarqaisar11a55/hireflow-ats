import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

const organizationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    timezone: { type: String, required: true, default: 'UTC' },
    settings: {
      blindScreening: { type: Boolean, default: true },
      allowEvaluationVisibilityBeforeSubmit: { type: Boolean, default: false },
    },
  },
  { timestamps: true },
);

export type OrganizationAttrs = InferSchemaType<typeof organizationSchema>;
export type OrganizationDoc = HydratedDocument<OrganizationAttrs>;
export const Organization = model('Organization', organizationSchema);
