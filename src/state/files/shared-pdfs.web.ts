/** The browser preview gets no files from other apps. See shared-pdfs.ts. */

import type { SharedIn } from '@/domain/files/shared-in';

export const takePdf = (_address: string): boolean => false;
export const readPdfs = async (): Promise<SharedIn[]> => [];
export const setPdfDone = (_id: string, _isDone: boolean): void => {};
