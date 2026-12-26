import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { Field } from "@/components/ui/Field";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  help?: string;
  error?: string;
};

export function Input({ label, help, error, className, ...props }: InputProps) {
  return (
    <Field label={label} help={help} error={error}>
      {(attributes) => <input {...props} {...attributes} className={cn("ui-input", className)} />}
    </Field>
  );
}
