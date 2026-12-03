import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import betterTailwindcss from 'eslint-plugin-better-tailwindcss'
import { getDefaultSelectors } from 'eslint-plugin-better-tailwindcss/defaults'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// House style: plain hyphen "-" in all product text
const HOUSE_STYLE = [
  { selector: 'Literal[value=/—/]', message: 'Use a plain hyphen "-" (house style).' },
  { selector: 'TemplateElement[value.cooked=/—/]', message: 'Use a plain hyphen "-" (house style).' },
  { selector: 'JSXText[value=/—/]', message: 'Use a plain hyphen "-" (house style).' },
]

// Where Tailwind classes live besides className and cn()/tv(): constants, object maps and helper arguments.
// Constants are found by name, so a new one needs one of these endings (or its own entry).
const STRINGS = [{ type: 'strings' }]
const OBJECT_VALUES = [{ type: 'objectValues' }]
const CLASS_SELECTORS = [
  {
    kind: 'variable',
    name: '^(?:[A-Z]+_)*(?:CARD|TH|TD|ROW|LINE|GRID|BOX|ITEM|CHIP|PILL|DOT|TRACK|ICON|DIVIDER|HEAD|TITLE|HINT|LABEL|VALUE|META|SECTION|INSTRUCTIONS|SMALL|TOGGLE|READ_ONLY|FOCUS_ON_DARK)$',
    match: STRINGS,
  },
  { kind: 'variable', name: '^SELECTED_[A-Z]+$', match: STRINGS },
  { kind: 'variable', name: '^.+(?:Class|Cell|Grid)$|^navButton$', match: STRINGS },
  { kind: 'variable', name: '^.+(?:_CLASS|Class)$|^(?:urgencyCard|widths)$', match: OBJECT_VALUES },
  { kind: 'variable', name: '^hblColumns$', match: [{ type: 'objectValues', path: '^.*width$' }] },
  { kind: 'variable', name: '^lifetimeTiles$', match: [{ type: 'objectValues', path: '^.*color$' }] },
  { kind: 'variable', name: '^chaseTone$', match: [{ type: 'anonymousFunctionReturn', match: OBJECT_VALUES }] },
  { kind: 'callee', name: '^roGroup$', targetArgument: 1, match: STRINGS },
  { kind: 'callee', name: '^hSection$', targetArgument: 3, match: STRINGS },
  { kind: 'attribute', name: '^.+ClassName$', match: STRINGS },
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
          selector: "JSXOpeningElement[name.name=/^(input|Input)$/] > JSXAttribute[name.name='type'] Literal[value=/^(date|time|checkbox|radio|file)$/]",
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
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}'], // tests pass made-up class names
    plugins: { 'better-tailwindcss': betterTailwindcss },
    settings: {
      'better-tailwindcss': {
        entryPoint: 'src/styles/app.css',
        detectComponentClasses: true,
        selectors: [...getDefaultSelectors(), ...CLASS_SELECTORS],
      },
    },
    rules: {
      'better-tailwindcss/no-conflicting-classes': 'error',
      // ui-*: unstyled hook classes on the shared components
      'better-tailwindcss/no-unknown-classes': ['error', { ignore: ['^ui-'] }],
      'better-tailwindcss/no-duplicate-classes': 'error',
      'better-tailwindcss/enforce-consistent-class-order': 'warn',
    },
  },
  {
    // Unused component that still has its legacy class names
    files: ['src/components/shared/WorkflowStepper.tsx'],
    rules: { 'better-tailwindcss/no-unknown-classes': 'off' },
  },
])
