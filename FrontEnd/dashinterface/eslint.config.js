import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// House style: plain hyphen "-" in all product text
const HOUSE_STYLE = [
  { selector: 'Literal[value=/—/]', message: 'Use a plain hyphen "-" (house style).' },
  { selector: 'TemplateElement[value.cooked=/—/]', message: 'Use a plain hyphen "-" (house style).' },
  { selector: 'JSXText[value=/—/]', message: 'Use a plain hyphen "-" (house style).' },
]

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // Same convention TypeScript uses: a leading underscore marks an intentionally unused name
      '@typescript-eslint/no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        destructuredArrayIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
      }],
      'no-restricted-syntax': ['error', ...HOUSE_STYLE],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/components/ui/**'],
    rules: {
      // Replaces the options above rather than adding to them, so HOUSE_STYLE is repeated
      'no-restricted-syntax': ['error',
        ...HOUSE_STYLE,
        { selector: "JSXOpeningElement[name.name='select']", message: 'Use <Select> from components/ui.' },
        { selector: "JSXOpeningElement[name.name='datalist']", message: 'Use <ComboBox> from components/ui.' },
        {
          selector: "JSXOpeningElement[name.name='input'] > JSXAttribute[name.name='type'] Literal[value=/^(date|time|checkbox|radio|file)$/]",
          message: 'Use the components/ui equivalent (DatePicker, TimeField, Checkbox, Radio, FileButton).',
        },
        { selector: "CallExpression[callee.name='alert'], CallExpression[callee.property.name='alert']", message: 'Use onFlash.' },
        {
          selector: 'CallExpression[callee.object.name=/^(window|globalThis)$/][callee.property.name=/^(confirm|prompt)$/]',
          message: 'Use <Modal> from components/ui.',
        },
      ],
      'no-restricted-globals': ['error',
        { name: 'confirm', message: 'Use <Modal> from components/ui.' },
        { name: 'prompt', message: 'Use <Modal> from components/ui.' },
      ],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    ignores: ['src/lib/cn.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['tailwind-variants', 'tailwind-variants/*'], message: 'Use the project `tv` from src/lib/cn (it knows the theme tokens).' }],
      }],
    },
  },
])
