import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { BeforeAfterCompare, Button } from "../../ui/primitives";

export function ImageComparison({
  before,
  after,
  onClose,
}: {
  before: string;
  after: string;
  onClose: () => void;
}) {
  const compareDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = compareDialog.current;
    if (!dialog) return;
    const returnFocus = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      returnFocus?.focus();
      URL.revokeObjectURL(before);
      URL.revokeObjectURL(after);
    };
  }, [before, after]);
  return (
    <dialog
      ref={compareDialog}
      className="compare-modal"
      aria-label="Image comparison"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key !== "Tab") return;
        const controls = e.currentTarget.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]',
        );
        const first = controls[0],
          last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="panel">
        <header className="panel-head">
          Source / actual result
          <Button
            aria-label="Close comparison"
            variant="ghost"
            onClick={onClose}
          >
            <X size={18} />
          </Button>
        </header>
        <BeforeAfterCompare before={before} after={after} />
      </div>
    </dialog>
  );
}
