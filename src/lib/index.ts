// Library entrypoint for shared utilities and helpers.
// Move small helper modules here as the project grows.

export { useAppDispatch, useAppSelector } from '../store/hooks';
export { store } from '../store';
export { queryClient } from './queryClient';
export {
  queryKeys,
  useAdultPatientsQuery,
  usePediatricPatientsQuery,
  useLabStatisticsQuery,
  useClinicStatisticsQuery,
  useMedicinesQuery,
  useAuditLogsQuery,
} from './queries';
