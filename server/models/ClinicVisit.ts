import { DataTypes, Model, type Sequelize } from 'sequelize';

export class ClinicVisit extends Model {
  declare _id: string;
  declare patientId: string;
  declare patientCode: string;
  declare clinicType: string;
  declare status: string;
  declare data: Record<string, unknown>;
  declare createdAt: string;
}

export function initClinicVisit(sequelize: Sequelize) {
  ClinicVisit.init(
    {
      _id: { type: DataTypes.UUID, primaryKey: true },
      patientId: { type: DataTypes.STRING },
      patientCode: { type: DataTypes.STRING },
      clinicType: { type: DataTypes.STRING },
      status: { type: DataTypes.STRING },
      data: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      createdAt: { type: DataTypes.STRING },
    },
    { sequelize, tableName: 'clinic_visits', timestamps: false },
  );
}
