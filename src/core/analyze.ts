/**
 * Repo scanner. Deterministic, no AI: reads files, parses imports and exports with
 * per-language patterns, groups files into modules and works out how they connect.
 */

import type { FileNode, ModuleEdge, ModuleInfo, RepoAnalysis, RepoFile, RepoSource } from './types'

const LANG_BY_EXT: Record<string, string> = {
  ts: 'TypeScript', tsx: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript',
  js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin', rb: 'Ruby',
  php: 'PHP', cs: 'C#', swift: 'Swift', c: 'C', h: 'C', cpp: 'C++', hpp: 'C++',
  sol: 'Solidity', vue: 'Vue', svelte: 'Svelte', dart: 'Dart', scala: 'Scala',
}

const SKIP_DIR = /(^|\/)(node_modules|dist|build|out|vendor|\.git|\.next|\.nuxt|coverage|target|__pycache__|\.venv|venv|bower_components|\.turbo|\.cache)(\/|$)/
const SKIP_FILE = /(\.min\.(js|css)$|\.map$|\.lock$|-lock\.(json|yaml)$|\.d\.ts$|\.snap$)/
const TEST_RE = /(^|\/)(__tests__|tests?|spec|e2e)(\/)|\.(test|spec)\.[a-z]+$|_test\.(go|py)$|(^|\/)test_[^/]+\.py$/
const JS_EXT = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.vue', '.svelte']

export function extOf(path: string): string {
  const m = path.match(/\.([a-z0-9]+)$/i)
  return m ? m[1].toLowerCase() : ''
}

export function languageOf(path: string): string | null {
  return LANG_BY_EXT[extOf(path)] ?? null
}

export function isTestPath(path: string): boolean {
  return TEST_RE.test(path)
}

/** Which files are worth reading: code first, shallow paths first, capped. */
export function pickFiles(all: RepoFile[], max: number): RepoFile[] {
  const code = all.filter(
    (f) => !SKIP_DIR.test(f.path) && !SKIP_FILE.test(f.path) && languageOf(f.path) && f.size < 200_000
  )
  const rank = (f: RepoFile) => {
    let s = f.path.split('/').length * 10
    if (/^(src|lib|app|packages|cmd|internal|pkg|server|api)\//.test(f.path)) s -= 15
    if (isTestPath(f.path)) s += 25
    return s
  }
  return code.sort((a, b) => rank(a) - rank(b) || a.path.localeCompare(b.path)).slice(0, max)
}

/** Module = the folder that best describes a file's job. */
export function moduleOf(path: string): string {
  const parts = path.split('/')
  if (parts.length === 1) return '(root)'
  const container = /^(src|lib|app|apps|packages|internal|pkg|cmd|server|client|source)$/
  if (container.test(parts[0]) && parts.length > 2) return `${parts[0]}/${parts[1]}`
  return parts[0]
}

const ROLES: Array<[RegExp, string]> = [
  [/(^|\/)(app|application|main|server|kernel|__init__|index|mod|lib)$/i, 'Main object and public API'],
  [/(^|\/)(ctx|context|globals|signals|events?)$/i, 'Shared context and events'],
  [/(^|\/)(json|serializ\w*|encod\w*|pars\w+|format\w*)$/i, 'Parsing and serialization'],
  [/(^|\/)(sessions?|cookies?|cache)$/i, 'Sessions and caching'],
  [/(^|\/)(logging|log|logger|debug\w*)$/i, 'Logging and debugging'],
  [/(^|\/)(testing|test_?utils)$/i, 'Test helpers'],
  [/(^|\/)(components?|ui|views?|pages|screens|widgets|layouts?|templat\w*)$/i, 'UI, views and templates'],
  [/(^|\/)(routes?|controllers?|handlers?|api|endpoints|resolvers)$/i, 'HTTP routes and request handlers'],
  [/(^|\/)(models?|schemas?|entities|db|database|migrations|prisma|orm)$/i, 'Data models and storage'],
  [/(^|\/)(services?|domain|usecases|core|engine)$/i, 'Core logic and services'],
  [/(^|\/)(utils?|helpers?|lib|common|shared)$/i, 'Shared helpers'],
  [/(^|\/)(hooks?)$/i, 'Reusable hooks'],
  [/(^|\/)(store|state|redux|context|reducers?)$/i, 'App state'],
  [/(^|\/)(config|configs|settings|env)$/i, 'Configuration'],
  [/(^|\/)(cmd|cli|bin|scripts?)$/i, 'Command-line entry points and scripts'],
  [/(^|\/)(tests?|__tests__|spec|e2e)$/i, 'Tests'],
  [/(^|\/)(types?|interfaces|typings|dto)$/i, 'Shared types'],
  [/(^|\/)(middlewares?|auth|guards?|security)$/i, 'Auth and middleware'],
  [/(^|\/)(docs?|examples?)$/i, 'Docs and examples'],
  [/(^|\/)(contracts?)$/i, 'Smart contracts'],
  [/(^|\/)(data|fixtures|mocks?|seeds?)$/i, 'Sample data and fixtures'],
  [/(^|\/)(assets|static|public|styles?)$/i, 'Static assets and styles'],
]

function roleOf(name: string): string {
  if (name === '(root)') return 'Top-level files and config'
  for (const [re, role] of ROLES) if (re.test(name)) return role
  return 'Feature code'
}

// ─── Parsing ──────────────────────────────────────────────────────────────────

export function parseImports(path: string, src: string): string[] {
  const lang = languageOf(path)
  const out: string[] = []
  const push = (m: RegExpMatchArray | null, i = 1) => m && m[i] && out.push(m[i])
  if (lang === 'TypeScript' || lang === 'JavaScript' || lang === 'Vue' || lang === 'Svelte') {
    for (const m of src.matchAll(/(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]/g)) push(m)
    for (const m of src.matchAll(/import\s*['"]([^'"]+)['"]/g)) push(m)
    for (const m of src.matchAll(/(?:require|import)\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) push(m)
  } else if (lang === 'Python') {
    for (const m of src.matchAll(/^\s*from\s+([.\w]+)\s+import\s/gm)) push(m)
    for (const m of src.matchAll(/^\s*import\s+([\w.]+(?:\s*,\s*[\w.]+)*)/gm)) out.push(...m[1].split(/\s*,\s*/))
  } else if (lang === 'Go') {
    for (const m of src.matchAll(/import\s*\(([\s\S]*?)\)/g)) for (const q of m[1].matchAll(/"([^"]+)"/g)) out.push(q[1])
    for (const m of src.matchAll(/import\s+(?:\w+\s+)?"([^"]+)"/g)) push(m)
  } else if (lang === 'Rust') {
    for (const m of src.matchAll(/^\s*(?:pub\s+)?mod\s+(\w+)\s*;/gm)) out.push(`mod:${m[1]}`)
    for (const m of src.matchAll(/^\s*use\s+crate::([\w:]+)/gm)) out.push(`crate:${m[1]}`)
  }
  return [...new Set(out)]
}

export function parseExports(path: string, src: string): string[] {
  const lang = languageOf(path)
  const out: string[] = []
  if (lang === 'TypeScript' || lang === 'JavaScript') {
    for (const m of src.matchAll(/export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let|var|interface|type|enum)\s+([A-Za-z_$][\w$]*)/g)) out.push(m[1])
    // CommonJS: exports.name = …, module.exports.name = …, and top-level function declarations
    for (const m of src.matchAll(/^(?:module\.)?exports\.([A-Za-z_$][\w$]*)\s*=/gm)) out.push(m[1])
    for (const m of src.matchAll(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/gm)) out.push(m[1])
    for (const m of src.matchAll(/export\s*\{([^}]+)\}/g)) for (const n of m[1].split(',')) {
      const name = n.trim().split(/\s+as\s+/).pop()?.trim()
      if (name && /^[A-Za-z_$][\w$]*$/.test(name)) out.push(name)
    }
    // route definitions: app.get('/path', ...) — the path must start with "/" so app.get('setting') is not a route
    for (const m of src.matchAll(/\b(?:app|router|server|api)\.(get|post|put|patch|delete)\(\s*['"`](\/[^'"`]*)/g)) out.push(`${m[1].toUpperCase()} ${m[2]}`)
  } else if (lang === 'Python') {
    for (const m of src.matchAll(/^(?:async\s+)?def\s+([A-Za-z]\w*)|^class\s+([A-Za-z]\w*)/gm)) out.push(m[1] ?? m[2])
    for (const m of src.matchAll(/@\w+\.(get|post|put|patch|delete|route)\(\s*['"]([^'"]+)/g)) out.push(`${m[1].toUpperCase()} ${m[2]}`)
  } else if (lang === 'Go') {
    for (const m of src.matchAll(/^func\s+(?:\([^)]*\)\s*)?([A-Z]\w*)/gm)) out.push(m[1])
    for (const m of src.matchAll(/^type\s+([A-Z]\w*)/gm)) out.push(m[1])
  } else if (lang === 'Rust') {
    for (const m of src.matchAll(/^\s*pub\s+(?:async\s+)?(?:fn|struct|enum|trait)\s+(\w+)/gm)) out.push(m[1])
  } else if (lang === 'Java' || lang === 'Kotlin' || lang === 'C#') {
    for (const m of src.matchAll(/(?:public\s+)?(?:class|interface|enum|object|record)\s+([A-Z]\w*)/g)) out.push(m[1])
  } else if (lang === 'Solidity') {
    for (const m of src.matchAll(/^\s*(?:contract|library|interface)\s+(\w+)/gm)) out.push(m[1])
  }
  return [...new Set(out)].slice(0, 30)
}

/** Turn an import string into a repo path, if it points inside the repo. */
export function resolveImport(from: string, spec: string, paths: Set<string>, goModule?: string): string | null {
  const lang = languageOf(from)
  const dir = from.split('/').slice(0, -1)
  const tryPaths = (base: string, exts: string[]) => {
    for (const e of ['', ...exts]) if (paths.has(base + e)) return base + e
    for (const e of exts) if (paths.has(`${base}/index${e}`)) return `${base}/index${e}`
    return null
  }
  if (lang === 'Python') {
    let mod = spec
    let baseDir: string[] = []
    if (spec.startsWith('.')) {
      const dots = spec.match(/^\.+/)![0].length
      baseDir = dir.slice(0, dir.length - (dots - 1))
      mod = spec.slice(dots)
    }
    const rel = [...baseDir, ...mod.split('.').filter(Boolean)].join('/')
    const cands = [`${rel}.py`, `${rel}/__init__.py`]
    // absolute imports may be rooted at src/ or the top folder
    if (!spec.startsWith('.')) cands.push(`src/${rel}.py`, `src/${rel}/__init__.py`)
    return cands.find((c) => paths.has(c)) ?? null
  }
  if (lang === 'Go') {
    if (!goModule || !spec.startsWith(goModule)) return null
    const pkgDir = spec.slice(goModule.length).replace(/^\//, '')
    for (const p of paths) if (p.startsWith(pkgDir + '/') && p.endsWith('.go') && !p.slice(pkgDir.length + 1).includes('/')) return p
    return null
  }
  if (lang === 'Rust') {
    const name = spec.replace(/^(mod|crate):/, '').split('::')[0]
    const base = spec.startsWith('mod:') ? [...dir, name].join('/') : `src/${name}`
    return [`${base}.rs`, `${base}/mod.rs`].find((c) => paths.has(c)) ?? null
  }
  // JS / TS
  let base: string | null = null
  if (spec.startsWith('.')) {
    const parts = [...dir]
    for (const seg of spec.split('/')) {
      if (seg === '..') parts.pop()
      else if (seg !== '.') parts.push(seg)
    }
    base = parts.join('/')
  } else if (spec.startsWith('@/') || spec.startsWith('~/')) {
    base = `src/${spec.slice(2)}`
  } else if (spec.startsWith('src/')) {
    base = spec
  }
  if (base === null) return null
  return tryPaths(base.replace(/\.(js|jsx|mjs)$/, ''), JS_EXT) ?? tryPaths(base, JS_EXT)
}

// ─── Framework detection ──────────────────────────────────────────────────────

const FRAMEWORKS: Array<[RegExp, string]> = [
  [/"next"/, 'Next.js'], [/"react"/, 'React'], [/"vue"/, 'Vue'], [/"svelte"/, 'Svelte'],
  [/"@angular\/core"/, 'Angular'], [/"express"/, 'Express'], [/"fastify"/, 'Fastify'],
  [/"@nestjs\/core"/, 'NestJS'], [/"koa"/, 'Koa'], [/"hono"/, 'Hono'], [/"vite"/, 'Vite'],
  [/"prisma"|"@prisma\/client"/, 'Prisma'], [/"mongoose"/, 'Mongoose'], [/"typeorm"/, 'TypeORM'],
  [/"jest"/, 'Jest'], [/"vitest"/, 'Vitest'], [/"mocha"/, 'Mocha'], [/"electron"/, 'Electron'],
  [/"hardhat"/, 'Hardhat'], [/"ethers"/, 'ethers.js'], [/"tailwindcss"/, 'Tailwind CSS'],
  [/"graphql"/, 'GraphQL'], [/"socket\.io"/, 'Socket.IO'], [/"@modelcontextprotocol\/sdk"/, 'MCP SDK'],
]
const PY_FRAMEWORKS: Array<[RegExp, string]> = [
  [/django/i, 'Django'], [/fastapi/i, 'FastAPI'], [/flask/i, 'Flask'], [/pytest/i, 'pytest'],
  [/sqlalchemy/i, 'SQLAlchemy'], [/pydantic/i, 'Pydantic'], [/torch/i, 'PyTorch'],
]

// ─── Main ─────────────────────────────────────────────────────────────────────

export interface AnalyzeOptions {
  maxFiles?: number
  concurrency?: number
  onProgress?: (done: number, total: number) => void
}

export interface ScanResult {
  analysis: RepoAnalysis
  /** Contents of every scanned file, reused for issue matching without a second download. */
  contents: Map<string, string>
}

export async function analyzeRepo(source: RepoSource, opts: AnalyzeOptions = {}): Promise<ScanResult> {
  const all = await source.listFiles()
  const picked = pickFiles(all, opts.maxFiles ?? 300)
  const allPaths = new Set(all.map((f) => f.path))

  // read manifests and README alongside code
  const manifestNames = ['package.json', 'pyproject.toml', 'requirements.txt', 'go.mod', 'Cargo.toml']
  const readme = all.find((f) => /^readme(\.md|\.rst|\.txt)?$/i.test(f.path))
  const [manifests, readmeText] = await Promise.all([
    Promise.all(manifestNames.map(async (n) => [n, allPaths.has(n) ? await source.readFile(n) : null] as const)),
    readme ? source.readFile(readme.path) : Promise.resolve(null),
  ])
  const manifest = Object.fromEntries(manifests.filter(([, v]) => v)) as Record<string, string>
  const goModule = manifest['go.mod']?.match(/^module\s+(\S+)/m)?.[1]

  // read code files with limited concurrency
  const contents = new Map<string, string>()
  let done = 0
  const queue = [...picked]
  const workers = Array.from({ length: opts.concurrency ?? 8 }, async () => {
    while (queue.length) {
      const f = queue.shift()!
      const text = await source.readFile(f.path).catch(() => null)
      // skip bundler output (esbuild/webpack banners) and minified one-liners
      const bundled = text != null && ((text.match(/^\/\/ (?:src|node_modules|\.\.?)\/[^\n]+$/gm)?.length ?? 0) > 2 || /webpackBootstrap|__webpack_require__/.test(text.slice(0, 5000)))
      const minified = text != null && text.length > 5000 && text.split('\n').length < text.length / 1000
      if (text != null && !bundled && !minified) contents.set(f.path, text)
      opts.onProgress?.(++done, picked.length)
    }
  })
  await Promise.all(workers)

  const paths = new Set(contents.keys())
  const nodes: FileNode[] = [...contents.entries()].map(([path, src]) => ({
    path,
    module: moduleOf(path),
    language: languageOf(path) ?? 'Other',
    lines: src.split('\n').length,
    imports: parseImports(path, src)
      .map((s) => resolveImport(path, s, paths, goModule))
      .filter((p): p is string => !!p && p !== path),
    importedBy: 0,
    exports: parseExports(path, src),
    isTest: isTestPath(path),
  }))
  const byPath = new Map(nodes.map((n) => [n.path, n]))
  for (const n of nodes) for (const i of new Set(n.imports)) {
    const t = byPath.get(i)
    if (t) t.importedBy++
  }

  // A module holding most of the code says nothing on a map: split it one level deeper
  // (its subfolders, or its files when it is flat). Repeat a couple of times.
  for (let round = 0; round < 2; round++) {
    // share of non-test code, so a huge test folder does not hide a dominant library module
    const total = nodes.filter((n) => !n.isTest).reduce((s, n) => s + n.lines, 0) || 1
    const byMod = new Map<string, FileNode[]>()
    for (const n of nodes) byMod.set(n.module, [...(byMod.get(n.module) ?? []), n])
    for (const [mod, files] of byMod) {
      const share = files.reduce((s, f) => s + f.lines, 0) / total
      if (share < 0.35 || files.length < 6 || mod === '(root)' || files.every((f) => f.isTest)) continue
      for (const f of files) {
        const rest = f.path.slice(mod.length + 1).split('/')
        f.module = rest.length > 1 ? `${mod}/${rest[0]}` : `${mod}/${rest[0].replace(/\.[^.]+$/, '')}`
      }
    }
  }

  // modules
  const modMap = new Map<string, FileNode[]>()
  for (const n of nodes) modMap.set(n.module, [...(modMap.get(n.module) ?? []), n])
  const edgeMap = new Map<string, number>()
  for (const n of nodes) for (const i of n.imports) {
    const to = byPath.get(i)?.module
    if (to && to !== n.module) edgeMap.set(`${n.module}\u0000${to}`, (edgeMap.get(`${n.module}\u0000${to}`) ?? 0) + 1)
  }
  const edges: ModuleEdge[] = [...edgeMap.entries()].map(([k, weight]) => {
    const [from, to] = k.split('\u0000')
    return { from, to, weight }
  })
  const modules: ModuleInfo[] = [...modMap.entries()].map(([name, files]) => {
    const languages: Record<string, number> = {}
    for (const f of files) languages[f.language] = (languages[f.language] ?? 0) + f.lines
    const key = [...files].sort((a, b) => b.importedBy - a.importedBy || b.lines - a.lines)
    return {
      name,
      files: files.length,
      lines: files.reduce((s, f) => s + f.lines, 0),
      role: files.every((f) => f.isTest) ? 'Tests' : roleOf(name),
      languages,
      keyFiles: key.slice(0, 4).map((f) => f.path),
      exports: [...new Set(key.flatMap((f) => f.exports))].slice(0, 12),
      dependsOn: edges.filter((e) => e.from === name).sort((a, b) => b.weight - a.weight).map((e) => e.to),
      usedBy: edges.filter((e) => e.to === name).sort((a, b) => b.weight - a.weight).map((e) => e.from),
    }
  }).sort((a, b) => b.lines - a.lines)

  // languages over the whole tree (by file count), not just scanned files
  const languages: Record<string, number> = {}
  for (const f of all) {
    if (SKIP_DIR.test(f.path)) continue
    const l = languageOf(f.path)
    if (l) languages[l] = (languages[l] ?? 0) + 1
  }

  // frameworks and scripts
  const frameworks: string[] = []
  let scripts: Record<string, string> = {}
  if (manifest['package.json']) {
    for (const [re, name] of FRAMEWORKS) if (re.test(manifest['package.json'])) frameworks.push(name)
    try {
      scripts = JSON.parse(manifest['package.json']).scripts ?? {}
    } catch {
      scripts = {}
    }
  }
  const py = (manifest['pyproject.toml'] ?? '') + (manifest['requirements.txt'] ?? '')
  for (const [re, name] of PY_FRAMEWORKS) if (re.test(py)) frameworks.push(name)
  if (manifest['go.mod']) {
    frameworks.push('Go modules')
    if (/gin-gonic/.test(manifest['go.mod'])) frameworks.push('Gin')
    if (/labstack\/echo/.test(manifest['go.mod'])) frameworks.push('Echo')
  }
  if (manifest['Cargo.toml']) frameworks.push('Cargo')

  // entry points
  const entryPoints = new Set<string>()
  if (manifest['package.json']) {
    try {
      const pkg = JSON.parse(manifest['package.json'])
      for (const p of [pkg.main, pkg.module, ...(typeof pkg.bin === 'string' ? [pkg.bin] : Object.values(pkg.bin ?? {}))]) {
        if (typeof p === 'string') {
          const clean = p.replace(/^\.\//, '')
          const src = clean.replace(/^(dist|build|lib)\//, 'src/').replace(/\.js$/, '')
          const hit = [clean, ...JS_EXT.map((e) => src + e)].find((c) => allPaths.has(c))
          if (hit) entryPoints.add(hit)
        }
      }
    } catch {
      // ignore bad package.json
    }
  }
  const ENTRY_RE = /^(src\/)?(main|index|app|server|cli)\.(ts|tsx|js|jsx|mjs|py|go|rs)$|^(manage|app|main|wsgi|asgi)\.py$|^cmd\/[^/]+\/main\.go$|^main\.go$|^src\/(main|lib)\.rs$|^(src\/)?pages\/_app\.(tsx|jsx)$|^app\/(page|layout)\.(tsx|jsx)$/
  for (const n of nodes) if (ENTRY_RE.test(n.path)) entryPoints.add(n.path)

  const hubs = nodes.filter((n) => n.importedBy > 1 && !n.isTest).sort((a, b) => b.importedBy - a.importedBy).slice(0, 8).map((n) => ({ path: n.path, importedBy: n.importedBy }))
  const testDirs = [...new Set(all.filter((f) => isTestPath(f.path) && languageOf(f.path)).map((f) => f.path.split('/').slice(0, -1).join('/') || '(root)'))].slice(0, 6)

  // reading order: entry points, then the most-imported files, then one key file per big module
  const order: Array<{ path: string; why: string }> = []
  const seen = new Set<string>()
  const add = (path: string, why: string) => {
    if (!seen.has(path)) {
      seen.add(path)
      order.push({ path, why })
    }
  }
  if (readme) add(readme.path, 'What the project says about itself')
  for (const e of entryPoints) add(e, 'Entry point: where the program starts')
  for (const h of hubs.slice(0, 4)) add(h.path, `Used by ${h.importedBy} files: a central piece`)
  for (const m of modules.filter((m) => m.role !== 'Tests').slice(0, 5)) if (m.keyFiles[0]) add(m.keyFiles[0], `Key file of ${m.name} (${m.role.toLowerCase()})`)

  const analysis: RepoAnalysis = {
    files: nodes,
    modules,
    edges,
    languages,
    frameworks: [...new Set(frameworks)],
    entryPoints: [...entryPoints],
    hubs,
    scripts,
    testFiles: all.filter((f) => isTestPath(f.path) && languageOf(f.path)).length,
    testDirs,
    readmeSummary: summarizeReadme(readmeText ?? ''),
    readingOrder: order.slice(0, 10),
    totalFiles: all.length,
    scannedFiles: nodes.length,
  }
  return { analysis, contents }
}

export function summarizeReadme(md: string): string {
  const text = md
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/<[^>]+>/g, '')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .find((p) => p.length > 60 && !/^[#!\[|>-]/.test(p) && !/badge|shields\.io/i.test(p))
  return (text ?? '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`]/g, '').slice(0, 400)
}
