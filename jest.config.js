module.exports = {
  preset: 'jest-expo/ios',
  testMatch: ['<rootDir>/tests/**/*.test.{ts,tsx}'],
  // The first run compiles every screen inside the first app test, which can pass 5 seconds.
  testTimeout: 60_000,
  moduleNameMapper: {
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
};
