import { Sequelize } from 'sequelize';
import { logger } from '../app.js';

export const sequelize = new Sequelize(
  process.env.DB_NAME || 'bedaya_db',
  process.env.DB_USER || 'bedaya',
  process.env.DB_PASSWORD || '',
  {
    host: process.env.DB_HOST || '162.19.244.109',
    port: Number(process.env.DB_PORT) || 6432,
    dialect: 'postgres',
    logging: false,
    pool: {
      min: 25,
      max: 300,
    },
    dialectOptions:
      process.env.DB_SSL === 'true'
        ? { ssl: { require: true, rejectUnauthorized: false } }
        : {},
  },
);

export async function initDb() {
  await sequelize.authenticate();
  logger.info('PostgreSQL connection established');

  const { initModels } = await import('../models/index.js');
  initModels(sequelize);

  // Keep model/table schema in sync; this will add or adjust missing columns.
  await sequelize.sync({ alter: true });

  // In case auto-sync is not enough (e.g. existing schema drift), enforce the column existence.
  await sequelize.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'medicines' AND column_name = 'barcode'
      ) THEN
        ALTER TABLE medicines ADD COLUMN barcode VARCHAR;
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'adult_patients' AND column_name = 'patientname'
      ) THEN
        ALTER TABLE adult_patients ADD COLUMN patientname VARCHAR DEFAULT '';
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'adult_patients' AND column_name = 'patientcode'
      ) THEN
        ALTER TABLE adult_patients ADD COLUMN patientcode VARCHAR UNIQUE;
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'pediatric_patients' AND column_name = 'patientname'
      ) THEN
        ALTER TABLE pediatric_patients ADD COLUMN patientname VARCHAR DEFAULT '';
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'pediatric_patients' AND column_name = 'patientcode'
      ) THEN
        ALTER TABLE pediatric_patients ADD COLUMN patientcode VARCHAR UNIQUE;
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'lab_tests' AND column_name = 'patientid'
      ) THEN
        ALTER TABLE lab_tests ADD COLUMN patientid VARCHAR;
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'lab_tests' AND column_name = 'patientcode'
      ) THEN
        ALTER TABLE lab_tests ADD COLUMN patientcode VARCHAR;
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'lab_tests' AND column_name = 'testtype'
      ) THEN
        ALTER TABLE lab_tests ADD COLUMN testtype VARCHAR;
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'lab_tests' AND column_name = 'status'
      ) THEN
        ALTER TABLE lab_tests ADD COLUMN status VARCHAR DEFAULT 'pending';
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'adult_patients' AND column_name = 'createdat'
      ) THEN
        ALTER TABLE adult_patients ADD COLUMN createdat VARCHAR;
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'pediatric_patients' AND column_name = 'createdat'
      ) THEN
        ALTER TABLE pediatric_patients ADD COLUMN createdat VARCHAR;
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'lab_tests' AND column_name = 'createdat'
      ) THEN
        ALTER TABLE lab_tests ADD COLUMN createdat VARCHAR;
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'stock_movements' AND column_name = 'createdat'
      ) THEN
        ALTER TABLE stock_movements ADD COLUMN createdat VARCHAR;
      END IF;
    END
    $$;
  `);
  await sequelize.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS medicines_barcode_unique_idx ON medicines (barcode);
  `);

  // Add performance indexes
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_adult_patient_name ON adult_patients (patientname);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_adult_patient_code ON adult_patients (patientcode);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_pediatric_patient_name ON pediatric_patients (patientname);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_pediatric_patient_code ON pediatric_patients (patientcode);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_lab_test_patient_id ON lab_tests (patientid);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_lab_test_patient_code ON lab_tests (patientcode);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_lab_test_type ON lab_tests (testtype);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_lab_test_status ON lab_tests (status);`);
  // await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_lab_test_created_at ON lab_tests (createdat);`);
  // await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_stock_movement_kind_id ON stock_movements (kindid);`);
  // await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_stock_movement_created_at ON stock_movements (createdat);`);

  logger.info('Database tables synced (alter=true) and indexes verified');
}
