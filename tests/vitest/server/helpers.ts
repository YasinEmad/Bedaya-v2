import { afterEach, beforeAll, beforeEach } from 'vitest';
import { initDb, sequelize } from '../../../server/db/sequelize.js';

let dbInitialized = false;

export function setupTestDb() {
  beforeAll(async () => {
    if (!dbInitialized) {
      process.env.LOG_LEVEL = 'silent';
      await initDb();
      dbInitialized = true;
    }
  });

  beforeEach(async () => {
    await sequelize.truncate({ cascade: true });
  });

  afterEach(async () => {
    // no-op — truncation before each test handles cleanup
  });
}
