import { Schema, model, type InferSchemaType } from 'mongoose';

const auditLogSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', default: null, index: true },
  actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  actorRole: { type: String },
  action: { type: String, required: true, index: true },
  resourceType: { type: String, required: true },
  resourceId: { type: Schema.Types.ObjectId, default: null },
  previousValues: { type: Schema.Types.Mixed, default: null },
  newValues: { type: Schema.Types.Mixed, default: null },
  metadata: { type: Schema.Types.Mixed, default: null },
  ip: { type: String },
  userAgent: { type: String },
  timestamp: { type: Date, default: Date.now },
});

auditLogSchema.index({ organizationId: 1, timestamp: -1 });
auditLogSchema.index({ resourceType: 1, resourceId: 1, timestamp: -1 });

export type AuditLogAttrs = InferSchemaType<typeof auditLogSchema>;
export const AuditLog = model('AuditLog', auditLogSchema);
