"use client"

import { useEffect, useState } from "react"

type LocalTimeProps = {
  value: string
  format?: "date" | "date-time"
}

export function LocalTime({ value, format = "date-time" }: LocalTimeProps) {
  const [formatted, setFormatted] = useState("")

  useEffect(() => {
    const date = new Date(value)
    setFormatted(format === "date" ? date.toLocaleDateString() : date.toLocaleString())
  }, [format, value])

  return <time dateTime={value}>{formatted || "\u00a0"}</time>
}
