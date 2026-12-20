// fe-eslint: chạy ESLint của chính frontend (eslint.config.js giữ nguyên) và CHỒNG THÊM các luật
// đo độ phức tạp / lồng nhau. Không ghi file cấu hình nào, không --fix.
// Chạy:  node scripts/scan/fe-eslint.mjs frontend > out.json
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const feDir = resolve(process.argv[2] ?? 'frontend')
const require = createRequire(join(feDir, 'package.json'))
const { ESLint } = require('eslint')

const eslint = new ESLint({
  cwd: feDir,
  fix: false,
  overrideConfigFile: join(feDir, 'eslint.config.js'),
  overrideConfig: [
    {
      files: ['src/**/*.{ts,tsx}'],
      ignores: ['src/**/*.test.{ts,tsx}', 'src/**/*.spec.{ts,tsx}', 'src/test/**', 'src/mocks/**'],
      rules: {
        complexity: ['warn', 15],
        'max-depth': ['warn', 4],
        'max-nested-callbacks': ['warn', 4],
        'max-params': ['warn', 5],
        'max-lines-per-function': ['warn', { max: 150, skipBlankLines: true, skipComments: true }],
        'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
        'no-await-in-loop': 'warn',
        'no-nested-ternary': 'warn',
        'no-unused-vars': 'off',
        '@typescript-eslint/no-unused-vars': 'warn',
      },
    },
  ],
})

const results = await eslint.lintFiles(['src'])
const slim = results
  .filter((r) => r.messages.length)
  .map((r) => ({
    file: r.filePath.slice(feDir.length + 1),
    messages: r.messages.map((m) => ({ rule: m.ruleId ?? 'parse', line: m.line, msg: m.message })),
  }))
process.stdout.write(JSON.stringify(slim))
