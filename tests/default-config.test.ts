import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readDefaultConfig } from '../src/server/default-config';

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { force: true, recursive: true });
  }
});

describe('readDefaultConfig', () => {
  it('returns empty defaults when the config file is missing', () => {
    expect(readDefaultConfig(path.join(os.tmpdir(), 'missing-defaults.json'))).toEqual({
      contact: '',
      securityCode: ''
    });
  });

  it('reads and normalizes default contact and security code', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coupon-defaults-'));
    tempDirs.push(dir);
    const filePath = path.join(dir, 'defaults.local.json');
    fs.writeFileSync(
      filePath,
      JSON.stringify({
        contact: '  user@example.com  ',
        securityCode: '  safe-123  '
      }),
      'utf8'
    );

    expect(readDefaultConfig(filePath)).toEqual({
      contact: 'user@example.com',
      securityCode: 'safe-123'
    });
  });

  it('ignores non-string values', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coupon-defaults-'));
    tempDirs.push(dir);
    const filePath = path.join(dir, 'defaults.local.json');
    fs.writeFileSync(
      filePath,
      JSON.stringify({
        contact: 123,
        securityCode: null
      }),
      'utf8'
    );

    expect(readDefaultConfig(filePath)).toEqual({
      contact: '',
      securityCode: ''
    });
  });
});
