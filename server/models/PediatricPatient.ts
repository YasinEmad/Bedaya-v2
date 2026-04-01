import { DataTypes, Model, type Sequelize } from 'sequelize';

export class PediatricPatient extends Model {
  declare _id: string;
  declare patientCode: string;
  declare patientName: string;
  declare data: Record<string, unknown>;
  declare createdAt: string;
}

export function initPediatricPatient(sequelize: Sequelize) {
  PediatricPatient.init(
    {
      _id: { type: DataTypes.UUID, primaryKey: true },
      patientCode: { type: DataTypes.STRING, unique: true, allowNull: false },
      patientName: { type: DataTypes.STRING, defaultValue: '' },
      data: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      createdAt: { type: DataTypes.STRING },
    },
    { sequelize, tableName: 'pediatric_patients', timestamps: false },
  );
}
