import { DataTypes, Model, type Sequelize } from 'sequelize';

export class LabTest extends Model {
  declare _id: string;
  declare patientId: string;
  declare patientCode: string;
  declare testType: string;
  declare status: string;
  declare data: Record<string, unknown>;
  declare createdAt: string;
}

export function initLabTest(sequelize: Sequelize) {
  LabTest.init(
    {
      _id: { type: DataTypes.UUID, primaryKey: true },
      patientId: { type: DataTypes.STRING },
      patientCode: { type: DataTypes.STRING },
      testType: { type: DataTypes.STRING },
      status: { type: DataTypes.STRING, defaultValue: 'pending' },
      data: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      createdAt: { type: DataTypes.STRING },
    },
    { sequelize, tableName: 'lab_tests', timestamps: false },
  );
}
