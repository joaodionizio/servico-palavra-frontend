import { useId, type ReactNode } from "react";

type FieldProps = {
  label: string;
  children: (attributes: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
  help?: string;
  error?: string;
  announceError?: boolean;
};

export function Field({ label, children, help, error, announceError = false }: FieldProps) {
  const id = useId();
  const descriptionId = help || error ? `${id}-description` : undefined;
  return (
    <div className="ui-field">
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-describedby": descriptionId, "aria-invalid": error ? true : undefined })}
      {descriptionId && <span id={descriptionId} role={error && announceError ? "alert" : undefined} className={error ? "ui-field-error" : "ui-field-help"}>{error ?? help}</span>}
    </div>
  );
}
