import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { IconButton } from "@/components/ui";
import { ImportPanel } from "./ImportPanel";

/** A side sheet over the current page. Native dialog: focus trap, Escape and inert background come from the browser. */
export function ImportDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
      className="drawer m-0 ml-auto h-dvh max-h-dvh w-[min(46rem,100vw)] max-w-none border-l border-line-strong bg-bg p-0 text-text shadow-(--shadow)"
    >
      {open && (
        <div className="scroll-thin h-full overflow-y-auto p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 id={id} className="display text-lg">
              Import games
            </h2>
            <IconButton
              label="Close"
              icon={X}
              onClick={onClose}
              className="-mr-2"
            />
          </div>
          <ImportPanel compact onImported={undefined} />
        </div>
      )}
    </dialog>
  );
}
