import type { Metadata } from "next";
import { MerchantFooter } from "@/components/merchant-footer";
import { merchantPrototype, prototypeLabel, prototypeNotice } from "@/lib/merchant-prototype";
import "./globals.css";

const appName = "Global Trade Intelligence";
const prototypeTitle = `${appName} | ${prototypeLabel}`;

export const metadata: Metadata = merchantPrototype ? {
  title: prototypeTitle,
  description: prototypeNotice,
  openGraph: {
    title: prototypeTitle,
    description: prototypeNotice,
    siteName: appName,
    locale: "id_ID",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: prototypeTitle,
    description: prototypeNotice,
  },
} : {
  title: appName,
  description: "Evidence-backed trade monitoring and competitive intelligence.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={merchantPrototype ? "id" : "en"} className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}{merchantPrototype && <MerchantFooter />}</body>
    </html>
  );
}
