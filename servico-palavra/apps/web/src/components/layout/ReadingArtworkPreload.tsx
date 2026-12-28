"use client";

import { usePathname } from "next/navigation";

export function ReadingArtworkPreload() {
  const pathname = usePathname();
  if (!["/app", "/app/dashboard", "/app/plano-biblico"].includes(pathname)) return null;
  return <link rel="preload" as="image" href="/visual/v14-biblia.avif" type="image/avif" fetchPriority="high" />;
}
