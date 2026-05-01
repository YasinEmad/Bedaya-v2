// db.ts
import { Sequelize } from 'sequelize';
import pino from 'pino';

declare global {
  var sequelize: Sequelize | undefined;
}

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport:
    process.env.NODE_ENV === 'production'
      ? undefined
      : {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:yyyy-mm-dd HH:MM:ss.l',
            ignore: 'pid,hostname',
            singleLine: true,
          },
        },
});

/**
 * Validate required database configuration from environment variables
 * Throws an error if any required variable is missing
 */
function validateDbConfig() {
  const requiredVars = ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'];
  const missing = requiredVars.filter((v) => !process.env[v]);

  if (missing.length > 0) {
    const errorMsg = `Missing required database configuration: ${missing.join(', ')}. Please set these environment variables before starting the application.`;
    logger.fatal(errorMsg);
    throw new Error(errorMsg);
  }
}

/**
 * Get validated database configuration from environment variables
 */
function getDbConfig() {
  validateDbConfig();

  const dbHost = process.env.DB_HOST;
  const dbPort = process.env.DB_PORT;
  const dbName = process.env.DB_NAME;
  const dbUser = process.env.DB_USER;
  const dbPassword = process.env.DB_PASSWORD;

  // Validate port is a valid number
  const port = Number(dbPort);
  if (isNaN(port) || port < 1 || port > 65535) {
    const errorMsg = `Invalid DB_PORT: "${dbPort}". Must be a number between 1 and 65535.`;
    logger.fatal(errorMsg);
    throw new Error(errorMsg);
  }

  return {
    database: dbName!,
    username: dbUser!,
    password: dbPassword!,
    host: dbHost!,
    port,
  };
}

if (!global.sequelize) {
  const config = getDbConfig();

  global.sequelize = new Sequelize(config.database, config.username, config.password, {
    host: config.host,
    port: config.port,
    dialect: 'postgres',
    logging: false,
    pool: {
      min: 25,
      max: 300,
      idle: 10000,
      acquire: 30000,
    },
    dialectOptions:
      process.env.DB_SSL === 'true'
        ? { ssl: { require: true, rejectUnauthorized: true } }
        : {},
  });
}

const sequelize: Sequelize = global.sequelize;

export async function initDb(): Promise<void> {
  await sequelize.authenticate();
  logger.info('PostgreSQL connection established');

  const { initModels } = await import('../models/index.js');
  initModels(sequelize);

  await sequelize.sync({ alter: true });

  // Enforce column existence
  await sequelize.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'medicines' AND column_name = 'barcode') THEN
        ALTER TABLE medicines ADD COLUMN barcode VARCHAR;
      END IF;

      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'adult_patients' AND column_name = 'patientname') THEN
        ALTER TABLE adult_patients ADD COLUMN patientname VARCHAR DEFAULT '';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'adult_patients' AND column_name = 'patientcode') THEN
        ALTER TABLE adult_patients ADD COLUMN patientcode VARCHAR UNIQUE;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'adult_patients' AND column_name = 'createdat') THEN
        ALTER TABLE adult_patients ADD COLUMN createdat VARCHAR;
      END IF;

      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'pediatric_patients' AND column_name = 'patientname') THEN
        ALTER TABLE pediatric_patients ADD COLUMN patientname VARCHAR DEFAULT '';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'pediatric_patients' AND column_name = 'patientcode') THEN
        ALTER TABLE pediatric_patients ADD COLUMN patientcode VARCHAR UNIQUE;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'pediatric_patients' AND column_name = 'createdat') THEN
        ALTER TABLE pediatric_patients ADD COLUMN createdat VARCHAR;
      END IF;

      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'lab_tests' AND column_name = 'patientid') THEN
        ALTER TABLE lab_tests ADD COLUMN patientid VARCHAR;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'lab_tests' AND column_name = 'patientcode') THEN
        ALTER TABLE lab_tests ADD COLUMN patientcode VARCHAR;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'lab_tests' AND column_name = 'testtype') THEN
        ALTER TABLE lab_tests ADD COLUMN testtype VARCHAR;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'lab_tests' AND column_name = 'status') THEN
        ALTER TABLE lab_tests ADD COLUMN status VARCHAR DEFAULT 'pending';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'lab_tests' AND column_name = 'createdat') THEN
        ALTER TABLE lab_tests ADD COLUMN createdat VARCHAR;
      END IF;

      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_movements' AND column_name = 'createdat') THEN
        ALTER TABLE stock_movements ADD COLUMN createdat VARCHAR;
      END IF;
    END
    $$;
  `);

  // Unique and performance indexes
  await sequelize.query(`CREATE UNIQUE INDEX IF NOT EXISTS medicines_barcode_unique_idx ON medicines (barcode);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_adult_patient_name ON adult_patients (patientname);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_adult_patient_code ON adult_patients (patientcode);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_pediatric_patient_name ON pediatric_patients (patientname);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_pediatric_patient_code ON pediatric_patients (patientcode);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_lab_test_patient_id ON lab_tests (patientid);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_lab_test_patient_code ON lab_tests (patientcode);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_lab_test_type ON lab_tests (testtype);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_lab_test_status ON lab_tests (status);`);

  logger.info('Database tables synced (alter=true) and indexes verified');
}

export default sequelize;