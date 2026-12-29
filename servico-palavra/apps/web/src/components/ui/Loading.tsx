export function Loading({ label = "Carregando..." }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="sp-loading-list">
      <p className="sp-loading-label">{label}</p>
      <p className="sp-loading-description">Buscando dados atualizados.</p>
      <div className="sp-loading-items" aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <div className="sp-loading-item" key={index}>
            <div className="sp-skeleton sp-loading-art" />
            <div className="sp-loading-lines"><div className="sp-skeleton sp-skeleton-line" /><div className="sp-skeleton sp-skeleton-bar" /></div>
          </div>
        ))}
      </div>
    </div>
  );
}
