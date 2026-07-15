import path from 'node:path';

export function getJobProfileDir(baseProfileDir: string, jobId: string): string {
  const safeJobId = jobId.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'job';
  return path.join(baseProfileDir, safeJobId);
}
