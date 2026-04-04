import { DataTypes, Model, type Sequelize } from 'sequelize';
import { Kind } from './Kind.js';
import { Medicine } from './Medicine.js';

export type StockMovementDirection = 'IN' | 'OUT' | 'ADJUSTMENT';

export interface StockMovementDoc {
  _id: string;
  kindId: string;
  medicineId: string;
  direction: StockMovementDirection;
  quantity: number;
  reason: string;
  referenceType?: string;
  referenceId?: string;
  createdBy?: string;
  createdAt: string;
}

export class StockMovement extends Model {
  declare _id: string;
  declare kindId: string;
  declare medicineId: string;
  declare direction: StockMovementDirection;
  declare quantity: number;
  declare reason: string;
  declare referenceType: string | null;
  declare referenceId: string | null;
  declare createdBy: string | null;
  declare createdAt: string;
}

export function initStockMovement(sequelize: Sequelize) {
  StockMovement.init(
    {
      _id: { type: DataTypes.UUID, primaryKey: true },
      kindId: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'kinds', key: '_id' },
      },
      medicineId: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'medicines', key: '_id' },
      },
      direction: {
        type: DataTypes.ENUM('IN', 'OUT', 'ADJUSTMENT'),
        allowNull: false,
      },
      quantity: { type: DataTypes.FLOAT, allowNull: false },
      reason: { type: DataTypes.STRING, allowNull: false },
      referenceType: { type: DataTypes.STRING, allowNull: true },
      referenceId: { type: DataTypes.STRING, allowNull: true },
      createdBy: { type: DataTypes.STRING, allowNull: true },
      createdAt: { type: DataTypes.STRING, allowNull: false },
    },
    {
      sequelize,
      tableName: 'stock_movements',
      timestamps: false,
      indexes: [
        { fields: ['kindId', 'createdAt'] },
        { fields: ['medicineId', 'createdAt'] },
      ],
    },
  );

  StockMovement.belongsTo(Kind, { foreignKey: 'kindId', as: 'kind' });
  StockMovement.belongsTo(Medicine, { foreignKey: 'medicineId', as: 'medicine' });
}
