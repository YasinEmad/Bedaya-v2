import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { sequelize } from './server/db/sequelize.js';
import { User } from './server/models/User.js';
import { initDb } from './server/db/sequelize.js';
import type { UserDoc } from './server/models/User.js';

async function seedAdmin() {
  try {
    await initDb();

    // Check if admin already exists
    const existingAdmin = await User.findOne({ where: { email: 'yemad7676@gmail.com' } });
    if (existingAdmin) {
      console.log('Admin user already exists with this email');
      process.exit(0);
    }

    // Create admin user
    const adminUser: UserDoc = {
      _id: randomUUID(),
      email: 'yemad7676@gmail.com',
      displayName: 'Admin',
      passwordHash: bcrypt.hashSync('27Hgg^5hg', 10),
      clinicRoles: [
        'internal-medicine',
        'orthopedics',
        'ophthalmology',
        'obstetrics-gynecology',
        'dermatology',
        'dental',
        'cardiology',
        'surgery',
        'ent',
        'pediatrics-clinic',
      ],
      isAdmin: true,
      isGuest: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await User.create(adminUser as Record<string, unknown>);
    console.log('✓ Admin user created successfully');
    console.log(`  Email: ${adminUser.email}`);
    console.log(`  Password: 27Hgg^5hg`);
    console.log(`  Clinic Roles: All clinics`);

    process.exit(0);
  } catch (error) {
    console.error('Error seeding admin:', error);
    process.exit(1);
  }
}

seedAdmin();
