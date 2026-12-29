"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, type ComponentProps } from "react";

export function NavigationLink({ href, prefetch, onPointerEnter, onFocus, ...props }: ComponentProps<typeof Link>) {
  const router = useRouter();
  const requested = useRef<string | null>(null);
  const priority = href === "/app/formacoes";
  function anticipate() {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (!priority || requested.current === href ||
      connection?.saveData || connection?.effectiveType === "slow-2g" || connection?.effectiveType === "2g") return;
    requested.current = String(href);
    router.prefetch(String(href));
  }
  return <Link {...props} href={href} prefetch={prefetch ?? false}
    onPointerEnter={event => {
      onPointerEnter?.(event);
      if (event.pointerType === "mouse") anticipate();
    }}
    onFocus={event => {
      onFocus?.(event);
      if (event.currentTarget.matches(":focus-visible")) anticipate();
    }} />;
}
