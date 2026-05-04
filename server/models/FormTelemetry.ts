import { DataTypes, Model, type Sequelize } from 'sequelize';

export type FormTelemetryOutcome = 'submitted' | 'cancelled' | 'abandoned' | 'open';

export class FormTelemetry extends Model {
  declare id: string;
  declare sessionId: string;
  declare formId: string;
  declare formLabel: string;
  declare userId: string;
  declare userEmail: string;
  declare userDisplayName: string | null;
  declare openedAt: string;
  declare closedAt: string | null;
  declare durationMs: number | null;
  declare outcome: FormTelemetryOutcome;
}

export function initFormTelemetry(sequelize: Sequelize) {
  FormTelemetry.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true },
      sessionId: { type: DataTypes.UUID, allowNull: false, unique: true },
      formId: { type: DataTypes.STRING, allowNull: false },
      formLabel: { type: DataTypes.STRING, allowNull: false },
      userId: { type: DataTypes.STRING, allowNull: false },
      userEmail: { type: DataTypes.STRING, allowNull: false },
      userDisplayName: { type: DataTypes.STRING, allowNull: true },
      openedAt: { type: DataTypes.STRING, allowNull: false },
      closedAt: { type: DataTypes.STRING, allowNull: true },
      durationMs: { type: DataTypes.INTEGER, allowNull: true },
      outcome: { type: DataTypes.STRING, allowNull: false, defaultValue: 'open' },
    },
    { sequelize, tableName: 'form_telemetry', timestamps: false },
  );
}
