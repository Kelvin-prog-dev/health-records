import type { Href } from 'expo-router';

/** Links to dynamic screens, in one place. */
export const patientHref = (id: string) => `/patient/${id}` as Href;
export const editPatientHref = (id: string) => `/patient/${id}/edit` as Href;
