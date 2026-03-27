import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach } from 'vitest';

let tmpDir = '';

export function setupTempDataDir(prefix: string) {
  beforeEach(() => {
    process.env.LOG_LEVEL = 'silent';
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    process.env.BEDAYA_DATA_DIR = tmpDir;
  });

  afterEach(() => {
    delete process.env.BEDAYA_DATA_DIR;
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // best effort cleanup
    }
  });
}
