export const TRASH_RETENTION_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

/** Whole days left before a trashed message is permanently removed. */
export function trashDaysLeft(deletedAt?: string | null, now = Date.now()) {
  if (!deletedAt) return null
  const expiresAt = new Date(deletedAt).getTime() + TRASH_RETENTION_DAYS * DAY_MS
  if (Number.isNaN(expiresAt)) return null
  return Math.max(0, Math.ceil((expiresAt - now) / DAY_MS))
}

export function trashExpiryLabel(deletedAt?: string | null, now = Date.now()) {
  const days = trashDaysLeft(deletedAt, now)
  if (days === null) return null
  if (days <= 0) return "expira hoje"
  return days === 1 ? "expira em 1 dia" : `expira em ${days} dias`
}
