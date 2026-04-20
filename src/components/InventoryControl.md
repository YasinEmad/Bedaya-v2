# InventoryControl Component - Documentation

This file documents the `InventoryControl` component in `src/components/InventoryControl.tsx`.

## Overview
`InventoryControl` is the pharmacy inventory UI for managing medicines and their dynamic *kinds* (variants).
It uses Redux + async thunks in `pharmacySlice` to interact with the backend:
- `fetchMedicines` (GET /api/v1/pharmacy/medicines)
- `addMedicine` (POST /api/v1/pharmacy/medicines)
- `addKind` (POST /api/v1/pharmacy/kinds)
- `updateKindStock` (PUT /api/v1/pharmacy/kinds/:id)
- `deleteKind` (DELETE /api/v1/pharmacy/kinds/:id)
- `deleteMedicine` (DELETE /api/v1/pharmacy/medicines/:id)

## Data Model
- `Medicine`: { _id, barcode, name, kinds[], createdAt, updatedAt }
- `Kind`: { _id, medicineId, kindName, medicineType, quantity, ... }
- `MedicineType`: `Pills | Effervescent | Syrup`
- **`Kind.quantity` (and API stock fields)** are always in **base units**: **pills** for Pills, **sachets** for Effervescent, **bottles** for Syrup. Packaging fields (`pillsPerStrip`, `stripsPerBox`, `sachetsPerBox`) describe how stock is packed; the dispense UI converts box/strip inputs to base units before calling the API.

## Features
1. Create medicine with one or multiple kinds in the same dialog.
2. Add a new kind to an existing medicine.
3. Paginated list of medicines and nested kinds, with type badges.
4. Kind-level stock adjustments.
5. Type-specific required fields:
   - Pills: `pillsPerStrip`, `stripsPerBox`
   - Effervescent: `sachetsPerBox`
   - Syrup: none
6. UI conditional flows based on user permissions (`useCanEdit`).

## UI sections
- Card header: titles, Add Medicine, Add Kind buttons
- Add medicine dialog:
  - Barcode + name
  - Add kind row + dynamic type field handling
  - Validation pre-submit
- Add kind dialog for existing medicine
- Medicine list display with kind items and stock
- Concurrent stock updates and deletions optimized through local state and rerender via `fetchMedicines()` on success

## Notes
- `InventoryControl` no longer uses old properties: `genericName`, `category`, `dosage`, `unit`, `stock` at medicine level, etc.
- Quality of UX depends on `pharmacySlice` and sort of object shape returned from backend.
- Keep API based on the new schema with `kindId` for dispense actions.

## Quick start
1. Load component in page: `<InventoryControl />`.
2. Ensure `pharmacy` slice is mounted in store.
3. Verify backend routes are up and seeded with existing medicines.
4. Use guards based on staff role.

## Testing
- Verify create medicine + kinds path
- Verify add kind to existing medicine
- Verify kind stock adjust (>0) and backend sync
- Verify low stock / visually highlighted conditions (future extension)
