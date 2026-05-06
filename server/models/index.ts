import type { Sequelize } from 'sequelize';
import { initUser } from './User.js';
import { initRefreshToken } from './RefreshToken.js';
import { initAdultPatient } from './AdultPatient.js';
import { initPediatricPatient } from './PediatricPatient.js';
import { initLabTest } from './LabTest.js';
import { initMedicine } from './Medicine.js';
import { initKind } from './Kind.js';
import { initDispensing } from './Dispensing.js';
import { initStockMovement } from './StockMovement.js';
import { initClinicVisit } from './ClinicVisit.js';
import { initAuditLog } from './AuditLog.js';
import { initCommonItem } from './CommonItem.js';
import { initFormTelemetry } from './FormTelemetry.js';
import { initExportPreset } from './ExportPreset.js';

export function initModels(sequelize: Sequelize) {
  initUser(sequelize);
  initRefreshToken(sequelize);
  initAdultPatient(sequelize);
  initPediatricPatient(sequelize);
  initLabTest(sequelize);
  initMedicine(sequelize);
  initKind(sequelize);
  initDispensing(sequelize);
  initStockMovement(sequelize);
  initClinicVisit(sequelize);
  initAuditLog(sequelize);
  initCommonItem(sequelize);
  initFormTelemetry(sequelize);
  initExportPreset(sequelize);
}

export { User, type UserDoc } from './User.js';
export { RefreshToken } from './RefreshToken.js';
export { AdultPatient } from './AdultPatient.js';
export { PediatricPatient } from './PediatricPatient.js';
export { LabTest } from './LabTest.js';
export { Medicine, type MedicineDoc } from './Medicine.js';
export { Kind, type KindDoc, type MedicineType } from './Kind.js';
export { Dispensing } from './Dispensing.js';
export { StockMovement, type StockMovementDoc, type StockMovementDirection } from './StockMovement.js';
export { ClinicVisit } from './ClinicVisit.js';
export { AuditLog } from './AuditLog.js';
export { CommonItem } from './CommonItem.js';
export { FormTelemetry, type FormTelemetryOutcome } from './FormTelemetry.js';
export { ExportPreset } from './ExportPreset.js';
