import Link from "next/link";
import { NavigationLink } from "@/components/layout/NavigationLink";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type BaseProps = {
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "gold" | "danger";
  className?: string;
};

type ButtonProps = BaseProps &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    loading?: boolean;
    loadingLabel?: ReactNode;
  };

type LinkButtonProps = BaseProps & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean };

const variants = {
  primary: "ui-button-primary",
  secondary: "ui-button-secondary",
  ghost: "ui-button-ghost",
  gold: "ui-button-gold",
  danger: "ui-button-danger"
};

const base = "ui-control inline-flex items-center justify-center px-5 py-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-60";

export function Button({ children, variant = "primary", className, loading = false, loadingLabel, disabled, ...props }: ButtonProps) {
  return (
    <button className={cn(base, variants[variant], className)} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <span className="ui-button-spinner" aria-hidden="true" />}
      <span>{loading ? loadingLabel ?? children : children}</span>
    </button>
  );
}

export function LinkButton({ children, variant = "primary", className, href, prefetch, ...props }: LinkButtonProps) {
  const LinkComponent = href.startsWith("/app") || href.startsWith("/admin") ? NavigationLink : Link;
  return (
    <LinkComponent href={href} prefetch={prefetch} className={cn(base, variants[variant], className)} {...props}>
      {children}
    </LinkComponent>
  );
}
