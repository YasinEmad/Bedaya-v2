import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { apiFetchJson } from '../../lib/api';
import type { ClinicVisit } from './clinicsSlice';

type ClinicType = ClinicVisit['clinicType'];

interface ClinicCatalogState {
  diagnosesByClinic: Record<string, string[]>;
  loading: boolean;
  error: string | null;
}

const initialState: ClinicCatalogState = {
  diagnosesByClinic: {},
  loading: false,
  error: null,
};

type CatalogResponse = {
  data: string[];
};

type CatalogValueResponse = {
  data: string;
};

export const fetchClinicDiagnoses = createAsyncThunk(
  'clinicCatalog/fetchClinicDiagnoses',
  async (clinicType: ClinicType) => {
    const response = await apiFetchJson<CatalogResponse>(
      `/api/v1/common/clinic-catalog/${clinicType}/diagnoses`,
    );
    return { clinicType, items: response.data };
  },
);

export const saveClinicDiagnosis = createAsyncThunk(
  'clinicCatalog/saveClinicDiagnosis',
  async ({ clinicType, value }: { clinicType: ClinicType; value: string }) => {
    const response = await apiFetchJson<CatalogValueResponse>(
      `/api/v1/common/clinic-catalog/${clinicType}/diagnoses`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value }),
      },
    );
    return { clinicType, value: response.data };
  },
);

export const deleteClinicDiagnosis = createAsyncThunk(
  'clinicCatalog/deleteClinicDiagnosis',
  async ({ clinicType, value }: { clinicType: ClinicType; value: string }) => {
    await apiFetchJson(
      `/api/v1/common/clinic-catalog/${clinicType}/diagnoses`,
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value }),
      },
    );
    return { clinicType, value };
  },
);

function appendUniqueByCase(items: string[], value: string) {
  if (items.some((item) => item.toLowerCase() === value.toLowerCase())) {
    return items;
  }
  return [...items, value].sort((a, b) => a.localeCompare(b));
}

const clinicCatalogSlice = createSlice({
  name: 'clinicCatalog',
  initialState,
  reducers: {
    clearClinicCatalogError: (state) => {
      state.error = null;
    },
    addDiagnosisOptimistic: (
      state,
      action: PayloadAction<{ clinicType: ClinicType; value: string }>,
    ) => {
      const current = state.diagnosesByClinic[action.payload.clinicType] ?? [];
      state.diagnosesByClinic[action.payload.clinicType] = appendUniqueByCase(
        current,
        action.payload.value,
      );
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchClinicDiagnoses.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchClinicDiagnoses.fulfilled, (state, action) => {
        state.loading = false;
        state.diagnosesByClinic[action.payload.clinicType] = action.payload.items;
      })
      .addCase(fetchClinicDiagnoses.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message ?? 'Failed to fetch diagnosis catalog';
      })
      .addCase(saveClinicDiagnosis.fulfilled, (state, action) => {
        const current = state.diagnosesByClinic[action.payload.clinicType] ?? [];
        state.diagnosesByClinic[action.payload.clinicType] = appendUniqueByCase(
          current,
          action.payload.value,
        );
      })
      .addCase(deleteClinicDiagnosis.fulfilled, (state, action) => {
        const current = state.diagnosesByClinic[action.payload.clinicType] ?? [];
        state.diagnosesByClinic[action.payload.clinicType] = current.filter(
          (item) => item.toLowerCase() !== action.payload.value.toLowerCase(),
        );
      });
  },
});

export const { clearClinicCatalogError, addDiagnosisOptimistic } = clinicCatalogSlice.actions;
export default clinicCatalogSlice.reducer;
