import { configureStore } from '@reduxjs/toolkit';
import { patientsSlice, labsSlice, pharmacySlice, clinicsSlice, uiSlice, commonSlice, authSlice, clinicCatalogSlice } from './slices';

export const store = configureStore({
  reducer: {
    auth: authSlice,
    patients: patientsSlice,
    labs: labsSlice,
    pharmacy: pharmacySlice,
    clinics: clinicsSlice,
    ui: uiSlice,
    common: commonSlice,
    clinicCatalog: clinicCatalogSlice,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ['persist/PERSIST', 'persist/REHYDRATE'],
      },
    }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;