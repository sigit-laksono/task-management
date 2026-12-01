import { AlarmClock, ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui";
import { SNOOZE_WAKE_TIME, getSnoozeTargetIso, wibDateTimeIso } from "@/lib/utils";

export function SnoozeMenu({
  isSnoozed,
  onSnooze,
  buttonSize = "sm",
}: {
  isSnoozed?: boolean;
  onSnooze: (snoozedUntil: string | null) => void;
  buttonSize?: "sm" | "md";
}) {
  const [customMode, setCustomMode] = useState(false);
  const [customDate, setCustomDate] = useState("");
  const customDateId = useId();

  if (customMode) {
    return (
      <div
        className="inline-flex flex-wrap items-center gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        <label htmlFor={customDateId} className="text-[12px] font-semibold text-muted-foreground">
          Bangun
        </label>
        <input
          id={customDateId}
          type="date"
          value={customDate}
          onChange={(e) => setCustomDate(e.target.value)}
          className="min-h-11 md:min-h-0 px-2.5 py-1 rounded-lg bg-surface border border-input text-[12px] font-mono text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={!customDate}
          onClick={() => {
            if (!customDate) return;
            onSnooze(wibDateTimeIso(customDate, SNOOZE_WAKE_TIME));
            setCustomMode(false);
            setCustomDate("");
          }}
        >
          OK
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setCustomMode(false)}
        >
          Batal
        </Button>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className={
            buttonSize === "sm"
              ? "inline-flex items-center gap-1 min-h-11 md:min-h-0 px-3.5 py-2 md:px-3 md:py-1 rounded-full border border-border text-foreground hover:bg-accent active:opacity-80 text-[12px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              : "inline-flex items-center gap-1.5 min-h-11 md:min-h-0 px-3.5 py-2 md:px-3 md:py-1.5 rounded-full bg-secondary text-secondary-foreground hover:bg-accent active:opacity-80 text-[12px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          }
        >
          <AlarmClock size={13} aria-hidden="true" />
          <span>{isSnoozed ? "Snoozed" : "Snooze"}</span>
          <ChevronDown size={12} aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {isSnoozed && (
          <DropdownMenuItem onSelect={() => onSnooze(null)}>
            Aktifkan Kembali Sekarang
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={() => onSnooze(getSnoozeTargetIso("tomorrow_morning"))}
        >
          Besok pagi (08:30)
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => onSnooze(getSnoozeTargetIso("three_days"))}
        >
          3 hari lagi
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => onSnooze(getSnoozeTargetIso("next_monday"))}
        >
          Senin depan
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setCustomMode(true)}>
          Pilih tanggal custom...
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
