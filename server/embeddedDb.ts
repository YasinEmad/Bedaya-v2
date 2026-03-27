import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_DIR = path.join(__dirname, '..', 'data');

function getDataDir() {
  return process.env.BEDAYA_DATA_DIR || DEFAULT_DATA_DIR;
}

function getDataFile() {
  return path.join(getDataDir(), 'bedaya-db.json');
}

export type UserDoc = {
  _id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  clinicRoles: string[];
  /** Full access; mutually exclusive with guest when enforced. */
  isAdmin: boolean;
  /** Read-only: can view data but cannot mutate via API. */
  isGuest: boolean;
  createdAt: string;
  updatedAt: string;
};

export type RefreshTokenDoc = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  createdAt: string;
};

export type EmbeddedDb = {
  adultPatients: Record<string, unknown>[];
  pediatricPatients: Record<string, unknown>[];
  labTests: Record<string, unknown>[];
  medicines: Record<string, unknown>[];
  dispensing: Record<string, unknown>[];
  clinicVisits: Record<string, unknown>[];
  auditLogs: Record<string, unknown>[];
  users: UserDoc[];
  refreshTokens: RefreshTokenDoc[];
};

const empty = (): EmbeddedDb => ({
  adultPatients: [],
  pediatricPatients: [],
  labTests: [],
  medicines: [],
  dispensing: [],
  clinicVisits: [],
  auditLogs: [],
  users: [],
  refreshTokens: [],
});

export function loadDb(): EmbeddedDb {
  const dataDir = getDataDir();
  const dataFile = getDataFile();
  try {
    if (!fs.existsSync(dataFile)) {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(dataFile, JSON.stringify(empty(), null, 2), 'utf8');
      return empty();
    }
    const raw = fs.readFileSync(dataFile, 'utf8');
    const parsed = JSON.parse(raw) as Partial<EmbeddedDb>;
    const base = empty();
    const rawAudit = Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [];
    /** Drop legacy entries written before per-user audit (no actorId). */
    const auditLogs = rawAudit.filter((entry) => {
      if (!entry || typeof entry !== 'object') return false;
      const id = (entry as { actorId?: unknown }).actorId;
      return typeof id === 'string' && id.length > 0;
    });
    const result: EmbeddedDb = {
      adultPatients: Array.isArray(parsed.adultPatients) ? parsed.adultPatients : [],
      pediatricPatients: Array.isArray(parsed.pediatricPatients) ? parsed.pediatricPatients : [],
      labTests: Array.isArray(parsed.labTests) ? parsed.labTests : [],
      medicines: Array.isArray(parsed.medicines) ? parsed.medicines : [],
      dispensing: Array.isArray(parsed.dispensing) ? parsed.dispensing : [],
      clinicVisits: Array.isArray(parsed.clinicVisits) ? parsed.clinicVisits : [],
      auditLogs,
      users: Array.isArray(parsed.users)
        ? (parsed.users as UserDoc[]).map((u) => {
            const isGuest = Boolean(u.isGuest);
            let isAdmin = Boolean(u.isAdmin);
            if (isGuest) isAdmin = false;
            return { ...u, isGuest, isAdmin };
          })
        : [],
      refreshTokens: Array.isArray(parsed.refreshTokens) ? (parsed.refreshTokens as RefreshTokenDoc[]) : [],
    };
    if (rawAudit.length !== auditLogs.length) {
      saveDb(result);
    }
    return result;
  } catch {
    return empty();
  }
}

export function saveDb(db: EmbeddedDb): void {
  const dataDir = getDataDir();
  const dataFile = getDataFile();
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(dataFile, JSON.stringify(db, null, 2), 'utf8');
}

export function mutateDb(fn: (db: EmbeddedDb) => void): void {
  const db = loadDb();
  fn(db);
  saveDb(db);
}
