import { createServer } from "node:http"
import { readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const envFile = resolve(process.env.ENV_FILE ?? join(here, "..", "..", ".env.local"))
const port = Number(process.env.PORT ?? 4000)

function loadEnv(path) {
  const values = {}
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (match) values[match[1]] = match[2].replace(/^["']|["']$/g, "")
  }
  return values
}

const env = loadEnv(envFile)
const supabaseUrl = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "")
const secretKey = env.SUPABASE_SECRET_KEY
if (!supabaseUrl || !secretKey) {
  console.error(`SUPABASE_URL e SUPABASE_SECRET_KEY são obrigatórias em ${envFile}`)
  process.exit(1)
}

async function supabase(path, init = {}) {
  const response = await fetch(`${supabaseUrl}${path}`, {
    ...init,
    headers: {
      apikey: secretKey,
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  })
  const text = await response.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = { message: text } }
  return { ok: response.ok, status: response.status, data }
}

function errorMessage(result) {
  const data = result.data ?? {}
  return data.msg || data.message || data.error_description || data.error || `Erro ${result.status}`
}

async function listAllUsers() {
  const users = []
  for (let page = 1; ; page++) {
    const result = await supabase(`/auth/v1/admin/users?page=${page}&per_page=1000`)
    if (!result.ok) throw new Error(errorMessage(result))
    const batch = result.data?.users ?? []
    users.push(...batch)
    if (batch.length < 1000) return users
  }
}

async function listAdmins() {
  const result = await supabase("/rest/v1/platform_admins?select=user_id,created_at&order=created_at.asc")
  if (!result.ok) throw new Error(errorMessage(result))
  const users = await listAllUsers()
  return result.data.map((row) => ({
    userId: row.user_id,
    email: users.find((user) => user.id === row.user_id)?.email ?? "(desconhecido)",
    createdAt: row.created_at,
  }))
}

async function createAdmin({ email, password }) {
  const normalizedEmail = String(email ?? "").trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) throw new Error("E-mail inválido.")

  let user = (await listAllUsers()).find((candidate) => candidate.email?.toLowerCase() === normalizedEmail)
  let created = false
  if (!user) {
    if (String(password ?? "").length < 8) throw new Error("A senha precisa de pelo menos 8 caracteres.")
    const result = await supabase("/auth/v1/admin/users", {
      method: "POST",
      body: JSON.stringify({ email: normalizedEmail, password, email_confirm: true }),
    })
    if (!result.ok) throw new Error(errorMessage(result))
    user = result.data
    created = true
  }

  const insert = await supabase("/rest/v1/platform_admins?on_conflict=user_id", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ user_id: user.id }),
  })
  if (!insert.ok) throw new Error(`Usuário ${created ? "criado" : "encontrado"}, mas falhou ao registrar como admin: ${errorMessage(insert)}`)

  return { userId: user.id, email: user.email, created }
}

async function removeAdmin({ userId }) {
  if (!/^[0-9a-f-]{36}$/i.test(String(userId ?? ""))) throw new Error("ID inválido.")
  const result = await supabase(`/rest/v1/platform_admins?user_id=eq.${userId}`, { method: "DELETE" })
  if (!result.ok) throw new Error(errorMessage(result))
  return { ok: true }
}

async function readJson(request) {
  let body = ""
  for await (const chunk of request) body += chunk
  return body ? JSON.parse(body) : {}
}

function send(response, status, payload, type = "application/json; charset=utf-8") {
  response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" })
  response.end(type.startsWith("application/json") ? JSON.stringify(payload) : payload)
}

const html = readFileSync(join(here, "index.html"))

createServer(async (request, response) => {
  try {
    if (request.method === "GET" && request.url === "/") return send(response, 200, html, "text/html; charset=utf-8")
    if (request.method === "GET" && request.url === "/api/admins") return send(response, 200, { admins: await listAdmins() })
    if (request.method === "POST" && request.url === "/api/admins") return send(response, 201, await createAdmin(await readJson(request)))
    if (request.method === "DELETE" && request.url === "/api/admins") return send(response, 200, await removeAdmin(await readJson(request)))
    send(response, 404, { error: "Não encontrado" })
  } catch (error) {
    send(response, 400, { error: error.message })
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`Painel de admin da plataforma: http://localhost:${port}`)
  console.log(`Projeto Supabase: ${supabaseUrl}`)
})
