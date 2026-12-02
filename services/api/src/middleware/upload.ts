import multer from 'multer';
import { env } from '../config/env.js';

/** Files stay in memory only long enough to be validated, parsed and written to private storage. */
export const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_RESUME_BYTES, files: 1, fields: 5 },
}).single('file');
