/** Which kind of phone this is, for the few words and habits that differ. Never for how much room there is. */

import { Platform } from 'react-native';

export const isAndroid = Platform.OS === 'android';

/** What the app calls the phone it runs on. */
export const phoneName = isAndroid ? 'phone' : 'iPhone';
