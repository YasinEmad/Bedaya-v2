import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { apiFetch } from '../../lib/api';

// Types
export type MedicineType = 'Pills' | 'Effervescent' | 'Syrup';

export interface Kind {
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

export interface Medicine {
  _id: string;
  barcode: string;
  name: string;
  kinds?: Kind[];
  createdAt: string;
  updatedAt: string;
}

export interface DispensingRecord {
  _id: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  medicineId: string;
  medicineName: string;
  kindId: string;
  kindName: string;
  quantity: number;
  dosage: string;
  instructions: string;
  dispensedBy: string;
  dispensedAt: string;
  notes?: string;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface PharmacyStatistics {
  totalMedicines: number;
  totalKinds: number;
  lowStockKinds: number;
  totalDispensing: number;
  monthlyDispensing: Array<{
    month: string;
    count: number;
  }>;
  topMedicines: Array<{
    medicineName: string;
    dispensedCount: number;
  }>;
}

export interface CreateMedicineData {
  barcode: string;
  name: string;
  kinds: Array<{
    kindName: string;
    medicineType: MedicineType;
    expirationDate: string;
    freeSample?: boolean;
    warningThreshold?: number;
    quantity?: number;
    pillsPerStrip?: number;
    stripsPerBox?: number;
    sachetsPerBox?: number;
  }>;
}

export interface CreateKindData {
  kindName: string;
  medicineType: MedicineType;
  expirationDate: string;
  freeSample?: boolean;
  warningThreshold?: number;
  quantity?: number;
  pillsPerStrip?: number;
  stripsPerBox?: number;
  sachetsPerBox?: number;
}

export interface CreateMedicineByNameData {
  name: string;
}

export interface DispenseMedicineData {
  patientId: string;
  patientName: string;
  patientCode?: string;
  lines: Array<{
    kindId: string;
    quantity: number;
    notes?: string;
  }>;
}

export interface UpdateDispensingData {
  dispensingId: string;
  quantity: number;
  notes?: string;
}

interface PharmacyState {
  medicines: Medicine[];
  medicinesPagination: PaginationMeta;
  dispensingHistory: DispensingRecord[];
  dispensingPagination: PaginationMeta;
  selectedMedicine: Medicine | null;
  statistics: PharmacyStatistics | null;
  loading: boolean;
  error: string | null;
  filters: {
    search: string;
    category?: string;
    lowStock?: boolean;
  };
}

// Async thunks
export const fetchMedicines = createAsyncThunk(
  'pharmacy/fetchMedicines',
  async (
    { search = '', page, limit }: { search?: string; page?: number; limit?: number } = {}
  ) => {
    const params = new URLSearchParams();
    params.set('search', search);
    if (typeof page === 'number') params.set('page', String(page));
    if (typeof limit === 'number') params.set('limit', String(limit));
    const response = await apiFetch(
      `/api/v1/pharmacy/medicines?${params.toString()}`,
    );
    if (!response.ok) throw new Error('Failed to fetch medicines');
    const payload = await response.json();
    if (Array.isArray(payload.data)) return payload;
    if (Array.isArray(payload?.data?.data)) {
      return {
        ...payload,
        data: payload.data.data,
        pagination: payload.data.pagination,
      };
    }
    return payload;
  }
);

export const fetchLowStockMedicines = createAsyncThunk(
  'pharmacy/fetchLowStockMedicines',
  async () => {
    const response = await apiFetch('/api/v1/pharmacy/medicines/low-stock');
    if (!response.ok) throw new Error('Failed to fetch low stock medicines');
    return response.json();
  }
);

export const fetchDispensingHistory = createAsyncThunk(
  'pharmacy/fetchDispensingHistory',
  async ({ page = 1, limit = 10, search = '' }: { page?: number; limit?: number; search?: string } = {}) => {
    const response = await apiFetch(
      `/api/v1/pharmacy/dispensing/history?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`,
    );
    if (!response.ok) throw new Error('Failed to fetch dispensing history');
    return response.json();
  }
);

export const fetchPharmacyStatistics = createAsyncThunk(
  'pharmacy/fetchPharmacyStatistics',
  async () => {
    const response = await apiFetch('/api/v1/pharmacy/statistics');
    if (!response.ok) throw new Error('Failed to fetch pharmacy statistics');
    return response.json();
  }
);

export const addMedicine = createAsyncThunk(
  'pharmacy/addMedicine',
  async (medicineData: CreateMedicineData) => {
    const response = await apiFetch('/api/v1/pharmacy/medicines', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(medicineData),
    });
    if (!response.ok) throw new Error('Failed to add medicine');
    return response.json();
  }
);

export const createMedicineByName = createAsyncThunk(
  'pharmacy/createMedicineByName',
  async (payload: CreateMedicineByNameData) => {
    const response = await apiFetch('/api/v1/pharmacy/medicines/by-name', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error('Failed to create medicine by name');
    return response.json();
  }
);

export const addKind = createAsyncThunk(
  'pharmacy/addKind',
  async ({ medicineId, kindData }: { medicineId: string; kindData: CreateKindData }) => {
    const response = await apiFetch(`/api/v1/pharmacy/medicines/${medicineId}/kinds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(kindData),
    });
    if (!response.ok) throw new Error('Failed to add kind');
    return response.json();
  }
);

export const updateKindStock = createAsyncThunk(
  'pharmacy/updateKindStock',
  async ({ kindId, quantity }: { kindId: string; quantity: number }) => {
    const response = await apiFetch(`/api/v1/pharmacy/kinds/${kindId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity }),
    });
    if (!response.ok) throw new Error('Failed to update kind stock');
    return response.json();
  }
);

export const updateKind = createAsyncThunk(
  'pharmacy/updateKind',
  async ({ kindId, kindData }: { kindId: string; kindData: Partial<CreateKindData> }) => {
    const response = await apiFetch(`/api/v1/pharmacy/kinds/${kindId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(kindData),
    });
    if (!response.ok) throw new Error('Failed to update kind');
    return response.json();
  }
);

export const deleteKind = createAsyncThunk(
  'pharmacy/deleteKind',
  async (kindId: string) => {
    const response = await apiFetch(`/api/v1/pharmacy/kinds/${kindId}`, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete kind');
    return kindId;
  }
);

export const dispenseMedicine = createAsyncThunk(
  'pharmacy/dispenseMedicine',
  async (dispensingData: DispenseMedicineData) => {
    const response = await apiFetch('/api/v1/pharmacy/dispensing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dispensingData),
    });
    if (!response.ok) throw new Error('Failed to dispense medicine');
    return response.json();
  }
);

export const updateDispensing = createAsyncThunk(
  'pharmacy/updateDispensing',
  async ({ dispensingId, quantity, notes }: UpdateDispensingData) => {
    const response = await apiFetch(`/api/v1/pharmacy/dispensing/${dispensingId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity, notes }),
    });
    if (!response.ok) throw new Error('Failed to update dispensing');
    return response.json();
  }
);

export const deleteDispensing = createAsyncThunk(
  'pharmacy/deleteDispensing',
  async (dispensingId: string) => {
    const response = await apiFetch(`/api/v1/pharmacy/dispensing/${dispensingId}`, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete dispensing');
    return { dispensingId, response: await response.json() };
  }
);

export const deleteMedicine = createAsyncThunk(
  'pharmacy/deleteMedicine',
  async (id: string) => {
    const response = await apiFetch(`/api/v1/pharmacy/medicines/${id}`, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete medicine');
    return id;
  }
);

const initialState: PharmacyState = {
  medicines: [],
  medicinesPagination: { total: 0, page: 1, limit: 10, pages: 1 },
  dispensingHistory: [],
  dispensingPagination: { total: 0, page: 1, limit: 10, pages: 1 },
  selectedMedicine: null,
  statistics: null,
  loading: false,
  error: null,
  filters: {
    search: '',
  },
};

const pharmacySlice = createSlice({
  name: 'pharmacy',
  initialState,
  reducers: {
    setSelectedMedicine: (state, action: PayloadAction<Medicine | null>) => {
      state.selectedMedicine = action.payload;
    },
    setPharmacyFilters: (state, action: PayloadAction<Partial<PharmacyState['filters']>>) => {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearPharmacyError: (state) => {
      state.error = null;
    },
    resetPharmacy: (state) => {
      state.medicines = [];
      state.medicinesPagination = { total: 0, page: 1, limit: 10, pages: 1 };
      state.dispensingHistory = [];
      state.dispensingPagination = { total: 0, page: 1, limit: 10, pages: 1 };
      state.selectedMedicine = null;
      state.statistics = null;
      state.filters = { search: '' };
    },
    addMedicineOptimistic: (
      state,
      action: PayloadAction<{ _id: string; name: string; barcode?: string }>
    ) => {
      const { _id, name, barcode } = action.payload;
      const exists = state.medicines.some((m) => m._id === _id);
      if (exists) return;
      state.medicines.unshift({
        _id,
        name,
        barcode: barcode ?? '',
        kinds: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    },
    replaceOptimisticMedicine: (
      state,
      action: PayloadAction<{ tempId: string; medicine: Medicine }>
    ) => {
      const idx = state.medicines.findIndex((m) => m._id === action.payload.tempId);
      if (idx === -1) {
        if (!state.medicines.some((m) => m._id === action.payload.medicine._id)) {
          state.medicines.unshift(action.payload.medicine);
        }
        return;
      }
      state.medicines[idx] = action.payload.medicine;
    },
  },
  extraReducers: (builder) => {
    // Fetch Medicines
    builder
      .addCase(fetchMedicines.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMedicines.fulfilled, (state, action) => {
        state.loading = false;
        state.medicines = action.payload.data;
        state.medicinesPagination =
          action.payload.pagination || {
            total: action.payload.data?.length || 0,
            page: 1,
            limit: action.payload.data?.length || 10,
            pages: 1,
          };
      })
      .addCase(fetchMedicines.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to fetch medicines';
      })

      // Fetch Low Stock Medicines
      .addCase(fetchLowStockMedicines.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchLowStockMedicines.fulfilled, (state, action) => {
        state.loading = false;
        // Filter medicines to show only those with low stock kinds
        state.medicines = action.payload.data;
      })
      .addCase(fetchLowStockMedicines.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to fetch low stock medicines';
      })

      // Fetch Dispensing History
      .addCase(fetchDispensingHistory.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchDispensingHistory.fulfilled, (state, action) => {
        state.loading = false;
        state.dispensingHistory = action.payload.data;
        state.dispensingPagination =
          action.payload.pagination || state.dispensingPagination;
      })
      .addCase(fetchDispensingHistory.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to fetch dispensing history';
      })

      // Fetch Pharmacy Statistics
      .addCase(fetchPharmacyStatistics.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchPharmacyStatistics.fulfilled, (state, action) => {
        state.loading = false;
        state.statistics = action.payload.data;
      })
      .addCase(fetchPharmacyStatistics.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to fetch pharmacy statistics';
      })

      // Add Medicine
      .addCase(addMedicine.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(addMedicine.fulfilled, (state, action) => {
        state.loading = false;
        state.medicines.unshift(action.payload.data);
      })
      .addCase(addMedicine.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to add medicine';
      })
      .addCase(createMedicineByName.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(createMedicineByName.fulfilled, (state, action) => {
        state.loading = false;
        const created = action.payload.data as Medicine;
        if (!state.medicines.some((m) => m._id === created._id)) {
          state.medicines.unshift(created);
        }
      })
      .addCase(createMedicineByName.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to create medicine by name';
      })

      // Add Kind
      .addCase(addKind.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(addKind.fulfilled, (state, action) => {
        state.loading = false;
        const newKind = action.payload.data;
        const medicine = state.medicines.find(m => m._id === newKind.medicineId);
        if (medicine) {
          if (!medicine.kinds) medicine.kinds = [];
          medicine.kinds.push(newKind);
        }
        if (state.selectedMedicine && state.selectedMedicine._id === newKind.medicineId) {
          if (!state.selectedMedicine.kinds) state.selectedMedicine.kinds = [];
          state.selectedMedicine.kinds.push(newKind);
        }
      })
      .addCase(addKind.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to add kind';
      })

      // Update Kind Stock
      .addCase(updateKindStock.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateKindStock.fulfilled, (state, action) => {
        state.loading = false;
        const updatedKind = action.payload.data;
        state.medicines.forEach(medicine => {
          if (medicine.kinds) {
            const kindIndex = medicine.kinds.findIndex(k => k._id === updatedKind._id);
            if (kindIndex !== -1) {
              medicine.kinds[kindIndex] = updatedKind;
            }
          }
        });
        if (state.selectedMedicine && state.selectedMedicine.kinds) {
          const kindIndex = state.selectedMedicine.kinds.findIndex(k => k._id === updatedKind._id);
          if (kindIndex !== -1) {
            state.selectedMedicine.kinds[kindIndex] = updatedKind;
          }
        }
      })
      .addCase(updateKindStock.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to update kind stock';
      })

      // Update Kind
      .addCase(updateKind.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateKind.fulfilled, (state, action) => {
        state.loading = false;
        const updatedKind = action.payload.data;
        state.medicines.forEach(medicine => {
          if (medicine.kinds) {
            const kindIndex = medicine.kinds.findIndex(k => k._id === updatedKind._id);
            if (kindIndex !== -1) {
              medicine.kinds[kindIndex] = updatedKind;
            }
          }
        });
        if (state.selectedMedicine && state.selectedMedicine.kinds) {
          const kindIndex = state.selectedMedicine.kinds.findIndex(k => k._id === updatedKind._id);
          if (kindIndex !== -1) {
            state.selectedMedicine.kinds[kindIndex] = updatedKind;
          }
        }
      })
      .addCase(updateKind.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to update kind';
      })

      // Delete Kind
      .addCase(deleteKind.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(deleteKind.fulfilled, (state, action) => {
        state.loading = false;
        const deletedKindId = action.payload;
        state.medicines.forEach(medicine => {
          if (medicine.kinds) {
            medicine.kinds = medicine.kinds.filter(k => k._id !== deletedKindId);
          }
        });
        if (state.selectedMedicine && state.selectedMedicine.kinds) {
          state.selectedMedicine.kinds = state.selectedMedicine.kinds.filter(k => k._id !== deletedKindId);
        }
      })
      .addCase(deleteKind.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to delete kind';
      })

      // Dispense Medicine
      .addCase(dispenseMedicine.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(dispenseMedicine.fulfilled, (state, action) => {
        state.loading = false;
        const dispensedRecords = action.payload.data;
        if (Array.isArray(dispensedRecords)) {
          state.dispensingHistory.unshift(...dispensedRecords);
          dispensedRecords.forEach(dispensedRecord => {
            state.medicines.forEach(medicine => {
              if (medicine.kinds) {
                const kind = medicine.kinds.find(k => k._id === dispensedRecord.kindId);
                if (kind) {
                  kind.quantity -= dispensedRecord.quantity;
                }
              }
            });
          });
        }
      })
      .addCase(dispenseMedicine.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to dispense medicine';
      })

      // Update Dispensing
      .addCase(updateDispensing.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateDispensing.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(updateDispensing.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to update dispensing';
      })

      // Delete Dispensing
      .addCase(deleteDispensing.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(deleteDispensing.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(deleteDispensing.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to delete dispensing';
      })

      // Delete Medicine
      .addCase(deleteMedicine.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(deleteMedicine.fulfilled, (state, action) => {
        state.loading = false;
        state.medicines = state.medicines.filter(m => m._id !== action.payload);
        if (state.selectedMedicine && state.selectedMedicine._id === action.payload) {
          state.selectedMedicine = null;
        }
      })
      .addCase(deleteMedicine.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to delete medicine';
      });
  },
});

export const {
  setSelectedMedicine,
  setPharmacyFilters,
  clearPharmacyError,
  resetPharmacy,
  addMedicineOptimistic,
  replaceOptimisticMedicine,
} = pharmacySlice.actions;
export default pharmacySlice.reducer;