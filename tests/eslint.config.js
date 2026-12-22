// Seulement les vraies fautes (nom inconnu, code jamais atteint…), pas le style.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['js/vendor/**', '**/node_modules/**'] },
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser, ...globals.node, HTMLRewriter: 'readonly' } },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    rules: { ...js.configs.recommended.rules, 'no-unused-vars': 'off', 'no-empty': 'off', 'no-control-regex': 'off', 'no-useless-escape': 'off', 'no-irregular-whitespace': 'off',
      'no-use-before-define': ['error', { functions: false, classes: false, variables: false }],
      'preserve-caught-error': 'off', 'no-useless-assignment': 'off' },
  },
];
