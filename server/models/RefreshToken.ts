import { DataTypes, Model, type Sequelize } from 'sequelize';

export class RefreshToken extends Model {
  declare id: string;
  declare userId: string;
  declare tokenHash: string;
  declare expiresAt: string;
  declare createdAt: string;
}

export function initRefreshToken(sequelize: Sequelize) {
  RefreshToken.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      tokenHash: { type: DataTypes.STRING, allowNull: false },
      expiresAt: { type: DataTypes.STRING, allowNull: false },
      createdAt: { type: DataTypes.STRING },
    },
    { sequelize, tableName: 'refresh_tokens', timestamps: false },
  );
}
