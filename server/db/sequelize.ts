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

  await sequelize.sync();
  logger.info('Database tables synced');
}
