import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { Field } from "@/components/ui/Field";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  help?: string;
  error?: string;
  announceError?: boolean;
};

export function Input({ label, help, error, announceError, className, ...props }: InputProps) {
  return (
    <Field label={label} help={help} error={error} announceError={announceError}>
      {(attributes) => <input {...props} {...attributes} className={cn("ui-input", className)} />}
    </Field>
  );
}
