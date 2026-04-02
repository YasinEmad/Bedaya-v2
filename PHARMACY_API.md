# Pharmacy Medicine Management API

## Overview

The Pharmacy Medicine Management module provides a clean, scalable API for managing medicines with multiple variants (kinds). Each medicine can have different formulations, package sizes, and pricing.

## Data Models

### Medicine
Represents a unique medicine product identified by a barcode.

**Fields:**
- `_id` (string, UUID): Unique identifier
- `barcode` (string, unique, required): Product barcode for inventory tracking
- `name` (string, required): Medicine name
- `createdAt` (string): Creation timestamp
- `updatedAt` (string): Last update timestamp

### Kind
Represents a specific variant of a medicine (e.g., different dosage, package size).

**Fields:**
- `_id` (string, UUID): Unique identifier
- `medicineId` (string, UUID): Reference to parent medicine
- `kindName` (string, required): Variant name (e.g., "10mg tablets")
- `medicineType` (enum, required): One of `Pills`, `Effervescent`, `Syrup`
- `freeSample` (boolean, default: false): Whether this is a free sample
- `warningThreshold` (integer, optional): Stock level that triggers low-stock alert
- `quantity` (number, default: 0): Current stock quantity
- `price` (number, default: 0): Unit price
- `pillsPerStrip` (integer, required for Pills): Pills per individual strip
- `stripsPerBox` (integer, required for Pills): Strips per box
- `sachetsPerBox` (integer, required for Effervescent): Sachets per box
- `createdAt` (string): Creation timestamp
- `updatedAt` (string): Last update timestamp

## API Endpoints

### Medicine Management

#### GET /pharmacy/medicines
Retrieve all medicines with their kinds.

**Query Parameters:** None

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "_id": "uuid",
      "barcode": "1234567890",
      "name": "Aspirin",
      "createdAt": "2024-01-01T00:00:00Z",
      "updatedAt": "2024-01-01T00:00:00Z",
      "kinds": [
        {
          "_id": "uuid",
          "medicineId": "uuid",
          "kindName": "500mg tablets",
          "medicineType": "Pills",
          "freeSample": false,
          "warningThreshold": 10,
          "quantity": 45,
          "price": 0.50,
          "pillsPerStrip": 10,
          "stripsPerBox": 10,
          "createdAt": "2024-01-01T00:00:00Z",
          "updatedAt": "2024-01-01T00:00:00Z"
        }
      ]
    }
  ],
  "message": "OK"
}
```

#### GET /pharmacy/medicines/:medicineId
Retrieve a specific medicine with all its kinds.

**Path Parameters:**
- `medicineId` (string, UUID): Medicine ID

**Response:**
```json
{
  "success": true,
  "data": {
    "_id": "uuid",
    "barcode": "1234567890",
    "name": "Aspirin",
    "createdAt": "2024-01-01T00:00:00Z",
    "updatedAt": "2024-01-01T00:00:00Z",
    "kinds": [
      {
        "_id": "uuid",
        "medicineId": "uuid",
        "kindName": "500mg tablets",
        "medicineType": "Pills",
        "quantity": 45,
        "price": 0.50,
        "pillsPerStrip": 10,
        "stripsPerBox": 10
      }
    ]
  },
  "message": "OK"
}
```

#### POST /pharmacy/medicines
Create a new medicine with at least one kind.

**Request Body:**
```json
{
  "barcode": "1234567890",
  "name": "Aspirin",
  "kinds": [
    {
      "kindName": "500mg tablets",
      "medicineType": "Pills",
      "freeSample": false,
      "warningThreshold": 10,
      "quantity": 100,
      "price": 0.50,
      "pillsPerStrip": 10,
      "stripsPerBox": 10
    }
  ]
}
```

**Validation Rules:**
- `barcode`: Must be unique
- `name`: Required, non-empty
- `kinds`: Array with at least 1 item
- Type-specific fields validated based on `medicineType`

**Response:** Created medicine with kinds (201)

#### PUT /pharmacy/medicines/:medicineId
Update medicine details (barcode and/or name).

**Request Body:**
```json
{
  "barcode": "9876543210",
  "name": "Aspirin Extra"
}
```

**Response:** Updated medicine object

#### DELETE /pharmacy/medicines/:medicineId
Delete a medicine and all its kinds.

**Response:**
```json
{
  "success": true,
  "data": { "deleted": true },
  "message": "OK"
}
```

### Kind Management

#### POST /pharmacy/medicines/:medicineId/kinds
Add a new variant to an existing medicine.

**Path Parameters:**
- `medicineId` (string, UUID): Parent medicine ID

**Request Body (for Pills):**
```json
{
  "kindName": "250mg tablets",
  "medicineType": "Pills",
  "freeSample": false,
  "warningThreshold": 5,
  "quantity": 50,
  "price": 0.25,
  "pillsPerStrip": 20,
  "stripsPerBox": 5
}
```

**Request Body (for Effervescent):**
```json
{
  "kindName": "Orange flavor",
  "medicineType": "Effervescent",
  "quantity": 30,
  "price": 1.00,
  "sachetsPerBox": 20
}
```

**Request Body (for Syrup):**
```json
{
  "kindName": "Banana flavor 100ml",
  "medicineType": "Syrup",
  "quantity": 20,
  "price": 2.50
}
```

**Response:** Created kind object (201)

#### PUT /pharmacy/kinds/:kindId
Update a kind's details.

**Request Body (optional fields):**
```json
{
  "kindName": "250mg tablets (updated)",
  "quantity": 60,
  "price": 0.30,
  "warningThreshold": 8
}
```

**Response:** Updated kind object

#### DELETE /pharmacy/kinds/:kindId
Delete a medicine kind (must have at least 1 kind remaining per medicine).

**Validation:** Medicine must have at least one kind

**Response:**
```json
{
  "success": true,
  "data": { "deleted": true },
  "message": "OK"
}
```

### Stock Management

#### GET /pharmacy/kinds/:kindId/low-stock
Check if a kind's stock is below warning threshold.

**Response:**
```json
{
  "success": true,
  "data": {
    "kindId": "uuid",
    "quantity": 8,
    "warningThreshold": 10,
    "isLowStock": true
  },
  "message": "OK"
}
```

#### PUT /pharmacy/kinds/:kindId/quantity
Update stock quantity for a kind.

**Request Body:**
```json
{
  "quantity": 150
}
```

**Validation:** Quantity must be >= 0

**Response:** Updated kind object

### Dispensing

#### POST /pharmacy/dispensing
Dispense medicine to a patient (deducts from kind quantity).

**Request Body:**
```json
{
  "kindId": "uuid",
  "patientId": "patient-uuid",
  "patientName": "John Doe",
  "patientCode": "P123",
  "quantity": 2,
  "dosage": "1 tablet twice daily",
  "instructions": "Take with food",
  "notes": "Follow-up in 2 weeks"
}
```

**Validation:**
- Kind must exist
- Sufficient stock must be available
- Quantity must be > 0

**Response:**
```json
{
  "success": true,
  "data": {
    "_id": "uuid",
    "patientId": "patient-uuid",
    "patientName": "John Doe",
    "medicineId": "uuid",
    "medicineName": "Aspirin",
    "kindId": "uuid",
    "kindName": "500mg tablets",
    "quantity": 2,
    "dosage": "1 tablet twice daily",
    "instructions": "Take with food",
    "dispensedBy": "pharmacy",
    "dispensedAt": "2024-01-01T00:00:00Z",
    "createdAt": "2024-01-01T00:00:00Z"
  },
  "message": "Dispensed"
}
```

#### GET /pharmacy/dispensing/history
Retrieve all dispensing records (sorted by date, most recent first).

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "_id": "uuid",
      "patientId": "patient-uuid",
      "patientName": "John Doe",
      "medicineId": "uuid",
      "medicineName": "Aspirin",
      "kindName": "500mg tablets",
      "quantity": 2,
      "dispensedAt": "2024-01-01T00:00:00Z"
    }
  ],
  "message": "OK"
}
```

### Statistics

#### GET /pharmacy/statistics
Get pharmacy statistics and metrics.

**Response:**
```json
{
  "success": true,
  "data": {
    "totalMedicines": 25,
    "totalKinds": 67,
    "lowStockKinds": 3,
    "totalDispensing": 450,
    "monthlyDispensing": [
      {
        "month": "2024-01",
        "count": 120
      }
    ],
    "topMedicines": [
      {
        "medicineName": "Aspirin",
        "dispensedCount": 150
      }
    ]
  },
  "message": "OK"
}
```

## Error Responses

All error responses follow this format:

```json
{
  "success": false,
  "message": "Error description",
  "details": [
    {
      "path": ["field"],
      "message": "Validation error message"
    }
  ]
}
```

### Common Error Codes

| Status | Error | Cause |
|--------|-------|-------|
| 400 | Validation failed | Invalid input data |
| 404 | Medicine/Kind not found | Resource doesn't exist |
| 409 | Barcode already exists | Duplicate barcode |
| 400 | Medicine must have at least one kind | Attempt to delete last kind |
| 400 | Insufficient stock | Not enough quantity available for dispensing |

## Database Schema

### medicines table
```sql
CREATE TABLE medicines (
  _id UUID PRIMARY KEY,
  barcode VARCHAR UNIQUE NOT NULL,
  name VARCHAR NOT NULL,
  createdAt VARCHAR NOT NULL,
  updatedAt VARCHAR NOT NULL
);

CREATE INDEX idx_medicines_barcode ON medicines(barcode);
```

### kinds table
```sql
CREATE TABLE kinds (
  _id UUID PRIMARY KEY,
  medicineId UUID NOT NULL,
  kindName VARCHAR NOT NULL,
  medicineType ENUM('Pills', 'Effervescent', 'Syrup') NOT NULL,
  freeSample BOOLEAN DEFAULT FALSE,
  warningThreshold INTEGER,
  quantity REAL NOT NULL DEFAULT 0,
  price REAL NOT NULL DEFAULT 0,
  pillsPerStrip INTEGER,
  stripsPerBox INTEGER,
  sachetsPerBox INTEGER,
  createdAt VARCHAR NOT NULL,
  updatedAt VARCHAR NOT NULL,
  FOREIGN KEY (medicineId) REFERENCES medicines(_id)
);

CREATE INDEX idx_kinds_medicineId ON kinds(medicineId);
```

## Usage Examples

### Create a new medicine with multiple kinds
```bash
curl -X POST http://localhost:3000/api/v1/pharmacy/medicines \
  -H "Content-Type: application/json" \
  -d '{
    "barcode": "ASP-500",
    "name": "Aspirin",
    "kinds": [
      {
        "kindName": "500mg tablets (10x10)",
        "medicineType": "Pills",
        "quantity": 100,
        "price": 0.50,
        "pillsPerStrip": 10,
        "stripsPerBox": 10,
        "warningThreshold": 20
      },
      {
        "kindName": "500mg tablets (20x5)",
        "medicineType": "Pills",
        "quantity": 50,
        "price": 0.45,
        "pillsPerStrip": 20,
        "stripsPerBox": 5,
        "warningThreshold": 10
      }
    ]
  }'
```

### Add a new kind to existing medicine
```bash
curl -X POST http://localhost:3000/api/v1/pharmacy/medicines/{medicineId}/kinds \
  -H "Content-Type: application/json" \
  -d '{
    "kindName": "250mg tablets",
    "medicineType": "Pills",
    "quantity": 200,
    "price": 0.25,
    "pillsPerStrip": 10,
    "stripsPerBox": 20,
    "warningThreshold": 30
  }'
```

### Dispense medicine
```bash
curl -X POST http://localhost:3000/api/v1/pharmacy/dispensing \
  -H "Content-Type: application/json" \
  -d '{
    "kindId": "{kindId}",
    "patientId": "patient-123",
    "patientName": "John Doe",
    "quantity": 1,
    "dosage": "1 tablet twice daily",
    "instructions": "Take with food"
  }'
```

## Business Logic Rules

1. **Medicine Creation**: A medicine must have at least one kind
2. **Barcode Uniqueness**: Each medicine must have a unique barcode
3. **Kind Deletion**: A medicine must always have at least one kind
4. **Stock Tracking**: Stock quantity is tracked per kind, not per medicine
5. **Low Stock Alerts**: When quantity <= warningThreshold, the kind is marked as low stock
6. **Type-Specific Fields**: Only required fields for the specified medicineType are accepted
7. **Dispensing**: Stock is deducted from the kind's quantity with transactional safety
8. **Audit Trail**: All operations are logged with user information and timestamps

