import type { Metadata, Viewport } from "next";
import { Avisos } from "@/componentes/formulario";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Trivum 3D", template: "%s | Trivum 3D" }, description: "Gestão para empresas de impressão 3D: do orçamento à entrega." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#14212b" };

export default function Raiz({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body>{children}<Avisos /></body></html>;
}
