import type { Metadata } from "next";
import { MerchantFooter } from "@/components/merchant-footer";
import { merchantPrototype } from "@/lib/merchant-prototype";
import "./globals.css";

export const metadata: Metadata = {
  title: "Global Trade Intelligence",
  description: merchantPrototype
    ? "Jelajahi data ekspor Indonesia dan bandingkan pasar tujuan berdasarkan statistik BPS."
    : "Evidence-backed trade monitoring and competitive intelligence.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={merchantPrototype ? "id" : "en"} className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}{merchantPrototype && <MerchantFooter />}</body>
    </html>
  );
}
