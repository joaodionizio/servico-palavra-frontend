import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label"> & {
  label: string;
  icon: ReactNode;
};

export function IconButton({ label, icon, className, ...props }: IconButtonProps) {
  return (
    <Button type="button" variant="ghost" className={cn("ui-icon-button", className)} aria-label={label} title={label} {...props}>
      <span aria-hidden="true">{icon}</span>
    </Button>
  );
}
