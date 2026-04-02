# Medicine Management Module - Implementation Guide

## Quick Start

### 1. Database Schema

The module automatically creates two tables:

- **medicines**: Stores unique medicine products with barcode tracking
- **kinds**: Stores medicine variants with type-specific fields

No manual migration needed - Sequelize will auto-sync on startup.

### 2. Creating Your First Medicine

A complete medicine must have:
- ✅ Unique barcode
- ✅ Medicine name
- ✅ At least one kind

**Example API Request:**
```typescript
POST /api/v1/pharmacy/medicines

{
  "barcode": "ASP-500-10X10",
  "name": "Aspirin",
  "kinds": [
    {
      "kindName": "500mg tablets box",
      "medicineType": "Pills",
      "quantity": 100,
      "price": 0.50,
      "pillsPerStrip": 10,
      "stripsPerBox": 10,
      "warningThreshold": 20
    }
  ]
}
```

### 3. Medicine Types & Required Fields

#### Pills
```typescript
{
  "kindName": "500mg",
  "medicineType": "Pills",
  "pillsPerStrip": 10,      // ✓ Required
  "stripsPerBox": 10,       // ✓ Required
  "quantity": 100,
  "price": 0.50,
  "warningThreshold": 20,   // Optional
  "freeSample": false       // Optional, default: false
}
```

#### Effervescent
```typescript
{
  "kindName": "20 sachets",
  "medicineType": "Effervescent",
  "sachetsPerBox": 20,      // ✓ Required
  "quantity": 150,
  "price": 1.50,
  "warningThreshold": 30,   // Optional
  "freeSample": false       // Optional, default: false
}
```

#### Syrup
```typescript
{
  "kindName": "100ml banana",
  "medicineType": "Syrup",
  // No type-specific fields required
  "quantity": 50,
  "price": 2.50,
  "warningThreshold": 10,   // Optional
  "freeSample": false       // Optional, default: false
}
```

### 4. Common Operations

#### List all medicines with variants
```bash
GET /api/v1/pharmacy/medicines
```

#### Get a specific medicine
```bash
GET /api/v1/pharmacy/medicines/{medicineId}
```
Returns medicine with all its kinds

#### Update medicine info
```bash
PUT /api/v1/pharmacy/medicines/{medicineId}
{
  "name": "Aspirin Extra",
  "barcode": "ASP-500-NEW"
}
```

#### Add a new variant
```bash
POST /api/v1/pharmacy/medicines/{medicineId}/kinds
{
  "kindName": "250mg tablets",
  "medicineType": "Pills",
  "quantity": 200,
  "price": 0.25,
  "pillsPerStrip": 20,
  "stripsPerBox": 10
}
```

#### Update kind details
```bash
PUT /api/v1/pharmacy/kinds/{kindId}
{
  "quantity": 250,
  "price": 0.30,
  "warningThreshold": 25
}
```

#### Update stock quantity
```bash
PUT /api/v1/pharmacy/kinds/{kindId}/quantity
{
  "quantity": 500
}
```

#### Dispense medicine to patient
```bash
POST /api/v1/pharmacy/dispensing
{
  "kindId": "{kindId}",
  "patientId": "patient-123",
  "patientName": "John Doe",
  "quantity": 2,
  "dosage": "1 tablet twice daily",
  "instructions": "Take with food"
}
```

### 5. Stock Management

#### Check for low stock
```bash
GET /api/v1/pharmacy/kinds/{kindId}/low-stock

Response:
{
  "kindId": "...",
  "quantity": 10,
  "warningThreshold": 20,
  "isLowStock": true  // ← true if quantity <= warningThreshold
}
```

#### Get dispensing history
```bash
GET /api/v1/pharmacy/dispensing/history
```
Returns all dispensing records sorted by date (newest first)

#### Get statistics
```bash
GET /api/v1/pharmacy/statistics

Response:
{
  "totalMedicines": 25,
  "totalKinds": 67,
  "lowStockKinds": 3,      // ← Kinds where quantity <= warningThreshold
  "totalDispensing": 450,
  "monthlyDispensing": [...],
  "topMedicines": [...]
}
```

### 6. Validation & Error Handling

The API validates:
- ✅ Barcode uniqueness
- ✅ Medicine has at least one kind
- ✅ Kind not deleted if it's the last one
- ✅ Type-specific required fields
- ✅ Stock availability during dispensing
- ✅ Numeric values (quantities, prices, thresholds)

**Example validation error:**
```json
{
  "success": false,
  "message": "Validation failed",
  "details": [
    {
      "path": ["kinds", 0, "kindName"],
      "message": "Kind name is required"
    },
    {
      "path": ["kinds", 0, "pillsPerStrip"],
      "message": "Pills per strip is required for Pills"
    }
  ]
}
```

### 7. Audit Trail

All operations are logged with:
- User who performed the action
- Timestamp of the action
- Type of action (create, update, delete)
- Entity details (medicine name, kind name, etc.)

Accessible via:
```bash
GET /api/v1/logs
```

### 8. Transactional Safety

Critical operations use database transactions:
- **Creating medicine**: All kinds created atomically
- **Deleting medicine**: Medicine and all kinds deleted atomically
- **Dispensing**: Stock deduction and record creation atomic

### 9. Model Relationships

```
Medicine (1)
   ↓
   └─→ (Many) Kinds
           ↓
           └─→ Foreign Key: medicineId
```

### 10. TypeScript Types

```typescript
import { 
  Medicine, 
  kind, 
  MedicineType,
  MedicineDoc,
  KindDoc 
} from '@/server/models';

import {
  CreateMedicineInput,
  UpdateMedicineInput,
  CreateKindInput,
  UpdateKindInput
} from '@/shared/schemas/medicine';
```

## Development Tips

### Best Practices

1. **Always validate medicineType** before accessing type-specific fields
2. **Use kindId, not medicineId** for dispensing operations
3. **Check warningThreshold** when displaying stock status
4. **Use transactions** for multi-step pharmaceutical operations
5. **Monitor lowStockKinds** from statistics endpoint

### Performance Notes

- Medicines endpoint returns all kinds for each medicine (batched)
- Index on barcode for quick lookups
- Index on medicineId for efficient kind queries
- Dispensing uses row-level locking for consistency

### Future Enhancements

Potential additions to consider:
- Batch stock adjustments
- Expiration date tracking
- Supplier information
- Purchase order integration
- Inventory reconciliation reports
- Medicine interaction warnings
- Dosage recommendations

