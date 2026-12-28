/** Stands in for react-native-worklets. There is only one thread here. */
export const scheduleOnRN = <T extends unknown[]>(run: (...given: T) => void, ...given: T) => run(...given);
