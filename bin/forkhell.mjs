#!/usr/bin/env node

// cli/forkhell.ts
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

// src/core/github.ts
var API = "https://api.github.com";
var RAW = "https://raw.githubusercontent.com";
function parseRepo(input) {
  const m = input.trim().match(/(?:github\.com[/:])?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/#?].*)?$/);
  if (!m) throw new Error('Use "owner/repo" or a GitHub URL.');
  return { owner: m[1], repo: m[2] };
}
var GitHub = class {
  constructor(opts = {}) {
    this.opts = opts;
  }
  opts;
  async api(path) {
    const key = `forkhell:gh:${path}`;
    const ttl = this.opts.cacheTtlMs ?? 10 * 60 * 1e3;
    const hit = this.opts.cache?.get(key);
    if (hit) {
      try {
        const { ts, data: data2 } = JSON.parse(hit);
        if (Date.now() - ts < ttl) return data2;
      } catch {
      }
    }
    const headers = { Accept: "application/vnd.github+json" };
    if (this.opts.token) headers.Authorization = `Bearer ${this.opts.token}`;
    const res = await fetch(`${API}${path}`, { headers });
    if (!res.ok) {
      if (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0") {
        throw new Error("GitHub rate limit reached (60 requests per hour without a token). Try again later.");
      }
      if (res.status === 404) throw new Error("Repository not found, or it is private.");
      throw new Error(`GitHub error ${res.status}`);
    }
    const data = await res.json();
    try {
      this.opts.cache?.set(key, JSON.stringify({ ts: Date.now(), data }));
    } catch {
    }
    return data;
  }
  async repo(owner, repo) {
    const d = await this.api(`/repos/${owner}/${repo}`);
    return {
      owner: d.owner?.login ?? owner,
      name: d.name,
      description: d.description ?? "",
      stars: d.stargazers_count,
      forks: d.forks_count,
      openIssues: d.open_issues_count,
      language: d.language ?? "Unknown",
      url: d.html_url,
      defaultBranch: d.default_branch ?? "main"
    };
  }
  async issues(owner, repo, limit = 50) {
    const d = await this.api(`/repos/${owner}/${repo}/issues?state=open&per_page=${limit}`);
    return d.filter((i) => !i.pull_request).map(toIssue);
  }
  async issue(owner, repo, n) {
    const d = await this.api(`/repos/${owner}/${repo}/issues/${n}`);
    if (d.pull_request) throw new Error(`#${n} is a pull request, not an issue.`);
    return toIssue(d);
  }
  async pulls(owner, repo, limit = 50) {
    const d = await this.api(`/repos/${owner}/${repo}/pulls?state=all&per_page=${limit}`);
    return d.map((p) => ({
      number: p.number,
      title: p.title,
      body: p.body ?? "",
      url: p.html_url,
      state: p.merged_at ? "merged" : p.state === "open" ? "open" : "closed",
      mergedAt: p.merged_at
    }));
  }
  async commits(owner, repo, limit = 20) {
    const d = await this.api(`/repos/${owner}/${repo}/commits?per_page=${limit}`);
    return d.map((c) => ({
      sha: c.sha,
      message: String(c.commit.message).split("\n")[0].slice(0, 90),
      author: c.commit.author?.name ?? "unknown",
      date: c.commit.author?.date ?? "",
      url: c.html_url
    }));
  }
  async tree(owner, repo, branch) {
    const d = await this.api(`/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
    const files = d.tree.filter((t) => t.type === "blob").map((t) => ({ path: t.path, size: t.size ?? 0 }));
    return { files, truncated: !!d.truncated };
  }
  /** A RepoSource that reads a GitHub repo without using the API rate limit for file contents. */
  source(owner, repo, branch) {
    let listed = null;
    return {
      label: `${owner}/${repo}`,
      listFiles: async () => listed ??= (await this.tree(owner, repo, branch)).files,
      readFile: async (path) => {
        const res = await fetch(`${RAW}/${owner}/${repo}/${encodeURIComponent(branch)}/${path.split("/").map(encodeURIComponent).join("/")}`);
        return res.ok ? res.text() : null;
      }
    };
  }
};
function toIssue(i) {
  return {
    number: i.number,
    title: i.title,
    body: i.body ?? "",
    labels: (i.labels ?? []).map((l) => typeof l === "string" ? l : l.name),
    url: i.html_url,
    author: i.user?.login ?? "unknown",
    createdAt: i.created_at,
    updatedAt: i.updated_at,
    comments: i.comments ?? 0,
    reactions: i.reactions?.total_count ?? 0,
    assignees: (i.assignees ?? []).length
  };
}

// src/core/analyze.ts
var LANG_BY_EXT = {
  ts: "TypeScript",
  tsx: "TypeScript",
  mts: "TypeScript",
  cts: "TypeScript",
  js: "JavaScript",
  jsx: "JavaScript",
  mjs: "JavaScript",
  cjs: "JavaScript",
  py: "Python",
  go: "Go",
  rs: "Rust",
  java: "Java",
  kt: "Kotlin",
  rb: "Ruby",
  php: "PHP",
  cs: "C#",
  swift: "Swift",
  c: "C",
  h: "C",
  cpp: "C++",
  hpp: "C++",
  sol: "Solidity",
  vue: "Vue",
  svelte: "Svelte",
  dart: "Dart",
  scala: "Scala"
};
var SKIP_DIR = /(^|\/)(node_modules|dist|build|out|vendor|\.git|\.next|\.nuxt|coverage|target|__pycache__|\.venv|venv|bower_components|\.turbo|\.cache)(\/|$)/;
var SKIP_FILE = /(\.min\.(js|css)$|\.map$|\.lock$|-lock\.(json|yaml)$|\.d\.ts$|\.snap$)/;
var TEST_RE = /(^|\/)(__tests__|tests?|spec|e2e)(\/)|\.(test|spec)\.[a-z]+$|_test\.(go|py)$|(^|\/)test_[^/]+\.py$/;
var JS_EXT = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".vue", ".svelte"];
function extOf(path) {
  const m = path.match(/\.([a-z0-9]+)$/i);
  return m ? m[1].toLowerCase() : "";
}
function languageOf(path) {
  return LANG_BY_EXT[extOf(path)] ?? null;
}
function isTestPath(path) {
  return TEST_RE.test(path);
}
function pickFiles(all, max) {
  const code = all.filter(
    (f) => !SKIP_DIR.test(f.path) && !SKIP_FILE.test(f.path) && languageOf(f.path) && f.size < 2e5
  );
  const rank = (f) => {
    let s = f.path.split("/").length * 10;
    if (/^(src|lib|app|packages|cmd|internal|pkg|server|api)\//.test(f.path)) s -= 15;
    if (isTestPath(f.path)) s += 25;
    return s;
  };
  return code.sort((a, b) => rank(a) - rank(b) || a.path.localeCompare(b.path)).slice(0, max);
}
function moduleOf(path) {
  const parts = path.split("/");
  if (parts.length === 1) return "(root)";
  const container = /^(src|lib|app|apps|packages|internal|pkg|cmd|server|client|source)$/;
  if (container.test(parts[0]) && parts.length > 2) return `${parts[0]}/${parts[1]}`;
  return parts[0];
}
var ROLES = [
  [/(^|\/)(app|application|main|server|kernel|__init__|index|mod|lib)$/i, "Main object and public API"],
  [/(^|\/)(ctx|context|globals|signals|events?)$/i, "Shared context and events"],
  [/(^|\/)(json|serializ\w*|encod\w*|pars\w+|format\w*)$/i, "Parsing and serialization"],
  [/(^|\/)(sessions?|cookies?|cache)$/i, "Sessions and caching"],
  [/(^|\/)(logging|log|logger|debug\w*)$/i, "Logging and debugging"],
  [/(^|\/)(testing|test_?utils)$/i, "Test helpers"],
  [/(^|\/)(components?|ui|views?|pages|screens|widgets|layouts?|templat\w*)$/i, "UI, views and templates"],
  [/(^|\/)(routes?|controllers?|handlers?|api|endpoints|resolvers)$/i, "HTTP routes and request handlers"],
  [/(^|\/)(models?|schemas?|entities|db|database|migrations|prisma|orm)$/i, "Data models and storage"],
  [/(^|\/)(services?|domain|usecases|core|engine)$/i, "Core logic and services"],
  [/(^|\/)(utils?|helpers?|lib|common|shared)$/i, "Shared helpers"],
  [/(^|\/)(hooks?)$/i, "Reusable hooks"],
  [/(^|\/)(store|state|redux|context|reducers?)$/i, "App state"],
  [/(^|\/)(config|configs|settings|env)$/i, "Configuration"],
  [/(^|\/)(cmd|cli|bin|scripts?)$/i, "Command-line entry points and scripts"],
  [/(^|\/)(tests?|__tests__|spec|e2e)$/i, "Tests"],
  [/(^|\/)(types?|interfaces|typings|dto)$/i, "Shared types"],
  [/(^|\/)(middlewares?|auth|guards?|security)$/i, "Auth and middleware"],
  [/(^|\/)(docs?|examples?)$/i, "Docs and examples"],
  [/(^|\/)(contracts?)$/i, "Smart contracts"],
  [/(^|\/)(data|fixtures|mocks?|seeds?)$/i, "Sample data and fixtures"],
  [/(^|\/)(assets|static|public|styles?)$/i, "Static assets and styles"]
];
function roleOf(name) {
  if (name === "(root)") return "Top-level files and config";
  for (const [re, role] of ROLES) if (re.test(name)) return role;
  return "Feature code";
}
function parseImports(path, src) {
  const lang = languageOf(path);
  const out = [];
  const push = (m, i = 1) => m && m[i] && out.push(m[i]);
  if (lang === "TypeScript" || lang === "JavaScript" || lang === "Vue" || lang === "Svelte") {
    for (const m of src.matchAll(/(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]/g)) push(m);
    for (const m of src.matchAll(/import\s*['"]([^'"]+)['"]/g)) push(m);
    for (const m of src.matchAll(/(?:require|import)\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) push(m);
  } else if (lang === "Python") {
    for (const m of src.matchAll(/^\s*from\s+([.\w]+)\s+import\s/gm)) push(m);
    for (const m of src.matchAll(/^\s*import\s+([\w.]+(?:\s*,\s*[\w.]+)*)/gm)) out.push(...m[1].split(/\s*,\s*/));
  } else if (lang === "Go") {
    for (const m of src.matchAll(/import\s*\(([\s\S]*?)\)/g)) for (const q of m[1].matchAll(/"([^"]+)"/g)) out.push(q[1]);
    for (const m of src.matchAll(/import\s+(?:\w+\s+)?"([^"]+)"/g)) push(m);
  } else if (lang === "Rust") {
    for (const m of src.matchAll(/^\s*(?:pub\s+)?mod\s+(\w+)\s*;/gm)) out.push(`mod:${m[1]}`);
    for (const m of src.matchAll(/^\s*use\s+crate::([\w:]+)/gm)) out.push(`crate:${m[1]}`);
  }
  return [...new Set(out)];
}
function parseExports(path, src) {
  const lang = languageOf(path);
  const out = [];
  if (lang === "TypeScript" || lang === "JavaScript") {
    for (const m of src.matchAll(/export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let|var|interface|type|enum)\s+([A-Za-z_$][\w$]*)/g)) out.push(m[1]);
    for (const m of src.matchAll(/^(?:module\.)?exports\.([A-Za-z_$][\w$]*)\s*=/gm)) out.push(m[1]);
    for (const m of src.matchAll(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/gm)) out.push(m[1]);
    for (const m of src.matchAll(/export\s*\{([^}]+)\}/g)) for (const n of m[1].split(",")) {
      const name = n.trim().split(/\s+as\s+/).pop()?.trim();
      if (name && /^[A-Za-z_$][\w$]*$/.test(name)) out.push(name);
    }
    for (const m of src.matchAll(/\b(?:app|router|server|api)\.(get|post|put|patch|delete)\(\s*['"`](\/[^'"`]*)/g)) out.push(`${m[1].toUpperCase()} ${m[2]}`);
  } else if (lang === "Python") {
    for (const m of src.matchAll(/^(?:async\s+)?def\s+([A-Za-z]\w*)|^class\s+([A-Za-z]\w*)/gm)) out.push(m[1] ?? m[2]);
    for (const m of src.matchAll(/@\w+\.(get|post|put|patch|delete|route)\(\s*['"]([^'"]+)/g)) out.push(`${m[1].toUpperCase()} ${m[2]}`);
  } else if (lang === "Go") {
    for (const m of src.matchAll(/^func\s+(?:\([^)]*\)\s*)?([A-Z]\w*)/gm)) out.push(m[1]);
    for (const m of src.matchAll(/^type\s+([A-Z]\w*)/gm)) out.push(m[1]);
  } else if (lang === "Rust") {
    for (const m of src.matchAll(/^\s*pub\s+(?:async\s+)?(?:fn|struct|enum|trait)\s+(\w+)/gm)) out.push(m[1]);
  } else if (lang === "Java" || lang === "Kotlin" || lang === "C#") {
    for (const m of src.matchAll(/(?:public\s+)?(?:class|interface|enum|object|record)\s+([A-Z]\w*)/g)) out.push(m[1]);
  } else if (lang === "Solidity") {
    for (const m of src.matchAll(/^\s*(?:contract|library|interface)\s+(\w+)/gm)) out.push(m[1]);
  }
  return [...new Set(out)].slice(0, 30);
}
function resolveImport(from, spec, paths, goModule) {
  const lang = languageOf(from);
  const dir = from.split("/").slice(0, -1);
  const tryPaths = (base2, exts) => {
    for (const e of ["", ...exts]) if (paths.has(base2 + e)) return base2 + e;
    for (const e of exts) if (paths.has(`${base2}/index${e}`)) return `${base2}/index${e}`;
    return null;
  };
  if (lang === "Python") {
    let mod = spec;
    let baseDir = [];
    if (spec.startsWith(".")) {
      const dots = spec.match(/^\.+/)[0].length;
      baseDir = dir.slice(0, dir.length - (dots - 1));
      mod = spec.slice(dots);
    }
    const rel = [...baseDir, ...mod.split(".").filter(Boolean)].join("/");
    const cands = [`${rel}.py`, `${rel}/__init__.py`];
    if (!spec.startsWith(".")) cands.push(`src/${rel}.py`, `src/${rel}/__init__.py`);
    return cands.find((c) => paths.has(c)) ?? null;
  }
  if (lang === "Go") {
    if (!goModule || !spec.startsWith(goModule)) return null;
    const pkgDir = spec.slice(goModule.length).replace(/^\//, "");
    for (const p of paths) if (p.startsWith(pkgDir + "/") && p.endsWith(".go") && !p.slice(pkgDir.length + 1).includes("/")) return p;
    return null;
  }
  if (lang === "Rust") {
    const name = spec.replace(/^(mod|crate):/, "").split("::")[0];
    const base2 = spec.startsWith("mod:") ? [...dir, name].join("/") : `src/${name}`;
    return [`${base2}.rs`, `${base2}/mod.rs`].find((c) => paths.has(c)) ?? null;
  }
  let base = null;
  if (spec.startsWith(".")) {
    const parts = [...dir];
    for (const seg of spec.split("/")) {
      if (seg === "..") parts.pop();
      else if (seg !== ".") parts.push(seg);
    }
    base = parts.join("/");
  } else if (spec.startsWith("@/") || spec.startsWith("~/")) {
    base = `src/${spec.slice(2)}`;
  } else if (spec.startsWith("src/")) {
    base = spec;
  }
  if (base === null) return null;
  return tryPaths(base.replace(/\.(js|jsx|mjs)$/, ""), JS_EXT) ?? tryPaths(base, JS_EXT);
}
var FRAMEWORKS = [
  [/"next"/, "Next.js"],
  [/"react"/, "React"],
  [/"vue"/, "Vue"],
  [/"svelte"/, "Svelte"],
  [/"@angular\/core"/, "Angular"],
  [/"express"/, "Express"],
  [/"fastify"/, "Fastify"],
  [/"@nestjs\/core"/, "NestJS"],
  [/"koa"/, "Koa"],
  [/"hono"/, "Hono"],
  [/"vite"/, "Vite"],
  [/"prisma"|"@prisma\/client"/, "Prisma"],
  [/"mongoose"/, "Mongoose"],
  [/"typeorm"/, "TypeORM"],
  [/"jest"/, "Jest"],
  [/"vitest"/, "Vitest"],
  [/"mocha"/, "Mocha"],
  [/"electron"/, "Electron"],
  [/"hardhat"/, "Hardhat"],
  [/"ethers"/, "ethers.js"],
  [/"tailwindcss"/, "Tailwind CSS"],
  [/"graphql"/, "GraphQL"],
  [/"socket\.io"/, "Socket.IO"],
  [/"@modelcontextprotocol\/sdk"/, "MCP SDK"]
];
var PY_FRAMEWORKS = [
  [/django/i, "Django"],
  [/fastapi/i, "FastAPI"],
  [/flask/i, "Flask"],
  [/pytest/i, "pytest"],
  [/sqlalchemy/i, "SQLAlchemy"],
  [/pydantic/i, "Pydantic"],
  [/torch/i, "PyTorch"]
];
async function analyzeRepo(source, opts = {}) {
  const all = await source.listFiles();
  const picked = pickFiles(all, opts.maxFiles ?? 300);
  const allPaths = new Set(all.map((f) => f.path));
  const manifestNames = ["package.json", "pyproject.toml", "requirements.txt", "go.mod", "Cargo.toml"];
  const readme = all.find((f) => /^readme(\.md|\.rst|\.txt)?$/i.test(f.path));
  const [manifests, readmeText] = await Promise.all([
    Promise.all(manifestNames.map(async (n) => [n, allPaths.has(n) ? await source.readFile(n) : null])),
    readme ? source.readFile(readme.path) : Promise.resolve(null)
  ]);
  const manifest = Object.fromEntries(manifests.filter(([, v]) => v));
  const goModule = manifest["go.mod"]?.match(/^module\s+(\S+)/m)?.[1];
  const contents = /* @__PURE__ */ new Map();
  let done = 0;
  const queue = [...picked];
  const workers = Array.from({ length: opts.concurrency ?? 8 }, async () => {
    while (queue.length) {
      const f = queue.shift();
      const text = await source.readFile(f.path).catch(() => null);
      const bundled = text != null && ((text.match(/^\/\/ (?:src|node_modules|\.\.?)\/[^\n]+$/gm)?.length ?? 0) > 2 || /webpackBootstrap|__webpack_require__/.test(text.slice(0, 5e3)));
      const minified = text != null && text.length > 5e3 && text.split("\n").length < text.length / 1e3;
      if (text != null && !bundled && !minified) contents.set(f.path, text);
      opts.onProgress?.(++done, picked.length);
    }
  });
  await Promise.all(workers);
  const paths = new Set(contents.keys());
  const nodes = [...contents.entries()].map(([path, src]) => ({
    path,
    module: moduleOf(path),
    language: languageOf(path) ?? "Other",
    lines: src.split("\n").length,
    imports: parseImports(path, src).map((s) => resolveImport(path, s, paths, goModule)).filter((p) => !!p && p !== path),
    importedBy: 0,
    exports: parseExports(path, src),
    isTest: isTestPath(path)
  }));
  const byPath = new Map(nodes.map((n) => [n.path, n]));
  for (const n of nodes) for (const i of new Set(n.imports)) {
    const t = byPath.get(i);
    if (t) t.importedBy++;
  }
  for (let round = 0; round < 2; round++) {
    const total = nodes.filter((n) => !n.isTest).reduce((s, n) => s + n.lines, 0) || 1;
    const byMod = /* @__PURE__ */ new Map();
    for (const n of nodes) byMod.set(n.module, [...byMod.get(n.module) ?? [], n]);
    for (const [mod, files] of byMod) {
      const share = files.reduce((s, f) => s + f.lines, 0) / total;
      if (share < 0.35 || files.length < 6 || mod === "(root)" || files.every((f) => f.isTest)) continue;
      for (const f of files) {
        const rest = f.path.slice(mod.length + 1).split("/");
        f.module = rest.length > 1 ? `${mod}/${rest[0]}` : `${mod}/${rest[0].replace(/\.[^.]+$/, "")}`;
      }
    }
  }
  const modMap = /* @__PURE__ */ new Map();
  for (const n of nodes) modMap.set(n.module, [...modMap.get(n.module) ?? [], n]);
  const edgeMap = /* @__PURE__ */ new Map();
  for (const n of nodes) for (const i of n.imports) {
    const to = byPath.get(i)?.module;
    if (to && to !== n.module) edgeMap.set(`${n.module}\0${to}`, (edgeMap.get(`${n.module}\0${to}`) ?? 0) + 1);
  }
  const edges = [...edgeMap.entries()].map(([k, weight]) => {
    const [from, to] = k.split("\0");
    return { from, to, weight };
  });
  const modules = [...modMap.entries()].map(([name, files]) => {
    const languages2 = {};
    for (const f of files) languages2[f.language] = (languages2[f.language] ?? 0) + f.lines;
    const key = [...files].sort((a, b) => b.importedBy - a.importedBy || b.lines - a.lines);
    return {
      name,
      files: files.length,
      lines: files.reduce((s, f) => s + f.lines, 0),
      role: files.every((f) => f.isTest) ? "Tests" : roleOf(name),
      languages: languages2,
      keyFiles: key.slice(0, 4).map((f) => f.path),
      exports: [...new Set(key.flatMap((f) => f.exports))].slice(0, 12),
      dependsOn: edges.filter((e) => e.from === name).sort((a, b) => b.weight - a.weight).map((e) => e.to),
      usedBy: edges.filter((e) => e.to === name).sort((a, b) => b.weight - a.weight).map((e) => e.from)
    };
  }).sort((a, b) => b.lines - a.lines);
  const languages = {};
  for (const f of all) {
    if (SKIP_DIR.test(f.path)) continue;
    const l = languageOf(f.path);
    if (l) languages[l] = (languages[l] ?? 0) + 1;
  }
  const frameworks = [];
  let scripts = {};
  if (manifest["package.json"]) {
    for (const [re, name] of FRAMEWORKS) if (re.test(manifest["package.json"])) frameworks.push(name);
    try {
      scripts = JSON.parse(manifest["package.json"]).scripts ?? {};
    } catch {
      scripts = {};
    }
  }
  const py = (manifest["pyproject.toml"] ?? "") + (manifest["requirements.txt"] ?? "");
  for (const [re, name] of PY_FRAMEWORKS) if (re.test(py)) frameworks.push(name);
  if (manifest["go.mod"]) {
    frameworks.push("Go modules");
    if (/gin-gonic/.test(manifest["go.mod"])) frameworks.push("Gin");
    if (/labstack\/echo/.test(manifest["go.mod"])) frameworks.push("Echo");
  }
  if (manifest["Cargo.toml"]) frameworks.push("Cargo");
  const entryPoints = /* @__PURE__ */ new Set();
  if (manifest["package.json"]) {
    try {
      const pkg = JSON.parse(manifest["package.json"]);
      for (const p of [pkg.main, pkg.module, ...typeof pkg.bin === "string" ? [pkg.bin] : Object.values(pkg.bin ?? {})]) {
        if (typeof p === "string") {
          const clean = p.replace(/^\.\//, "");
          const src = clean.replace(/^(dist|build|lib)\//, "src/").replace(/\.js$/, "");
          const hit = [clean, ...JS_EXT.map((e) => src + e)].find((c) => allPaths.has(c));
          if (hit) entryPoints.add(hit);
        }
      }
    } catch {
    }
  }
  const ENTRY_RE = /^(src\/)?(main|index|app|server|cli)\.(ts|tsx|js|jsx|mjs|py|go|rs)$|^(manage|app|main|wsgi|asgi)\.py$|^cmd\/[^/]+\/main\.go$|^main\.go$|^src\/(main|lib)\.rs$|^(src\/)?pages\/_app\.(tsx|jsx)$|^app\/(page|layout)\.(tsx|jsx)$/;
  for (const n of nodes) if (ENTRY_RE.test(n.path)) entryPoints.add(n.path);
  const hubs = nodes.filter((n) => n.importedBy > 1 && !n.isTest).sort((a, b) => b.importedBy - a.importedBy).slice(0, 8).map((n) => ({ path: n.path, importedBy: n.importedBy }));
  const testDirs = [...new Set(all.filter((f) => isTestPath(f.path) && languageOf(f.path)).map((f) => f.path.split("/").slice(0, -1).join("/") || "(root)"))].slice(0, 6);
  const order = [];
  const seen = /* @__PURE__ */ new Set();
  const add = (path, why) => {
    if (!seen.has(path)) {
      seen.add(path);
      order.push({ path, why });
    }
  };
  if (readme) add(readme.path, "What the project says about itself");
  for (const e of entryPoints) add(e, "Entry point: where the program starts");
  for (const h of hubs.slice(0, 4)) add(h.path, `Used by ${h.importedBy} files: a central piece`);
  for (const m of modules.filter((m2) => m2.role !== "Tests").slice(0, 5)) if (m.keyFiles[0]) add(m.keyFiles[0], `Key file of ${m.name} (${m.role.toLowerCase()})`);
  const analysis = {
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
    readmeSummary: summarizeReadme(readmeText ?? ""),
    readingOrder: order.slice(0, 10),
    totalFiles: all.length,
    scannedFiles: nodes.length
  };
  return { analysis, contents };
}
function summarizeReadme(md) {
  const text = md.replace(/<!--[\s\S]*?-->/g, "").replace(/```[\s\S]*?```/g, "").replace(/<[^>]+>/g, "").split(/\n\s*\n/).map((p) => p.replace(/\s+/g, " ").trim()).find((p) => p.length > 60 && !/^[#!\[|>-]/.test(p) && !/badge|shields\.io/i.test(p));
  return (text ?? "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_`]/g, "").slice(0, 400);
}

// src/core/issues.ts
var DAY = 864e5;
function hauntScore(issue, now = Date.now()) {
  const ageDays = Math.max(0, (now - Date.parse(issue.createdAt)) / DAY);
  const silentDays = Math.max(0, (now - Date.parse(issue.updatedAt)) / DAY);
  const labels = issue.labels.map((l) => l.toLowerCase());
  const age = Math.round(Math.min(1, ageDays / 730) * 40);
  const silence = Math.round(Math.min(1, silentDays / 365) * 30);
  let pain = Math.min(12, issue.reactions * 1.5) + Math.min(6, issue.comments * 0.5);
  if (labels.some((l) => /critical|security|blocker|p0|urgent|crash|regression/.test(l))) pain += 8;
  else if (labels.some((l) => /bug|error|broken/.test(l))) pain += 5;
  if (issue.assignees === 0) pain += 4;
  pain = Math.round(Math.min(30, pain));
  const total = Math.min(100, age + silence + pain);
  return { total, age, silence, pain, level: total >= 60 ? "haunted" : total >= 30 ? "restless" : "at-rest" };
}
var STOP = new Set(
  "the and for with this that from when then have has not but are was were will would should could into there their they them what which while where your you our use using used also only just like than error errors issue issues bug bugs problem works working work does doesnt dont cant cannot please expected actual behavior behaviour steps reproduce version versions describe description happens same some more most other after before about because being been make makes made need needs true false null undefined return returns value values file files code line lines function method class type".split(" ")
);
function issueClues(issue) {
  const text = `${issue.title}
${issue.body}`;
  const paths = /* @__PURE__ */ new Set();
  for (const m of text.matchAll(/([\w@.-]+(?:\/[\w@.-]+)*\.(?:tsx?|jsx?|mjs|cjs|py|go|rs|java|kt|rb|php|cs|swift|vue|svelte|sol|c|cpp|h))(?::\d+)?/g)) {
    paths.add(m[1].replace(/^\.\//, "").replace(/^.*?node_modules\/[^/]+\//, ""));
  }
  for (const m of text.matchAll(/File "([^"]+)", line \d+/g)) paths.add(m[1]);
  const idents = /* @__PURE__ */ new Set();
  const noisy = (w) => w.length < 4 || /^[a-f0-9]+$/i.test(w) || /^(npm|npx|yarn|pnpm|curl|wget|http|https|localhost|repro|run|node|git|sudo)$/i.test(w);
  for (const m of text.matchAll(/`([^`\n]{2,60})`/g)) for (const w of m[1].match(/[A-Za-z_$][\w$]{2,}/g) ?? []) if (!noisy(w)) idents.add(w);
  for (const m of text.matchAll(/\b([a-z]+[A-Z][A-Za-z0-9]+|[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]+|[a-z0-9]+_[a-z0-9_]+)\b/g)) idents.add(m[1]);
  for (const m of text.matchAll(/at\s+([\w$.<>]+)\s+\(/g)) idents.add(m[1].split(".").pop());
  const words = new Set(
    (issue.title.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? []).filter((w) => !STOP.has(w))
  );
  const errors = [...new Set((text.match(/^.*\b(?:\w*Error|Exception|panic|FATAL|Traceback)\b.*$/gm) ?? []).map((l) => l.trim().slice(0, 160)))].slice(0, 4);
  return {
    paths: [...paths].slice(0, 20),
    idents: [...idents].filter((w) => !STOP.has(w.toLowerCase())).slice(0, 25),
    words: [...words].slice(0, 12),
    errors
  };
}
function issueSections(body) {
  const grab = (re) => {
    const m = body.match(re);
    if (!m) return void 0;
    const t = m[1].replace(/<!--[\s\S]*?-->/g, "").trim();
    return t ? t.slice(0, 800) : void 0;
  };
  const head = (words) => new RegExp(`(?:^|\\n)[ \\t]*(?:#{1,6}[ \\t]+|\\*\\*)[^\\n]*?(?:${words})[^\\n]*\\n([\\s\\S]*?)(?=\\n[ \\t]*#{1,6}[ \\t]|\\n[ \\t]*\\*\\*[^\\n]+\\*\\*[ \\t:]*\\n|$)`, "i");
  return {
    steps: grab(head("reproduc|\\brepro\\b|steps")),
    expected: grab(head("expected|should happen|desired")),
    actual: grab(head("actual|current behaviou?r|what happens|what happened|observed|instead"))
  };
}
function snippetAround(src, needles) {
  const lines = src.split("\n");
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const defRe = (n) => new RegExp(`(function\\s+${esc(n)}\\b|\\b${esc(n)}\\s*[:=]\\s*(async\\s+)?(function|\\(|[A-Za-z_$]+\\s*=>)|def\\s+${esc(n)}\\b|func\\s+(\\([^)]*\\)\\s*)?${esc(n)}\\b|class\\s+${esc(n)}\\b|['"]${esc(n)}['"]\\s*,\\s*(async\\s+)?function)`);
  const passes = [
    (n) => lines.findIndex((l) => defRe(n).test(l)),
    (n) => lines.findIndex((l) => l.includes(n) && !/^\s*(\/\/|\*|#|\/\*)/.test(l)),
    (n) => lines.findIndex((l) => l.includes(n))
  ];
  for (const pass of passes) for (const n of needles) {
    const i = pass(n);
    if (i >= 0) {
      const start = Math.max(0, i - 3);
      return { startLine: start + 1, lines: lines.slice(start, i + 6).map((l) => l.slice(0, 160)) };
    }
  }
  return void 0;
}
function buildIssueContext(issue, analysis, contents, prs, now = Date.now()) {
  const clues = issueClues(issue);
  const scored = [];
  const docFreq = /* @__PURE__ */ new Map();
  for (const i of clues.idents) {
    let n = 0;
    for (const src of contents.values()) if (src.includes(i)) n++;
    docFreq.set(i, n);
  }
  const total = Math.max(1, contents.size);
  clues.idents = clues.idents.filter((i) => (docFreq.get(i) ?? 0) / total <= 0.25);
  const rarity = (i) => docFreq.get(i) ?? 0;
  const titleLower = issue.title.toLowerCase();
  for (const f of analysis.files) {
    let score = 0;
    const reasons = [];
    const base = f.path.split("/").pop();
    const stem = base.replace(/\.[^.]+$/, "").toLowerCase();
    const src = contents.get(f.path) ?? "";
    for (const p of clues.paths) {
      if (f.path === p || f.path.endsWith("/" + p)) {
        score += 12;
        reasons.push(`named in the issue (${p})`);
      } else if (p.split("/").pop() === base) {
        score += 6;
        reasons.push(`same file name as ${p}`);
      }
    }
    const hitExports = clues.idents.filter((i) => f.exports.includes(i));
    if (hitExports.length) {
      score += 5 * Math.min(3, hitExports.length);
      reasons.push(`defines ${hitExports.slice(0, 3).join(", ")}`);
    }
    const hitIdents = clues.idents.filter((i) => !hitExports.includes(i) && i.length > 3 && src.includes(i));
    if (hitIdents.length) {
      score += 2 * Math.min(4, hitIdents.length);
      reasons.push(`uses ${hitIdents.slice(0, 3).join(", ")}`);
    }
    const hitWords = clues.words.filter((w) => stem.includes(w) || f.path.toLowerCase().includes(`/${w}`));
    if (hitWords.length) {
      score += 3 * hitWords.length;
      reasons.push(`path matches "${hitWords.join('", "')}"`);
    }
    for (const e of clues.errors) {
      const msg = e.replace(/^.*?(?:Error|Exception):\s*/, "").slice(0, 40);
      if (msg.length > 12 && src.includes(msg)) {
        score += 10;
        reasons.push("contains the error message");
        break;
      }
    }
    if (f.isTest) score *= 0.6;
    if (score > 0) {
      scored.push({
        path: f.path,
        score: Math.round(score),
        reasons,
        // show the code around the rarest matching name: the most specific clue
        snippet: src ? snippetAround(src, [
          ...hitExports,
          ...[...hitIdents].sort((a, b) => Number(titleLower.includes(b.toLowerCase())) - Number(titleLower.includes(a.toLowerCase())) || rarity(a) - rarity(b)),
          ...clues.errors.map((e) => e.slice(-30))
        ]) : void 0
      });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 6);
  if (top[0]) {
    const best = analysis.files.find((f) => f.path === top[0].path);
    const near = analysis.files.filter((f) => best && (best.imports.includes(f.path) || f.imports.includes(best.path)));
    for (const n of near.slice(0, 3)) {
      if (!top.some((t) => t.path === n.path)) {
        top.push({ path: n.path, score: 1, reasons: [best.imports.includes(n.path) ? `imported by ${top[0].path}` : `imports ${top[0].path}`] });
      }
    }
  }
  const titleWords = new Set(clues.words);
  const related = prs.map((pr) => {
    const linked = new RegExp(`#${issue.number}\\b`).test(`${pr.title} ${pr.body}`);
    const shared = (pr.title.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? []).filter((w) => titleWords.has(w));
    return { pr, linked, shared };
  }).filter((r) => r.linked || r.shared.length >= 2).sort((a, b) => Number(b.linked) - Number(a.linked) || b.shared.length - a.shared.length).slice(0, 5).map((r) => ({ pr: r.pr, why: r.linked ? `mentions #${issue.number}` : `shares "${r.shared.join('", "')}"` }));
  return {
    issue,
    haunt: hauntScore(issue, now),
    files: top,
    relatedPRs: related,
    keywords: [...clues.idents.slice(0, 8), ...clues.words.slice(0, 6)],
    sections: issueSections(issue.body),
    errors: clues.errors
  };
}
function rankIssues(issues, now = Date.now()) {
  return issues.map((issue) => ({ issue, haunt: hauntScore(issue, now) })).sort((a, b) => b.haunt.total - a.haunt.total);
}

// src/core/spec.ts
var REFINE = "<!-- REFINE: ForkHell guessed this from the issue text. Kiro, confirm or rewrite. -->";
function oneLine(s, max = 220) {
  return (s ?? "").replace(/```[\s\S]*?```/g, " ").replace(/[#>*_`]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}
function intro(body) {
  const para = body.replace(/<!--[\s\S]*?-->/g, "").replace(/```[\s\S]*?```/g, "").split(/\n\s*\n/).map((p) => p.trim()).find((p) => p.length > 20 && !/^#{1,6}\s|^\*\*[^*]+\*\*:?\s*$|^[-*]\s*\[[ x]\]/.test(p));
  return oneLine(para, 500);
}
function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
}
function specDir(ctx) {
  return `.kiro/specs/fix-issue-${ctx.issue.number}-${slug(ctx.issue.title)}`;
}
function buildKiroSpec(ctx, analysis, repo) {
  const { issue, sections } = ctx;
  const isBug = issue.labels.some((l) => /bug|crash|error|regression|broken/i.test(l)) || !!sections.actual || ctx.errors.length > 0;
  const firstSentence = (s) => {
    const t = oneLine(s, 400).replace(/[:;,.]+$/, "");
    const cut = t.split(/(?<=[.!?])\s/)[0].replace(/[.!?]+$/, "");
    return cut.length <= 140 ? cut : "";
  };
  const trigger = sections.steps ? `the steps to reproduce in issue #${issue.number} are followed` : `the scenario described in issue #${issue.number} occurs`;
  const expectedText = firstSentence(sections.expected);
  const expected = expectedText ? `produce the expected result: ${expectedText}` : isBug ? "complete the operation without the reported failure" : `provide the behaviour requested in issue #${issue.number}`;
  const actual = firstSentence(sections.actual) || (ctx.errors[0] ? oneLine(ctx.errors[0], 120) : "");
  const files = ctx.files.filter((f) => f.score > 0);
  const fileByPath = new Map(analysis.files.map((f) => [f.path, f]));
  const requirements = `# Requirements: ${issue.title}

Source: [${repo.owner}/${repo.name}#${issue.number}](${issue.url}) \xB7 opened by @${issue.author} \xB7 labels: ${issue.labels.join(", ") || "none"}
Haunt score: **${ctx.haunt.total}/100** (${ctx.haunt.level}) \xB7 age ${ctx.haunt.age} \xB7 silence ${ctx.haunt.silence} \xB7 pain ${ctx.haunt.pain}

## Introduction

${intro(issue.body) || issue.title}

## Requirement 1: ${isBug ? "Fix the reported behaviour" : "Deliver the requested change"}

**User story:** As a user of ${repo.name}, I want ${isBug ? "this to stop failing" : "this change"}, so that ${isBug ? "I can rely on it" : "my use case is supported"}.

### Acceptance criteria

${REFINE}
1. WHEN ${trigger} THE SYSTEM SHALL ${expected}.
${actual ? `2. WHEN ${trigger} THE SYSTEM SHALL NOT produce the reported result: ${actual}.
` : ""}${ctx.errors.length ? `${actual ? 3 : 2}. IF the input that triggers \`${oneLine(ctx.errors[0], 80)}\` is received THEN THE SYSTEM SHALL handle it without an unhandled error.
` : ""}
## Requirement 2: Prove it stays fixed

**User story:** As a maintainer, I want an automated test for this issue, so that it cannot come back unnoticed.

### Acceptance criteria

1. WHEN the test suite runs THE SYSTEM SHALL include a test that reproduces issue #${issue.number} and fails without the fix.
2. WHEN the fix is applied THE SYSTEM SHALL pass that test and every existing test.
`;
  const mapLines = files.slice(0, 6).map((f) => {
    const node = fileByPath.get(f.path);
    const out = node?.imports.filter((i) => files.some((x) => x.path === i)) ?? [];
    return `- \`${f.path}\`${node ? ` (${node.module}, ${node.lines} lines, used by ${node.importedBy})` : ""}${out.length ? ` \u2192 imports ${out.map((o) => `\`${o}\``).join(", ")}` : ""}`;
  });
  const design = `# Design: ${issue.title}

## Overview

Fix [#${issue.number}](${issue.url}) in ${repo.owner}/${repo.name}. ForkHell scanned ${analysis.scannedFiles} of ${analysis.totalFiles} files and found the code below by matching paths, stack frames and names from the issue. Kiro: read these files first, confirm the root cause, then fill in **Root cause** and **Approach**.

## Clues from the issue

- Keywords: ${ctx.keywords.map((k) => `\`${k}\``).join(", ") || "none found"}
${ctx.errors.length ? ctx.errors.map((e) => `- Error: \`${e}\``).join("\n") : "- No error message in the issue"}
${sections.steps ? `- Steps to reproduce: ${oneLine(sections.steps, 500)}` : "- No reproduction steps in the issue"}
${sections.expected ? `- Expected: ${oneLine(sections.expected, 400)}` : ""}
${sections.actual ? `- Actual: ${oneLine(sections.actual, 400)}` : ""}

## Likely code

${files.length ? files.map((f, i) => `### ${i + 1}. \`${f.path}\` (match score ${f.score})

Why: ${f.reasons.join("; ")}
${f.snippet ? `
\`\`\`
${f.snippet.lines.map((l, j) => `${String(f.snippet.startLine + j).padStart(4)}  ${l}`).join("\n")}
\`\`\`
` : ""}`).join("\n") : "ForkHell found no confident match. Search the repo for the keywords above.\n"}
## How these files connect

${mapLines.join("\n") || "- (no import links between the matched files)"}

## Prior attempts

${ctx.relatedPRs.length ? ctx.relatedPRs.map((r) => `- [#${r.pr.number} ${r.pr.title}](${r.pr.url}) (${r.pr.state}): ${r.why}`).join("\n") : "- No related pull requests found"}

## Root cause

${REFINE}
_To be confirmed by Kiro after reading the files above._

## Approach

${REFINE}
_To be written by Kiro: the smallest change that satisfies Requirement 1._

## Testing strategy

- Add a failing test that reproduces #${issue.number}${analysis.testDirs.length ? ` next to the existing tests in \`${analysis.testDirs[0]}\`` : ""}.
- Run the full suite${analysis.scripts.test ? ` (\`npm test\`: \`${analysis.scripts.test}\`)` : ""}.
`;
  const tasks = `# Tasks: ${issue.title}

- [ ] 1. Reproduce issue #${issue.number}
  - Write a test that fails the way the issue describes
  - _Requirements: 2.1_
- [ ] 2. Confirm the root cause
  - Read ${files.slice(0, 3).map((f) => `\`${f.path}\``).join(", ") || "the code that matches the issue keywords"}
  - Write the root cause into design.md
  - _Requirements: 1.1_
- [ ] 3. Implement the fix
  - Smallest change that makes the new test pass
  - _Requirements: 1.1${actual ? ", 1.2" : ""}_
- [ ] 4. Run every test and fix any fallout
  - _Requirements: 2.2_
- [ ] 5. Open a pull request
  - Title: \`Fix #${issue.number}: ${issue.title.replace(/`/g, "'").slice(0, 60)}\`
  - Body starts with \`Fixes #${issue.number}\` and explains the root cause
`;
  const prompt = `You are fixing GitHub issue #${issue.number} in ${repo.owner}/${repo.name}: "${issue.title}" (${issue.url}).

Issue summary: ${oneLine(issue.body, 500) || issue.title}
${sections.steps ? `Steps to reproduce: ${oneLine(sections.steps, 400)}
` : ""}${sections.expected ? `Expected: ${oneLine(sections.expected, 300)}
` : ""}${actual ? `Actual: ${oneLine(actual, 300)}
` : ""}
Start with these files (found by matching the issue against the code):
${files.slice(0, 6).map((f) => `- ${f.path}: ${f.reasons.join("; ")}`).join("\n") || "- none matched; search for: " + ctx.keywords.join(", ")}
${ctx.relatedPRs.length ? `
Related pull requests:
${ctx.relatedPRs.map((r) => `- #${r.pr.number} ${r.pr.title} (${r.pr.state})`).join("\n")}
` : ""}
Do this:
1. Write a test that reproduces the issue and fails.
2. Find and explain the root cause.
3. Make the smallest fix that passes the new test and all existing tests.
4. Open a pull request whose body starts with "Fixes #${issue.number}".
Do not change unrelated code.
`;
  return { dir: specDir(ctx), requirements, design, tasks, prompt };
}

// src/core/report.ts
function pct(map) {
  const total = Object.values(map).reduce((a, b) => a + b, 0) || 1;
  return Object.entries(map).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v / total * 100)]);
}
function moduleMermaid(a, max = 14) {
  const mods = a.modules.slice(0, max).map((m) => m.name);
  const id = (n) => "m_" + n.replace(/[^a-zA-Z0-9]/g, "_");
  const lines = ["graph LR"];
  for (const m of mods) lines.push(`  ${id(m)}["${m}"]`);
  for (const e of a.edges) if (mods.includes(e.from) && mods.includes(e.to)) lines.push(`  ${id(e.from)} -->|${e.weight}| ${id(e.to)}`);
  return lines.join("\n");
}
function goodFirstIssues(issues) {
  const labelled = issues.filter((i) => i.labels.some((l) => /good first|beginner|easy|starter|help wanted|first-timers/i.test(l)));
  const pool = labelled.length ? labelled : issues.filter((i) => i.comments <= 3 && i.assignees === 0 && i.body.length < 1500);
  return rankIssues(pool).reverse().slice(0, 5).map((r) => r.issue);
}
function buildReport(repo, a, issues = []) {
  const langs = pct(a.languages).slice(0, 5);
  const ranked = rankIssues(issues);
  const run = Object.entries(a.scripts).filter(([k]) => /^(dev|start|build|test|lint|serve|typecheck)$/.test(k));
  const firsts = goodFirstIssues(issues);
  return `# ${repo.owner}/${repo.name}: ForkHell breakdown

${repo.description || a.readmeSummary || "No description."}

${repo.description && a.readmeSummary && a.readmeSummary !== repo.description ? `> ${a.readmeSummary}
` : ""}
| | |
|---|---|
| Languages | ${langs.map(([l, p]) => `${l} ${p}%`).join(", ") || "unknown"} |
| Built with | ${a.frameworks.join(", ") || "no framework detected"} |
| Size | ${a.totalFiles} files (${a.scannedFiles} code files scanned) |
| Tests | ${a.testFiles} test files${a.testDirs.length ? ` in ${a.testDirs.map((d) => `\`${d}\``).join(", ")}` : ""} |
| Open issues | ${issues.length}${ranked[0] ? ` (worst haunt score ${ranked[0].haunt.total})` : ""} |

## How to run it

${run.length ? run.map(([k, v]) => `- \`npm run ${k}\`: \`${v}\``).join("\n") : "- No npm scripts found. Check the README for setup steps."}

## Where it starts

${a.entryPoints.length ? a.entryPoints.map((e) => `- \`${e}\``).join("\n") : "- No obvious entry point found."}

## The parts

| Module | Job | Files | Lines | Uses | Used by |
|---|---|---|---|---|---|
${a.modules.slice(0, 16).map((m) => `| \`${m.name}\` | ${m.role} | ${m.files} | ${m.lines} | ${m.dependsOn.slice(0, 3).join(", ") || "-"} | ${m.usedBy.slice(0, 3).join(", ") || "-"} |`).join("\n")}

## How they connect

\`\`\`mermaid
${moduleMermaid(a)}
\`\`\`

## Central files

${a.hubs.length ? a.hubs.map((h) => `- \`${h.path}\`: imported by ${h.importedBy} files. Changes here ripple widely.`).join("\n") : "- No file is imported by more than one other file."}

## Start here: reading order for new developers

${a.readingOrder.map((r, i) => `${i + 1}. \`${r.path}\`: ${r.why}`).join("\n")}

## Good first issues

${firsts.length ? firsts.map((i) => `- [#${i.number} ${i.title}](${i.url})`).join("\n") : "- None found."}

## Most haunted issues (fix first)

${ranked.slice(0, 8).map((r) => `- **${r.haunt.total}** [#${r.issue.number} ${r.issue.title}](${r.issue.url}) (age ${r.haunt.age} \xB7 silence ${r.haunt.silence} \xB7 pain ${r.haunt.pain})`).join("\n") || "- No open issues."}

---
Generated by ForkHell. Turn any issue into a Kiro spec with \`npx forkhell fix <number>\`.
`;
}

// src/core/zip.ts
var CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

// cli/forkhell.ts
var tty = process.stdout.isTTY && !process.env.NO_COLOR;
var paint = (code) => (s) => tty ? `\x1B[${code}m${s}\x1B[0m` : s;
var red = paint("31");
var dim = paint("2");
var bold = paint("1");
var yellow = paint("33");
var green = paint("32");
function die(msg) {
  console.error(red(`\u2620 ${msg}`));
  process.exit(1);
}
function args(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=");
      if (v !== void 0) flags[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith("--")) flags[k] = argv[++i];
      else flags[k] = true;
    } else pos.push(a);
  }
  return { pos, flags };
}
function token() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || void 0;
  } catch {
    return void 0;
  }
}
function repoFromGit(dir) {
  try {
    const url = execFileSync("git", ["-C", dir, "remote", "get-url", "origin"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return /github\.com/.test(url) ? url : void 0;
  } catch {
    return void 0;
  }
}
var SKIP = /(^|[/\\])(node_modules|dist|build|out|vendor|\.git|\.next|coverage|target|__pycache__|\.venv|venv)([/\\]|$)/;
function localSource(root) {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      const rel = relative(root, full).split(sep).join("/");
      if (SKIP.test(rel)) continue;
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else files.push({ path: rel, size: st.size });
    }
  };
  walk(root);
  return {
    label: root,
    listFiles: async () => files,
    readFile: async (p) => {
      try {
        return readFileSync(join(root, p), "utf8");
      } catch {
        return null;
      }
    }
  };
}
function localInfo(dir) {
  let name = resolve(dir).split(sep).pop() ?? "repo";
  let description = "";
  try {
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    name = pkg.name ?? name;
    description = pkg.description ?? "";
  } catch {
  }
  return { owner: "local", name, description, stars: 0, forks: 0, openIssues: 0, language: "", url: resolve(dir), defaultBranch: "" };
}
function progress(done, total) {
  if (tty) process.stderr.write(`\r${dim(`  scanning the crypt\u2026 ${done}/${total} files`)}`);
  if (tty && done === total) process.stderr.write("\n");
}
async function target(arg, gh) {
  const isDir = !arg || existsSync(arg);
  if (isDir) {
    const dir = arg ?? ".";
    const remote = repoFromGit(dir);
    return { dir, source: localSource(resolve(dir)), info: localInfo(dir), remote: remote ? parseRepo(remote) : void 0 };
  }
  const { owner, repo } = parseRepo(arg);
  const info = await gh.repo(owner, repo);
  return { dir: void 0, source: gh.source(owner, repo, info.defaultBranch), info, remote: { owner, repo } };
}
async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { pos, flags } = args(rest);
  const gh = new GitHub({ token: token() });
  switch (cmd) {
    case "explain":
    case "scan": {
      const t = await target(pos[0], gh);
      const { analysis } = await analyzeRepo(t.source, { onProgress: progress });
      let info = t.info;
      let issues = [];
      if (t.remote) {
        info = t.dir ? { ...await gh.repo(t.remote.owner, t.remote.repo).catch(() => info) } : info;
        issues = await gh.issues(t.remote.owner, t.remote.repo).catch(() => []);
      }
      const md = buildReport(info, analysis, issues);
      if (flags.out) {
        writeFileSync(String(flags.out), md);
        console.log(green(`\u271D Breakdown written to ${flags.out}`));
      } else console.log(md);
      return;
    }
    case "map": {
      const t = await target(pos[0], gh);
      const { analysis } = await analyzeRepo(t.source, { onProgress: progress });
      console.log(moduleMermaid(analysis));
      return;
    }
    case "issues": {
      const r = flags.repo ? parseRepo(String(flags.repo)) : (() => {
        const url = repoFromGit(".");
        return url ? parseRepo(url) : die("Not a GitHub repo here. Pass --repo owner/repo.");
      })();
      const issues = await gh.issues(r.owner, r.repo);
      console.log(bold(red(`
  \u2620 ${r.owner}/${r.repo}: ${issues.length} open issues, most haunted first
`)));
      for (const { issue, haunt } of rankIssues(issues).slice(0, Number(flags.limit ?? 20))) {
        const color = haunt.level === "haunted" ? red : haunt.level === "restless" ? yellow : dim;
        console.log(`  ${color(String(haunt.total).padStart(3))}  ${bold("#" + issue.number)} ${issue.title.slice(0, 70)}  ${dim(issue.labels.join(", "))}`);
      }
      console.log(dim(`
  Turn one into a Kiro spec: forkhell fix <number>
`));
      return;
    }
    case "fix": {
      const n = Number(pos[0]);
      if (!Number.isInteger(n) || n <= 0) die("Usage: forkhell fix <issue-number> [--repo owner/repo] [--dir .]");
      const dir = String(flags.dir ?? ".");
      const remoteArg = flags.repo ? String(flags.repo) : repoFromGit(dir);
      if (!remoteArg) die("No GitHub remote found. Pass --repo owner/repo.");
      const { owner, repo } = parseRepo(remoteArg);
      const here = repoFromGit(dir);
      const hereRepo = here ? parseRepo(here) : void 0;
      const local = !!hereRepo && hereRepo.owner.toLowerCase() === owner.toLowerCase() && hereRepo.repo.toLowerCase() === repo.toLowerCase();
      const [info, issue, prs] = await Promise.all([gh.repo(owner, repo), gh.issue(owner, repo, n), gh.pulls(owner, repo).catch(() => [])]);
      const source = local ? localSource(resolve(dir)) : gh.source(owner, repo, info.defaultBranch);
      console.error(dim(`  summoning #${n} "${issue.title}" from ${local ? resolve(dir) : `${owner}/${repo}`}`));
      const { analysis, contents } = await analyzeRepo(source, { onProgress: progress });
      const ctx = buildIssueContext(issue, analysis, contents, prs);
      const spec = buildKiroSpec(ctx, analysis, info);
      const outDir = join(dir, spec.dir);
      mkdirSync(outDir, { recursive: true });
      writeFileSync(join(outDir, "requirements.md"), spec.requirements);
      writeFileSync(join(outDir, "design.md"), spec.design);
      writeFileSync(join(outDir, "tasks.md"), spec.tasks);
      writeFileSync(join(outDir, "prompt.md"), spec.prompt);
      console.log(bold(red(`
  \u2620 #${n} bound into a Kiro spec  `)) + dim(`haunt ${ctx.haunt.total}/100`));
      console.log(`  ${green("\u271D")} ${join(spec.dir, "requirements.md")}`);
      console.log(`  ${green("\u271D")} ${join(spec.dir, "design.md")}`);
      console.log(`  ${green("\u271D")} ${join(spec.dir, "tasks.md")}`);
      console.log(`  ${green("\u271D")} ${join(spec.dir, "prompt.md")} ${dim("(for agents without Kiro specs)")}`);
      if (ctx.files.length) {
        console.log(dim("\n  Likely code:"));
        for (const f of ctx.files.slice(0, 5)) console.log(`   ${yellow(String(f.score).padStart(3))}  ${f.path}  ${dim(f.reasons[0] ?? "")}`);
      }
      console.log(dim(`
  Next: open this folder in Kiro, pick the spec "${spec.dir.split("/").pop()}", and run the tasks.
`));
      return;
    }
    default:
      console.log(`${bold(red("FORKHELL"))} ${dim("\xB7 see how a repo works, then send its issues to Kiro")}

  ${bold("forkhell explain")} [dir | owner/repo] [--out FORKHELL.md]   repo breakdown and onboarding guide
  ${bold("forkhell issues")}  [--repo owner/repo] [--limit 20]        open issues, most haunted first
  ${bold("forkhell fix")} <n> [--repo owner/repo] [--dir .]           write .kiro/specs/fix-issue-<n>/
  ${bold("forkhell map")}     [dir | owner/repo]                      module graph (Mermaid)

  ${dim("Token: GITHUB_TOKEN, GH_TOKEN or `gh auth login`. Optional: without one you get 60 GitHub calls per hour.")}
`);
  }
}
main().catch((e) => die(e instanceof Error ? e.message : String(e)));
