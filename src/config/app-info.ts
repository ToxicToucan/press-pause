import Constants, { ExecutionEnvironment } from 'expo-constants';

/**
 * The display name lives in app.json so a rename is a one-line change.
 * Never use it in file names, storage keys, record IDs or backup formats.
 */
export const appInfo = {
  name: Constants.expoConfig?.name ?? 'Game Journal',
  tagline: String(Constants.expoConfig?.extra?.tagline ?? ''),
  /** The game lookup server, without a slash at the end. Empty hides the lookup. */
  lookupUrl: String(process.env.EXPO_PUBLIC_LOOKUP_URL ?? Constants.expoConfig?.extra?.lookupUrl ?? ''),
  version: Constants.expoConfig?.version ?? 'unknown',
  isExpoGo: Constants.executionEnvironment === ExecutionEnvironment.StoreClient,
};
