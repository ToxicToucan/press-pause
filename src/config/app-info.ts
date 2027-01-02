/** The app's name and version. */

import Constants, { ExecutionEnvironment } from 'expo-constants';

import { isAndroid } from './phone';

/**
 * The display name lives in app.json so a rename is a one-line change.
 * Never use it in file names, storage keys, record IDs or backup formats.
 */
export const appInfo = {
  name: Constants.expoConfig?.name ?? 'Game Journal',
  tagline: String(Constants.expoConfig?.extra?.tagline ?? ''),
  /** The game lookup server, without a slash at the end. Empty hides the lookup. */
  lookupUrl: String(process.env.EXPO_PUBLIC_LOOKUP_URL ?? Constants.expoConfig?.extra?.lookupUrl ?? ''),
  /** The sync server, the same way. Empty hides the sync. docs/SYNC.md says how to set it up. */
  syncUrl: String(process.env.EXPO_PUBLIC_SYNC_URL ?? Constants.expoConfig?.extra?.syncUrl ?? ''),
  /** Where problem reports go. Everyone can see it. Empty lets the player pick from the share sheet. */
  reportEmail: String(Constants.expoConfig?.extra?.reportEmail ?? ''),
  /** What links into the app start with. Players put these in shortcuts, so it can't change. */
  scheme: String(Constants.expoConfig?.scheme ?? ''),
  /** Who YouTube is told is showing its player. It asks apps for this. */
  appId: Constants.expoConfig?.ios?.bundleIdentifier ?? 'app',
  version: Constants.expoConfig?.version ?? 'unknown',
  /** Written into app.json by the workflow that makes the build. */
  build:
    (isAndroid
      ? Constants.expoConfig?.android?.versionCode?.toString()
      : Constants.expoConfig?.ios?.buildNumber) ?? null,
  isExpoGo: Constants.executionEnvironment === ExecutionEnvironment.StoreClient,
};

/**
 * True in the copies for the owner and invited friends, and false in one that is sold. It shows the page with
 * what still has to be tried on a phone, and the one about moving from the sideloaded app. The workflow
 * for the App Store turns it off together with the lookup, in `ownersCopy` of app.json.
 */
export const isOwnersCopy = Constants.expoConfig?.extra?.ownersCopy === true;
