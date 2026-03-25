import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'bedaya-db.json');
const empty = () => ({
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
export function loadDb() {
    try {
        if (!fs.existsSync(DATA_FILE)) {
            fs.mkdirSync(DATA_DIR, { recursive: true });
            fs.writeFileSync(DATA_FILE, JSON.stringify(empty(), null, 2), 'utf8');
            return empty();
        }
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        const base = empty();
        const rawAudit = Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [];
        /** Drop legacy entries written before per-user audit (no actorId). */
        const auditLogs = rawAudit.filter((entry) => {
            if (!entry || typeof entry !== 'object')
                return false;
            const id = entry.actorId;
            return typeof id === 'string' && id.length > 0;
        });
        const result = {
            adultPatients: Array.isArray(parsed.adultPatients) ? parsed.adultPatients : [],
            pediatricPatients: Array.isArray(parsed.pediatricPatients) ? parsed.pediatricPatients : [],
            labTests: Array.isArray(parsed.labTests) ? parsed.labTests : [],
            medicines: Array.isArray(parsed.medicines) ? parsed.medicines : [],
            dispensing: Array.isArray(parsed.dispensing) ? parsed.dispensing : [],
            clinicVisits: Array.isArray(parsed.clinicVisits) ? parsed.clinicVisits : [],
            auditLogs,
            users: Array.isArray(parsed.users)
                ? parsed.users.map((u) => {
                    const isGuest = Boolean(u.isGuest);
                    let isAdmin = Boolean(u.isAdmin);
                    if (isGuest)
                        isAdmin = false;
                    return { ...u, isGuest, isAdmin };
                })
                : [],
            refreshTokens: Array.isArray(parsed.refreshTokens) ? parsed.refreshTokens : [],
        };
        if (rawAudit.length !== auditLogs.length) {
            saveDb(result);
        }
        return result;
    }
    catch {
        return empty();
    }
}
export function saveDb(db) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
}
export function mutateDb(fn) {
    const db = loadDb();
    fn(db);
    saveDb(db);
}
