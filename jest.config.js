module.exports = {
  preset: 'jest-expo/ios',
  testMatch: ['<rootDir>/tests/**/*.test.{ts,tsx}'],
  // The first run compiles every screen inside the first app test, which can pass 5 seconds.
  setupFiles: ['<rootDir>/tests/setup.ts'],
  testTimeout: 60_000,
  moduleNameMapper: {
    // In the app these are files to open, so a number stands in for them, as Metro does.
    '^@/assets/voices/(.*)$': '<rootDir>/tests/asset.ts',
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
};
