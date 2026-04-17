import { DataTypes, Model, type Sequelize } from 'sequelize';
import { Medicine } from './Medicine.js';

export type MedicineType = 'Pills' | 'Effervescent' | 'Syrup';

export interface KindDoc {
  _id: string;
  medicineId: string;
  kindName: string;
  medicineType: MedicineType;
  expirationDate?: string;
  freeSample: boolean;
  warningThreshold?: number;
  quantity: number;
  pillsPerStrip?: number;
  stripsPerBox?: number;
  sachetsPerBox?: number;
  createdAt: string;
  updatedAt: string;
}

export class Kind extends Model {
  declare _id: string;
  declare medicineId: string;
  declare kindName: string;
  declare medicineType: MedicineType;
  declare expirationDate: string | null;
  declare freeSample: boolean;
  declare warningThreshold: number | null;
  declare quantity: number;
  declare pillsPerStrip: number | null;
  declare stripsPerBox: number | null;
  declare sachetsPerBox: number | null;
  declare createdAt: string;
  declare updatedAt: string;
}

export function initKind(sequelize: Sequelize) {
  Kind.init(
    {
      _id: { type: DataTypes.UUID, primaryKey: true },
      medicineId: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'medicines', key: '_id' },
      },
      kindName: { type: DataTypes.STRING, allowNull: false },
      medicineType: {
        type: DataTypes.ENUM('Pills', 'Effervescent', 'Syrup'),
        allowNull: false,
      },
      expirationDate: { type: DataTypes.DATEONLY, allowNull: true },
      freeSample: { type: DataTypes.BOOLEAN, defaultValue: false },
      warningThreshold: { type: DataTypes.INTEGER, allowNull: true },
      quantity: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
      pillsPerStrip: { type: DataTypes.INTEGER, allowNull: true },
      stripsPerBox: { type: DataTypes.INTEGER, allowNull: true },
      sachetsPerBox: { type: DataTypes.INTEGER, allowNull: true },
      createdAt: { type: DataTypes.STRING, allowNull: false },
      updatedAt: { type: DataTypes.STRING, allowNull: false },
    },
    {
      sequelize,
      tableName: 'kinds',
      timestamps: false,
      indexes: [{ fields: ['medicineId'] }, { fields: ['expirationDate'] }],
    },
  );

  // Set up foreign key relationship
  Medicine.hasMany(Kind, { foreignKey: 'medicineId', as: 'kinds' });
  Kind.belongsTo(Medicine, { foreignKey: 'medicineId', as: 'medicine' });
}
