#!/usr/bin/env node
/**
 * Validação automática pré-deploy / CI.
 * Uso: npm run validate
 */
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { join, relative } from "node:path"

const rawRoot = process.cwd()
const root = process.platform === "win32" ? rawRoot.replace(/^[a-z]:/, (match) => match.toUpperCase()) : rawRoot
const failures = []
const warnings = []

function ok(message) {
  console.log(`✓ ${message}`)
}

function fail(message) {
  failures.push(message)
  console.error(`✗ ${message}`)
}

function warn(message) {
  warnings.push(message)
  console.warn(`! ${message}`)
}

function run(command, args, label) {
  console.log(`\n→ ${label}`)
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  })
  if (result.status !== 0) fail(`${label} falhou (código ${result.status ?? "desconhecido"})`)
  else ok(label)
  return result.status === 0
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next" || entry === ".open-next" || entry === ".git" || entry === ".wrangler") continue
    const full = join(dir, entry)
    const stat = statSync(full)
    if (stat.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

console.log("PinPoint Correio — validação automática\n")

// 1) Ficheiros críticos
const requiredFiles = [
  "package.json",
  "wrangler.jsonc",
  "open-next.config.ts",
  "lib/supabase/env.ts",
  "lib/supabase/public-defaults.ts",
  "lib/supabase/client.ts",
  "lib/supabase/server.ts",
  "lib/app-url.ts",
  "lib/transactional-email.ts",
  "app/api/mail/settings/route.ts",
  ".env.example",
  ".env.production",
]
for (const file of requiredFiles) {
  if (existsSync(join(root, file))) ok(`ficheiro ${file}`)
  else fail(`ficheiro em falta: ${file}`)
}

// 2) .env.example tem chaves públicas necessárias
const example = readFileSync(join(root, ".env.example"), "utf8")
for (const key of [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_URL",
  "SUPABASE_SECRET_KEY",
  "RESEND_API_KEY",
  "RESEND_EMAIL_DOMAIN",
  "NEXT_PUBLIC_APP_URL",
  "APP_URL",
]) {
  if (example.includes(`${key}=`)) ok(`.env.example → ${key}`)
  else fail(`.env.example sem ${key}`)
}

// 3) wrangler vars públicas (produção Cloudflare)
const wrangler = readFileSync(join(root, "wrangler.jsonc"), "utf8")
for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_APP_URL"]) {
  if (wrangler.includes(`"${key}"`)) ok(`wrangler.jsonc → ${key}`)
  else fail(`wrangler.jsonc sem var pública ${key}`)
}

// 4) Sem Analytics Vercel no layout (host = Cloudflare)
const layout = readFileSync(join(root, "app/layout.tsx"), "utf8")
if (/@vercel\/analytics/.test(layout)) fail("app/layout.tsx ainda importa @vercel/analytics")
else ok("layout sem @vercel/analytics")

const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"))
if (pkg.dependencies?.["@vercel/analytics"] || pkg.devDependencies?.["@vercel/analytics"]) {
  fail("package.json ainda lista @vercel/analytics")
} else {
  ok("package.json sem @vercel/analytics")
}

// 5) Sem secrets óbvios no working tree commitável
const secretPatterns = [
  /sb_secret_[A-Za-z0-9_-]+/,
  /re_[A-Za-z0-9]{20,}/,
  /SUPABASE_SERVICE_ROLE_KEY\s*=\s*["']?eyJ/,
]
const scanned = walk(root).filter((file) => {
  const rel = relative(root, file).replace(/\\/g, "/")
  if (rel.startsWith("scripts/")) return false
  if (rel === "package-lock.json") return false
  return /\.(ts|tsx|js|mjs|jsonc|md|example)$/.test(rel) || rel === "wrangler.jsonc"
})
for (const file of scanned) {
  const rel = relative(root, file).replace(/\\/g, "/")
  const text = readFileSync(file, "utf8")
  for (const pattern of secretPatterns) {
    if (pattern.test(text) && !rel.includes(".env.example")) {
      fail(`possível segredo em ${rel}`)
    }
  }
}
ok("scan de segredos em ficheiros de código")

// 6) Testes unitários
run("npm", ["run", "test"], "vitest")

// 7) Typecheck (não bloqueia build Next, mas reporta)
const tscBin = join(root, "node_modules", "typescript", "bin", "tsc")
const tsc = spawnSync(process.execPath, [tscBin, "--noEmit", "--pretty", "false"], {
  cwd: root,
  encoding: "utf8",
  env: process.env,
})
if (tsc.status === 0) ok("typescript --noEmit")
else {
  const lines = (tsc.stdout || tsc.stderr || "").trim().split(/\r?\n/).filter(Boolean)
  warn(`typescript reportou ${lines.length || "erros"} (next build ignora, mas deve ser revisto)`)
  if (lines.length) console.warn(lines.slice(0, 20).join("\n"))
}

console.log("\n────────")
if (warnings.length) console.log(`${warnings.length} aviso(s)`)
if (failures.length) {
  console.error(`${failures.length} falha(s)`)
  for (const item of failures) console.error(` - ${item}`)
  process.exit(1)
}
console.log("Validação OK")
process.exit(0)
