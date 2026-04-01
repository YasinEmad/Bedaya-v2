import { DataTypes, Model, type Sequelize } from 'sequelize';

export class AuditLog extends Model {
  declare id: string;
  declare at: string;
  declare domain: string;
  declare action: string;
  declare entity: string;
  declare entityId: string | null;
  declare actorId: string;
  declare actorEmail: string;
  declare actorDisplayName: string | null;
  declare message: string;
}

export function initAuditLog(sequelize: Sequelize) {
  AuditLog.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true },
      at: { type: DataTypes.STRING, allowNull: false },
      domain: { type: DataTypes.STRING, allowNull: false },
      action: { type: DataTypes.STRING, allowNull: false },
      entity: { type: DataTypes.STRING, allowNull: false },
      entityId: { type: DataTypes.STRING },
      actorId: { type: DataTypes.STRING, allowNull: false },
      actorEmail: { type: DataTypes.STRING, allowNull: false },
      actorDisplayName: { type: DataTypes.STRING },
      message: { type: DataTypes.TEXT, allowNull: false },
    },
    { sequelize, tableName: 'audit_logs', timestamps: false },
  );
}
