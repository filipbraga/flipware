import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Link from "next/link";
import { ModuleNav } from "@/app/components/ModuleNav";
import { ThemeToggle, THEME_INIT_SCRIPT } from "@/app/components/ThemeToggle";
import { AdSenseScript } from "@/app/components/AdSense";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "TestaPC — Diagnóstico de Hardware e Periféricos",
  description: "Teste CPU, GPU, teclado, monitor, dead pixel, mouse, gamepad, áudio e rede direto no navegador.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${jetbrains.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-surface font-sans text-on-surface min-h-screen flex flex-col antialiased">
        <header className="border-b border-outline-variant bg-surface sticky top-0 z-50">
          <div className="max-w-7xl mx-auto px-6 py-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Link href="/" className="inline-flex items-center gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="shrink-0">
                  <rect x="1" y="1" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M5.5 6.5H14.5M5.5 10H11.5M5.5 13.5H8.5" stroke="#10B981" strokeWidth="1.5" strokeLinecap="square" />
                  <rect x="13" y="12" width="2.5" height="2.5" fill="#F59E0B" />
                </svg>
                <span className="font-mono text-[13px] tracking-widest uppercase font-semibold">
                  Testa<span className="text-primary">PC</span>
                </span>
              </Link>
              <span className="h-4 w-px bg-outline-variant" aria-hidden />
              <span className="font-mono text-xs text-on-surface-muted">v0.1</span>
            </div>
            <ThemeToggle />
          </div>

          <div className="border-t border-outline-variant ">
            <ModuleNav className="max-w-7xl mx-auto px-6" />
          </div>
        </header>

        <main className="flex-grow max-w-7xl w-full mx-auto px-6 py-10">{children}</main>

        <footer className="border-t border-outline-variant">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-6 py-4 font-mono text-[11px] tracking-wider text-on-surface-muted text-center">
            <span>TESTAPC · 100% GRATUITO</span>
            <Link href="/privacidade" className="underline underline-offset-2 hover:text-on-surface">
              POLÍTICA DE PRIVACIDADE
            </Link>
          </div>
        </footer>
        <AdSenseScript />
      </body>
    </html>
  );
}