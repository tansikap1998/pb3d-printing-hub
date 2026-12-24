"use client"
import { SessionProvider } from "next-auth/react"
import { ThemeProvider } from "./ThemeProvider"
import { LangProvider } from "@/lib/i18n"

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider><LangProvider>{children}</LangProvider></ThemeProvider>
    </SessionProvider>
  )
}
