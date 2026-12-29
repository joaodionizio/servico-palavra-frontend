import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("ui-badge inline-flex rounded-full px-3 py-1 text-xs font-bold", className)}>
      {children}
    </span>
  );
}
