/** What the browser preview uses in place of share-files.ts. The bundler picks it because of `.web` in its name. */

import type { Parcel } from '@/domain/files/shared-in';

/** A browser has no share sheet to be in. */
export const canShareIn = false;
export const readParcels = async (): Promise<Parcel[]> => [];
export const setParcelDone = (): void => undefined;
