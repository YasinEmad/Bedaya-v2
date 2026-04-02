import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface MedicineDoc {
  _id: string;
  barcode: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export class Medicine extends Model {
  declare _id: string;
  declare barcode: string;
  declare name: string;
  declare createdAt: string;
  declare updatedAt: string;
}

export function initMedicine(sequelize: Sequelize) {
  Medicine.init(
    {
      _id: { type: DataTypes.UUID, primaryKey: true },
      barcode: { type: DataTypes.STRING, allowNull: false, unique: true, index: true },
      name: { type: DataTypes.STRING, allowNull: false },
      createdAt: { type: DataTypes.STRING, allowNull: false },
      updatedAt: { type: DataTypes.STRING, allowNull: false },
    },
    { sequelize, tableName: 'medicines', timestamps: false },
  );
}
