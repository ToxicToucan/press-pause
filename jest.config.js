const jestExpo = require('jest-expo/ios/jest-preset');

// The builds go through the React Compiler, which keeps what a page worked out until something it
// uses changes. The tests run the same code, or a page that never changes again would pass here.
const scripts = '\\.[jt]sx?$';
const [babelJest, babel] = jestExpo.transform[scripts];

module.exports = {
  preset: 'jest-expo/ios',
  transform: {
    ...jestExpo.transform,
    [scripts]: [babelJest, { ...babel, caller: { ...babel.caller, supportsReactCompiler: true } }],
  },
  testMatch: ['<rootDir>/tests/**/*.test.{ts,tsx}'],
  // Published only as modules, which Jest can't read by itself.
  transformIgnorePatterns: jestExpo.transformIgnorePatterns.map((one) =>
    one.replace('(.pnpm|', '(.pnpm|@noble|'),
  ),
  setupFiles: ['<rootDir>/tests/setup.ts'],
  // The first run compiles every screen inside the first app test, which can pass 5 seconds.
  testTimeout: 60_000,
  moduleNameMapper: {
    '^react-native-worklets$': '<rootDir>/tests/worklets.ts',
    '^react-native-reanimated$': '<rootDir>/tests/reanimated-entry.ts',
    '^react-native-reanimated/mock$': '<rootDir>/tests/reanimated.ts',
    // In the app these are files to open, so a number stands in for them, as Metro does.
    '^@/assets/voices/(.*)$': '<rootDir>/tests/asset.ts',
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
};
