import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { Application } from '../models/Application.js';
import { Resume } from '../models/Resume.js';
import { audit } from '../services/audit.service.js';
import { storage } from '../services/storage.service.js';

/**
 * Retention policy: résumé files of candidates whose every application closed
 * (hired, rejected or withdrawn) more than RETENTION_DAYS ago are deleted, and
 * their extracted text removed. Status history and decisions are kept for audit.
 */
export async function purgeExpiredResumes(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - env.RETENTION_DAYS * 86400_000);
  const stale = await Application.aggregate<{ _id: unknown }>([
    { $group: { _id: '$resumeId', open: { $sum: { $cond: [{ $in: ['$status', ['HIRED', 'REJECTED', 'WITHDRAWN']] }, 0, 1] } }, last: { $max: '$updatedAt' } } },
    { $match: { _id: { $ne: null }, open: 0, last: { $lt: cutoff } } },
  ]);
  let purged = 0;
  for (const { _id } of stale) {
    const resume = await Resume.findOne({ _id, deletedAt: null, uploadedAt: { $lt: cutoff } }).select('+storageKey');
    if (!resume) continue;
    await storage.remove(resume.storageKey).catch(() => undefined);
    resume.deletedAt = now;
    resume.set('extractedText', undefined);
    resume.parsedData = {};
    await resume.save();
    purged++;
    await audit({ action: 'resume.purged_by_retention', resourceType: 'Resume', resourceId: resume._id, metadata: { retentionDays: env.RETENTION_DAYS } });
  }
  if (purged) logger.info({ purged }, 'Retention job purged expired resumes');
  return purged;
}

export function startScheduler(): () => void {
  const run = () => purgeExpiredResumes().catch((err) => logger.error({ err }, 'Retention job failed'));
  const first = setTimeout(run, 60_000);
  const timer = setInterval(run, 24 * 3600_000);
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
