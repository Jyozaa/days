import type { Metadata } from "next";
import { Open_Sans } from "next/font/google";
import "./globals.css";
const font = Open_Sans({
  subsets: ["latin"],
  weight: ["400", "600"],
  display: "swap",
});
export const metadata: Metadata = {
  title: "days.",
  description: "A life, one calendar day at a time.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={font.className}>{children}</body>
    </html>
  );
}
