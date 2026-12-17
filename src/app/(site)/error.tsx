"use client";
import { ErrorScreen } from "@/components/layout/error-screen";

export default function SiteError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen {...props} />;
}
