import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { apiFetchJson } from '../../lib/api';

// Types
export interface CommonData {
  adultComplaints: string[];
  pediatricComplaints: string[];
  educationOptions: string[];
}

// Initial state with common data
const initialState: CommonData = {
  adultComplaints: [
    "Headache",
    "Fever",
    "Cough",
    "Chest Pain",
    "Abdominal Pain",
    "Back Pain",
    "Joint Pain",
    "Fatigue",
    "Dizziness",
    "Nausea",
    "Vomiting",
    "Diarrhea",
    "Constipation",
    "Shortness of Breath",
    "Palpitations",
    "Hypertension",
    "Diabetes",
    "Skin Rash",
    "Eye Pain",
    "Blurred Vision",
    "Ear Pain",
    "Sore Throat",
    "Dental Pain",
    "Toothache",
    "Weakness",
    "Weight Loss",
    "Loss of Appetite"
  ],
  pediatricComplaints: [
    "Fever",
    "Cough",
    "Ear Infection",
    "Skin Rash",
    "Asthma",
    "Diarrhea",
    "Vomiting",
    "Abdominal Pain",
    "Constipation",
    "Dental Pain",
    "Growth Concerns",
    "Developmental Delay",
    "Poor Feeding",
    "Jaundice",
    "Seizures",
    "Headache",
    "Malnutrition",
    "Anemia",
    "Respiratory Distress"
  ],
  educationOptions: [
    "Illiterate",
    "Read and Write",
    "Primary",
    "Preparatory",
    "Secondary",
    "University",
    "Postgraduate"
  ]
};

export const fetchAdultComplaints = createAsyncThunk('common/fetchAdultComplaints', async () => {
  return apiFetchJson<string[]>('/api/v1/common/complaints/adult');
});

export const saveAdultComplaint = createAsyncThunk('common/saveAdultComplaint', async (complaint: string) => {
  await apiFetchJson<{ data: string }>('/api/v1/common/complaints/adult', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ complaint }),
  });
  return complaint;
});

export const fetchPediatricComplaints = createAsyncThunk('common/fetchPediatricComplaints', async (_, { rejectWithValue }) => {
  try {
    console.log('Fetching pediatric complaints from API...');
    const complaints = await apiFetchJson<string[]>('/api/v1/common/complaints/pediatric');
    console.log('Pediatric complaints fetched:', complaints);
    return complaints;
  } catch (err) {
    console.error('Error fetching pediatric complaints:', err);
    return rejectWithValue(err instanceof Error ? err.message : 'Unknown error');
  }
});

export const savePediatricComplaint = createAsyncThunk('common/savePediatricComplaint', async (complaint: string, { rejectWithValue }) => {
  try {
    console.log('Saving pediatric complaint to API:', complaint);
    const response = await apiFetchJson<{ data: string }>('/api/v1/common/complaints/pediatric', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ complaint }),
    });
    console.log('Complaint saved successfully from API:', response);
    return complaint;
  } catch (err) {
    console.error('Error saving complaint:', err);
    return rejectWithValue(err instanceof Error ? err.message : 'Unknown error');
  }
});

const commonSlice = createSlice({
  name: 'common',
  initialState,
  reducers: {
    addAdultComplaint: (state, action) => {
      if (!state.adultComplaints.includes(action.payload)) {
        state.adultComplaints.push(action.payload);
      }
    },
    addPediatricComplaint: (state, action) => {
      if (!state.pediatricComplaints.includes(action.payload)) {
        state.pediatricComplaints.push(action.payload);
      }
    },
    addEducationOption: (state, action) => {
      if (!state.educationOptions.includes(action.payload)) {
        state.educationOptions.push(action.payload);
      }
    },
  },
  extraReducers: (builder) => {
    builder.addCase(fetchAdultComplaints.fulfilled, (state, action) => {
      action.payload.forEach((item) => {
        if (!state.adultComplaints.includes(item)) {
          state.adultComplaints.push(item);
        }
      });
    });
    builder.addCase(saveAdultComplaint.fulfilled, (state, action) => {
      if (!state.adultComplaints.includes(action.payload)) {
        state.adultComplaints.push(action.payload);
      }
    });
    builder.addCase(fetchPediatricComplaints.fulfilled, (state, action) => {
      action.payload.forEach((item) => {
        if (!state.pediatricComplaints.includes(item)) {
          state.pediatricComplaints.push(item);
        }
      });
    });
    builder.addCase(savePediatricComplaint.fulfilled, (state, action) => {
      if (!state.pediatricComplaints.includes(action.payload)) {
        state.pediatricComplaints.push(action.payload);
      }
    });
  },
});

export const { addAdultComplaint, addPediatricComplaint, addEducationOption } = commonSlice.actions;
export default commonSlice.reducer;