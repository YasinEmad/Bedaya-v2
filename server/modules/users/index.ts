import { createUsersRouter } from '../../routes/usersRoutes.js';
import { createUsersService } from './service.js';

export function createAdminUsersRouter() {
  createUsersService();
  return createUsersRouter();
}
