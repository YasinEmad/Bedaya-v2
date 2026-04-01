import { DataTypes, Model, type Sequelize } from 'sequelize';

export type UserDoc = {
  _id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  clinicRoles: string[];
  isAdmin: boolean;
  isGuest: boolean;
  createdAt: string;
  updatedAt: string;
};

export class User extends Model {
  declare _id: string;
  declare email: string;
  declare displayName: string;
  declare passwordHash: string;
  declare clinicRoles: string[];
  declare isAdmin: boolean;
  declare isGuest: boolean;
  declare createdAt: string;
  declare updatedAt: string;
}

export function initUser(sequelize: Sequelize) {
  User.init(
    {
      _id: { type: DataTypes.UUID, primaryKey: true },
      email: { type: DataTypes.STRING, unique: true, allowNull: false },
      displayName: { type: DataTypes.STRING, allowNull: false },
      passwordHash: { type: DataTypes.TEXT, allowNull: false },
      clinicRoles: { type: DataTypes.JSONB, defaultValue: [] },
      isAdmin: { type: DataTypes.BOOLEAN, defaultValue: false },
      isGuest: { type: DataTypes.BOOLEAN, defaultValue: false },
      createdAt: { type: DataTypes.STRING },
      updatedAt: { type: DataTypes.STRING },
    },
    { sequelize, tableName: 'users', timestamps: false },
  );
}
