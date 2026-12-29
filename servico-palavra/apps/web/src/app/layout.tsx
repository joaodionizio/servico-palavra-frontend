import type { Metadata } from "next";
import { OperationalPerformance } from "@/components/OperationalPerformance";
import { MaintenanceBoundary } from "@/components/auth/MaintenanceBoundary";
import { AuthProvider } from "@/hooks/useAuth";
import "./globals.css";
import "./tokens.css";
import "./design-system.css";
import "./responsive-hardening.css";
import "./theme-contrast.css";
import "./experience-visual.css";

export const metadata: Metadata = {
  title: "Servico da Palavra",
  description: "Plataforma de Formacao Biblica e Espiritual",
  icons: {
    icon: "/sentinelas-180.png",
    shortcut: "/sentinelas-180.png",
    apple: "/sentinelas-180.png"
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning data-scroll-behavior="smooth">
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: `(()=>{var m=matchMedia("(prefers-color-scheme: dark)");function sync(){var t;try{t=localStorage.getItem("servico-palavra-theme")}catch(e){}document.documentElement.classList.toggle("dark",t==="dark"||(t!=="light"&&m.matches));window.dispatchEvent(new Event("servico-palavra-theme-change"))}sync();window.addEventListener("storage",e=>{if(e.key==="servico-palavra-theme"||e.key===null)sync()});m.addEventListener("change",sync)})()`
          }}
        />
        <OperationalPerformance />
        <MaintenanceBoundary><AuthProvider>{children}</AuthProvider></MaintenanceBoundary>
      </body>
    </html>
  );
}
