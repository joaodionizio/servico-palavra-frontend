"use client";

import { useId } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";

export function DeleteConfirmation({ name, onClose, onConfirm }: {
  name: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const title = useId();
  const description = useId();
  return (
    <Modal labelledBy={title} describedBy={description} onClose={onClose} initialFocusSelector="[data-cancel]">
      <h2 id={title} className="ui-dialog-title">Confirmar exclusão</h2>
      <p id={description} className="mt-3">Excluir {name}? Esta ação não pode ser desfeita.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button type="button" variant="secondary" data-cancel onClick={onClose}>Cancelar</Button>
        <Button type="button" variant="danger" onClick={onConfirm}>Excluir</Button>
      </div>
    </Modal>
  );
}
