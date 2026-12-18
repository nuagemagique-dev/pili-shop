#!/usr/bin/env node
/*
 * Fails on a regular-expression lookbehind (`(?<=...)`, `(?<!...)`) in code that ships to the browser.
 *
 * Safari before 16.4 (iOS 15 and early iOS 16, still common on older iPhones) cannot parse a lookbehind. A regex
 * literal is parsed with the module that holds it, so one lookbehind anywhere makes the whole chunk fail to load and the
 * page goes down with it: YGFLIEGE-CORE-1, 500 "Invalid regular expression: invalid group specifier name" events from
 * one iPhone on iOS 15 in ten minutes. Write "not after X" as `(?:^|[^X])` instead (fine when the regex is only
 * `test`ed), or check the previous character in code.
 *
 * Tests, e2e specs and server-only code (server/, *.server.ts) never run in the visitor's browser and are skipped.
 */

import { readdir, readFile } from 'node:fs/promises'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const roots = [join(repoRoot, 'layers/engine'), join(repoRoot, 'apps')]
const skipDirs = new Set(['node_modules', '.nuxt', '.output', '.data', 'e2e', 'server'])
const skipFiles = [/\.test\.(?:ts|mts|mjs|js)$/u, /\.server\.ts$/u, /(?:^|\/)nuxt\.config\.ts$/u]
const codeExts = new Set(['.ts', '.vue', '.js', '.mjs'])

// The two group openers, in a regex literal or in a string given to RegExp (where it is written the same way).
const lookbehind = /\(\?<[=!]/u

async function* walk(dir) {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const e of entries) {
    if (skipDirs.has(e.name)) continue
    const p = join(dir, e.name)
    if (e.isDirectory()) yield* walk(p)
    else yield p
  }
}

const problems = []
for (const root of roots) {
  for await (const file of walk(root)) {
    if (!codeExts.has(extname(file))) continue
    const rel = relative(repoRoot, file)
    if (skipFiles.some((re) => re.test(rel))) continue
    const lines = (await readFile(file, 'utf8')).split('\n')
    lines.forEach((text, i) => {
      const trimmed = text.trim()
      // Comments may name the syntax (this check's own explanation in ingredientIcons.ts does).
      if (trimmed.startsWith('*') || trimmed.startsWith('//') || trimmed.startsWith('/*')) return
      if (lookbehind.test(text)) problems.push(`${rel}:${i + 1}  ${trimmed.slice(0, 120)}`)
    })
  }
}

if (problems.length) {
  console.error(`regex-lookbehind: ${problems.length} lookbehind(s) in browser code:\n`)
  for (const p of problems) console.error(`  ${p}`)
  console.error(
    '\nFix: Safari < 16.4 cannot parse a lookbehind and drops the whole chunk. Use (?:^|[^X]) or a check in code.',
  )
  process.exit(1)
}
console.log('regex-lookbehind: no lookbehind in browser code ✓')
