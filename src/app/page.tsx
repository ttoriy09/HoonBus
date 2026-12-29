import type { Metadata } from "next";
import { HoonverseApp } from "@/components/hoonverse-app";

export const metadata: Metadata = {
  alternates: { canonical: "/" }
};

export default function HomePage() {
  return <HoonverseApp />;
}
