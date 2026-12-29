import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type StatusNoticeProps = {
  children: ReactNode;
  variant?: "success" | "error" | "info" | "unavailable";
  className?: string;
};

const icons = {
  success: "✓",
  error: "!",
  info: "i",
  unavailable: "!"
};

export function StatusNotice({ children, variant = "info", className }: StatusNoticeProps) {
  const isError = variant === "error";

  return (
    <div
      className={cn("status-notice ui-notice flex items-start gap-3 px-4 py-3 text-sm font-semibold", className)}
      data-variant={variant}
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      aria-atomic="true"
    >
      <span className="status-notice-icon" aria-hidden="true">{icons[variant]}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </div>
  );
}
