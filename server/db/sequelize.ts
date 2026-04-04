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
    END
    $$;
  `);

  // Ensure unique index exists on barcode.
  await sequelize.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS medicines_barcode_unique_idx ON medicines (barcode);
  `);

  logger.info('Database tables synced (alter=true) and barcode index verified');
}
