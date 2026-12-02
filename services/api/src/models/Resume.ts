import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

const resumeSchema = new Schema(
  {
    candidateId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    storageKey: { type: String, required: true, select: false },
    originalFilename: { type: String, required: true, maxlength: 255 },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    sha256: { type: String },
    extractedText: { type: String, select: false },
    parsedData: { type: Schema.Types.Mixed, default: {} },
    parseStatus: { type: String, enum: ['PARSED', 'FAILED'], default: 'PARSED' },
    parseError: { type: String },
    uploadedAt: { type: Date, default: Date.now },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: false },
);

export type ResumeAttrs = InferSchemaType<typeof resumeSchema>;
export type ResumeDoc = HydratedDocument<ResumeAttrs>;
export const Resume = model('Resume', resumeSchema);
