import type { Metadata } from "next";
import { OperationalPerformance } from "@/components/OperationalPerformance";
import { MaintenanceBoundary } from "@/components/auth/MaintenanceBoundary";
import { AuthProvider } from "@/hooks/useAuth";
import "./globals.css";
import "./tokens.css";
import "./design-system.css";
import "./responsive-hardening.css";
import "./admin-experience.css";
import "./theme-contrast.css";

export const metadata: Metadata = {
  title: "Servico da Palavra",
  description: "Plataforma de Formacao Biblica e Espiritual",
  icons: {
    icon: "/sentinelas-da-manha.png",
    shortcut: "/sentinelas-da-manha.png",
    apple: "/sentinelas-da-manha.png"
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning data-scroll-behavior="smooth">
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("servico-palavra-theme");var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}`
          }}
        />
        <OperationalPerformance />
        <MaintenanceBoundary><AuthProvider>{children}</AuthProvider></MaintenanceBoundary>
      </body>
    </html>
  );
}
