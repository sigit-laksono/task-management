import { Pencil } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

/**
 * Click-to-edit text. Enter saves (Ctrl+Enter when multiline), Esc cancels, clicking away saves.
 * Shows `placeholder` in muted text when empty so the field is discoverable.
 */
export function InlineEdit({
  value,
  onSave,
  placeholder,
  ariaLabel,
  multiline = false,
  maxLength,
  className,
  inputClassName,
}: {
  value: string;
  onSave: (next: string) => void | Promise<void>;
  placeholder: string;
  ariaLabel: string;
  multiline?: boolean;
  maxLength?: number;
  className?: string;
  inputClassName?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  function commit() {
    setEditing(false);
    const next = draft.trim();
    if (next !== value.trim()) void onSave(next);
  }

  function cancel() {
    setDraft(value);
    setEditing(false);
  }

  if (editing) {
    const shared = {
      ref: inputRef,
      value: draft,
      maxLength,
      "aria-label": ariaLabel,
      onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
      onBlur: commit,
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation(); // keep the dialog open
          cancel();
        } else if (e.key === "Enter" && (!multiline || e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          commit();
        }
      },
      className: cn(
        "w-full px-3 py-2 rounded-lg bg-surface border border-input text-foreground focus:outline-none focus:ring-2 focus:ring-ring",
        inputClassName
      ),
    };
    return multiline ? (
      <div className="flex flex-col gap-1">
        <textarea rows={6} {...shared} />
        <span className="text-[11px] text-muted-foreground">Ctrl+Enter simpan · Esc batal</span>
      </div>
    ) : (
      <input type="text" {...shared} />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      aria-label={`${ariaLabel}: ${value || "kosong"}. Klik untuk ubah.`}
      className={cn(
        "group w-full min-h-11 md:min-h-0 text-left rounded-lg px-1 -mx-1 py-1.5 md:py-0.5 hover:bg-accent transition-colors cursor-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      <span className={cn(!value && "text-muted-foreground italic", multiline && "whitespace-pre-wrap")}>
        {value || placeholder}
      </span>
      <Pencil
        size={12}
        className="inline ml-1.5 -mt-0.5 text-muted-foreground opacity-60 md:opacity-0 md:group-hover:opacity-100 md:group-focus-visible:opacity-100 transition-opacity"
        aria-hidden="true"
      />
    </button>
  );
}
