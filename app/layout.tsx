import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Preguntas de la noche · Beers & Code",
  description: "Las preguntas de la sala, votadas en vivo.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
