import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['src/engine/**/*.{ts,tsx}'],
    languageOptions: {
      globals: globals.es2022,
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'src/engine must remain pure TypeScript with no React imports.' },
            { name: 'react-dom', message: 'src/engine must remain pure TypeScript with no React DOM imports.' },
            { name: 'react/jsx-runtime', message: 'src/engine must remain pure TypeScript.' },
            { name: 'react-dom/client', message: 'src/engine must remain pure TypeScript.' },
          ],
          patterns: [
            {
              group: [
                '../components/*',
                '../screens/*',
                '../state/*',
                '../themes/*',
                '../utils/*',
                '../hooks/*',
              ],
              message: 'src/engine must not depend on UI or browser modules.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'localStorage',
        'sessionStorage',
        'navigator',
        'location',
        'history',
        'performance',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'AudioContext',
      ],
    },
  },
);
