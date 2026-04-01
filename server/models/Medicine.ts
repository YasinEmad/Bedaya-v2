import { DataTypes, Model, type Sequelize } from 'sequelize';

export class Medicine extends Model {
  declare _id: string;
  declare name: string;
  declare stock: number;
  declare minStock: number;
  declare data: Record<string, unknown>;
  declare createdAt: string;
}

export function initMedicine(sequelize: Sequelize) {
  Medicine.init(
    {
      _id: { type: DataTypes.UUID, primaryKey: true },
      name: { type: DataTypes.STRING },
      stock: { type: DataTypes.FLOAT, defaultValue: 0 },
      minStock: { type: DataTypes.FLOAT, defaultValue: 0 },
      data: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      createdAt: { type: DataTypes.STRING },
    },
    { sequelize, tableName: 'medicines', timestamps: false },
  );
}
