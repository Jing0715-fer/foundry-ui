import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { Providers } from "@/components/providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Foundry — Protein Design Toolkit",
  description:
    "Interactive UI for RosettaCommons/foundry — run RFD3, RF3, and ProteinMPNN/LigandMPNN/SolubleMPNN for de novo protein design, structure prediction, and inverse folding.",
  keywords: [
    "Foundry",
    "RosettaCommons",
    "RFdiffusion3",
    "RFD3",
    "RosettaFold3",
    "RF3",
    "ProteinMPNN",
    "LigandMPNN",
    "protein design",
    "inverse folding",
    "structure prediction",
  ],
  authors: [{ name: "RosettaCommons" }],
  icons: {
    icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg",
  },
  openGraph: {
    title: "Foundry — Protein Design Toolkit",
    description:
      "Run RFD3, RF3, and ProteinMPNN/LigandMPNN/SolubleMPNN for de novo protein design, structure prediction, and inverse folding.",
    siteName: "Foundry UI",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <Providers>
          {children}
          <Toaster />
          <SonnerToaster richColors position="bottom-right" />
        </Providers>
      </body>
    </html>
  );
}
