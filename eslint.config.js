const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      // The bundler only finds a file that ships with the app through `require`.
      '@typescript-eslint/no-require-imports': ['warn', { allow: ['\\.(bin|txt|json|wav|m4a|otf|ttf)$'] }],
    },
  },
  { ignores: ['dist/*', '.expo/*', 'coverage/*'] },
]);
