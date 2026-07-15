import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getJobProfileDir } from '../src/server/browser-profile';

describe('getJobProfileDir', () => {
  it('creates a stable profile directory per job', () => {
    expect(getJobProfileDir('D:\\workspace\\.browser-profile', 'job-123')).toBe(
      path.join('D:\\workspace\\.browser-profile', 'job-123')
    );
  });

  it('sanitizes job ids before using them as a path segment', () => {
    expect(getJobProfileDir('D:\\workspace\\.browser-profile', '..\\bad/id')).toBe(
      path.join('D:\\workspace\\.browser-profile', 'bad-id')
    );
  });
});
