import { DataTypes, Model, type Sequelize } from 'sequelize';

export class ExportPreset extends Model {
  declare id: string;
  declare name: string;
  declare description: string | null;
  declare definition: Record<string, unknown>;
  declare createdBy: string | null;
  declare createdByName: string | null;
  declare updatedBy: string | null;
  declare updatedByName: string | null;
  declare createdAt: string;
  declare updatedAt: string;
}

export function initExportPreset(sequelize: Sequelize) {
  ExportPreset.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true },
      name: { type: DataTypes.STRING, allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: true },
      definition: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      createdBy: { type: DataTypes.STRING, allowNull: true },
      createdByName: { type: DataTypes.STRING, allowNull: true },
      updatedBy: { type: DataTypes.STRING, allowNull: true },
      updatedByName: { type: DataTypes.STRING, allowNull: true },
      createdAt: { type: DataTypes.STRING, allowNull: false },
      updatedAt: { type: DataTypes.STRING, allowNull: false },
    },
    {
      sequelize,
      tableName: 'export_presets',
      timestamps: false,
      indexes: [{ fields: ['name'] }, { fields: ['createdBy'] }],
    },
  );
}
