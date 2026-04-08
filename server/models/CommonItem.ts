import { DataTypes, Model, type Sequelize } from 'sequelize';

export class CommonItem extends Model {
  declare id: string;
  declare category: string;
  declare value: string;
  declare createdAt: string;
}

export function initCommonItem(sequelize: Sequelize) {
  CommonItem.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true },
      category: { type: DataTypes.STRING, allowNull: false },
      value: { type: DataTypes.STRING, allowNull: false },
      createdAt: { type: DataTypes.STRING, allowNull: false },
    },
    {
      sequelize,
      tableName: 'common_items',
      timestamps: false,
      indexes: [
        {
          unique: true,
          fields: ['category', 'value'],
        },
      ],
    },
  );
}
