import { notFound } from "next/navigation"
import { PresentationPreview } from "@/components/presentation-preview"

export default function PresentationPage() {
  if (process.env.NODE_ENV === "production" && process.env.VERCEL_ENV !== "preview") notFound()
  return <PresentationPreview />
}
