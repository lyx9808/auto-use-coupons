import fs from 'node:fs';
import path from 'node:path';

export interface DefaultConfig {
  contact: string;
  securityCode: string;
}

export const DEFAULT_CONFIG_PATH = path.join(process.cwd(), 'config', 'defaults.local.json');
const EMPTY_DEFAULT_CONFIG: DefaultConfig = {
  contact: '',
  securityCode: ''
};

export function readDefaultConfig(filePath = DEFAULT_CONFIG_PATH): DefaultConfig {
  if (!fs.existsSync(filePath)) {
    return { ...EMPTY_DEFAULT_CONFIG };
  }

  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
    return {
      contact: normalizeString(raw.contact),
      securityCode: normalizeString(raw.securityCode)
    };
  } catch {
    return { ...EMPTY_DEFAULT_CONFIG };
  }
}

function normalizeString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
