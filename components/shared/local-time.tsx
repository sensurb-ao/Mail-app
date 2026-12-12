"use client"

import { useEffect, useState } from "react"

type LocalTimeProps = {
  value: string
  format?: "date" | "date-time" | "time" | "mail"
}

function formatValue(value: string, format: NonNullable<LocalTimeProps["format"]>) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""

  if (format === "date") return date.toLocaleDateString()
  if (format === "time") return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  if (format === "mail") {
    const now = new Date()
    const sameDay = date.toDateString() === now.toDateString()
    const sameYear = date.getFullYear() === now.getFullYear()
    if (sameDay) return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    if (sameYear) return date.toLocaleDateString([], { day: "2-digit", month: "short" })
    return date.toLocaleDateString([], { day: "2-digit", month: "2-digit", year: "numeric" })
  }
  return date.toLocaleString()
}

export function LocalTime({ value, format = "date-time" }: LocalTimeProps) {
  const [formatted, setFormatted] = useState("")

  useEffect(() => {
    setFormatted(formatValue(value, format))
  }, [format, value])

  return <time dateTime={value}>{formatted || "\u00a0"}</time>
}
