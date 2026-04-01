import { DataTypes, Model, type Sequelize } from 'sequelize';

export class Dispensing extends Model {
  declare _id: string;
  declare patientId: string;
  declare medicineId: string;
  declare data: Record<string, unknown>;
  declare createdAt: string;
}

export function initDispensing(sequelize: Sequelize) {
  Dispensing.init(
    {
      _id: { type: DataTypes.UUID, primaryKey: true },
      patientId: { type: DataTypes.STRING },
      medicineId: { type: DataTypes.STRING },
      data: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      createdAt: { type: DataTypes.STRING },
    },
    { sequelize, tableName: 'dispensing', timestamps: false },
  );
}
