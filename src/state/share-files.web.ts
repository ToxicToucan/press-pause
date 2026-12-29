import type { Parcel } from '@/domain/files/shared-in';

/** A browser has no share sheet to be in. */
export const canShareIn = false;
export const readParcels = async (): Promise<Parcel[]> => [];
export const setParcelDone = (): void => undefined;
