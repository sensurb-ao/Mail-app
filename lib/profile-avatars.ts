import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"

export const PROFILE_AVATAR_BUCKET = "profile-avatars"
const BUCKET = PROFILE_AVATAR_BUCKET
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024
const ALLOWED_IMAGES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"])

let bucketReady: Promise<void> | null = null

async function ensureAvatarBucket() {
  if (!bucketReady) {
    bucketReady = (async () => {
      const admin = createAdminClient()
      const { data: buckets, error: listError } = await admin.storage.listBuckets()
      if (listError) throw new Error("Não foi possível preparar o armazenamento de perfil.")
      const existing = buckets?.find((bucket) => bucket.id === BUCKET || bucket.name === BUCKET)
      const config = {
        public: true,
        fileSizeLimit: MAX_AVATAR_BYTES,
        // Signatures are stored as JSON documents alongside avatar/signature images.
        allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif", "application/json"],
      }
      if (!existing) {
        const { error } = await admin.storage.createBucket(BUCKET, config)
        if (error && !/already exists|duplicate/i.test(error.message)) {
          throw new Error("Não foi possível preparar o armazenamento de perfil.")
        }
      } else {
        const { error } = await admin.storage.updateBucket(BUCKET, config)
        if (error) throw new Error("Não foi possível preparar o armazenamento de perfil.")
      }
    })().catch((error) => {
      bucketReady = null
      throw error
    })
  }
  await bucketReady
}

export function avatarPublicUrl(path: string | null | undefined) {
  if (!path) return null
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "")
  if (!base) return null
  return `${base}/storage/v1/object/public/${BUCKET}/${path}`
}

function signatureObjectPath(organizationId: string, userId: string) {
  return `${organizationId}/${userId}/signature.json`
}

export async function storeProfileAvatar(file: File, organizationId: string, userId: string, previousPath?: string | null) {
  if (!ALLOWED_IMAGES.has(file.type)) throw new Error("Utilize uma imagem JPEG, PNG, WebP ou GIF.")
  if (file.size <= 0 || file.size > MAX_AVATAR_BYTES) throw new Error("A imagem deve ter no máximo 2 MB.")

  await ensureAvatarBucket()
  const admin = createAdminClient()
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : file.type === "image/gif" ? "gif" : "jpg"
  const storagePath = `${organizationId}/${userId}/avatar-${crypto.randomUUID()}.${extension}`
  const { error } = await admin.storage.from(BUCKET).upload(storagePath, Buffer.from(await file.arrayBuffer()), {
    contentType: file.type,
    upsert: false,
  })
  if (error) throw new Error("Não foi possível guardar a imagem de perfil.")

  if (previousPath) await admin.storage.from(BUCKET).remove([previousPath]).catch(() => undefined)
  return storagePath
}

export async function removeProfileAvatar(path: string | null | undefined) {
  if (!path) return
  const admin = createAdminClient()
  await admin.storage.from(BUCKET).remove([path]).catch(() => undefined)
}

export async function storeSignatureImage(file: File, organizationId: string, userId: string) {
  if (!ALLOWED_IMAGES.has(file.type)) throw new Error("Utilize uma imagem JPEG, PNG, WebP ou GIF.")
  if (file.size <= 0 || file.size > MAX_AVATAR_BYTES) throw new Error("A imagem deve ter no máximo 2 MB.")

  await ensureAvatarBucket()
  const admin = createAdminClient()
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : file.type === "image/gif" ? "gif" : "jpg"
  const storagePath = `${organizationId}/${userId}/signature-${crypto.randomUUID()}.${extension}`
  const { error } = await admin.storage.from(BUCKET).upload(storagePath, Buffer.from(await file.arrayBuffer()), {
    contentType: file.type,
    upsert: false,
  })
  if (error) throw new Error(`Não foi possível guardar a imagem da assinatura. ${error.message}`)
  const url = avatarPublicUrl(storagePath)
  if (!url) throw new Error("Não foi possível obter o endereço público da imagem.")
  return { path: storagePath, url }
}

export async function saveSignatureDocument(organizationId: string, userId: string, html: string | null, text: string | null) {
  await ensureAvatarBucket()
  const admin = createAdminClient()
  const path = signatureObjectPath(organizationId, userId)
  if (!html) {
    await admin.storage.from(BUCKET).remove([path]).catch(() => undefined)
    return null
  }
  const payload = JSON.stringify({ html, text: text || "" })
  const { error } = await admin.storage.from(BUCKET).upload(path, Buffer.from(payload, "utf8"), {
    contentType: "application/json",
    upsert: true,
  })
  if (error) throw new Error(`Não foi possível guardar a assinatura. ${error.message}`)
  return path
}

export async function loadSignatureDocument(organizationId: string, userId: string, fallbackHtml?: string | null, fallbackText?: string | null) {
  const admin = createAdminClient()
  const path = signatureObjectPath(organizationId, userId)
  const { data, error } = await admin.storage.from(BUCKET).download(path)
  if (error || !data) {
    return {
      html: typeof fallbackHtml === "string" ? fallbackHtml : "",
      text: typeof fallbackText === "string" ? fallbackText : "",
    }
  }
  try {
    const parsed = JSON.parse(await data.text()) as { html?: string; text?: string }
    return {
      html: typeof parsed.html === "string" ? parsed.html : "",
      text: typeof parsed.text === "string" ? parsed.text : "",
    }
  } catch {
    return {
      html: typeof fallbackHtml === "string" ? fallbackHtml : "",
      text: typeof fallbackText === "string" ? fallbackText : "",
    }
  }
}
