import type { ReactNode } from "react";

export function PageHeading({ eyebrow, title, description, detail }: {
  eyebrow?: string;
  title: string;
  description?: string;
  detail?: ReactNode;
}) {
  return (
    <header className="sp-page-heading">
      {eyebrow && <p className="sp-eyebrow">{eyebrow}</p>}
      <h1 className="sp-display-title">{title}</h1>
      {description && <p className="sp-heading-description">{description}</p>}
      {detail && <p className="sp-heading-detail">{detail}</p>}
    </header>
  );
}
