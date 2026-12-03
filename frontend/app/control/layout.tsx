import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./control.css";
export const metadata: Metadata = { title: "Organizer control | NACU", robots: { index: false, follow: false } };
export default function ControlLayout({children}: {children:ReactNode}) { return children; }
