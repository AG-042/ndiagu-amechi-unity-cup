import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { PublicAnalytics } from "./public-analytics";

export const metadata: Metadata = {
  title: "Ndiagu Amechi Unity Cup",
  description: "Fixtures, results, standings and player leaders for the Ndiagu Amechi Unity Cup.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}<PublicAnalytics /></body></html>;
}
