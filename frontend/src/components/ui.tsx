import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import * as SelectPrimitive from "@radix-ui/react-select";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { Check, ChevronDown, X } from "lucide-react";
import { useId, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function BrandMark({
  size = "md",
}: {
  size?: "sm" | "md" | "lg";
  ringColor?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const gradId = `logo-grad-${uid}`;
  const glowId = `logo-glow-${uid}`;

  const px = {
    sm: 34,
    md: 38,
    lg: 52,
  }[size];

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id={gradId} x1="60" y1="12" x2="60" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#318FFF" />
          <stop offset="65%" stopColor="#2779FF" />
          <stop offset="100%" stopColor="#4C86FF" />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="86%" r="54%">
          <stop offset="0%" stopColor="#9AC9FF" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#9AC9FF" stopOpacity="0" />
        </radialGradient>
      </defs>

      <path
        d="M 60 22 C 93 22 104 34 104 66 C 104 98 93 110 60 110 C 27 110 16 98 16 66 C 16 34 27 22 60 22 Z"
        fill="#BCE4FF"
      />
      <path
        d="M 60 12 C 94 12 106 24 106 56 C 106 88 94 100 60 100 C 26 100 14 88 14 56 C 14 24 26 12 60 12 Z"
        fill={`url(#${gradId})`}
      />
      <path
        d="M 60 12 C 94 12 106 24 106 56 C 106 88 94 100 60 100 C 26 100 14 88 14 56 C 14 24 26 12 60 12 Z"
        fill={`url(#${glowId})`}
      />
      <path
        d="M 37 57 L 52 71 L 83 41"
        stroke="#FFFFFF"
        strokeWidth="10.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type ButtonVariant =
  | "ink"
  | "primary"
  | "secondary"
  | "soft"
  | "highlight"
  | "outline"
  | "ghost"
  | "destructive";

type ButtonSize = "sm" | "md" | "lg" | "icon";

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  const variants: Record<ButtonVariant, string> = {
    ink: "bg-foreground text-card hover:opacity-90",
    primary: "bg-primary text-primary-foreground hover:opacity-90",
    secondary: "bg-secondary text-secondary-foreground hover:bg-accent",
    soft: "bg-soft text-soft-foreground hover:opacity-90",
    highlight: "bg-highlight text-highlight-foreground hover:opacity-90",
    outline: "border border-border bg-transparent text-foreground hover:bg-accent",
    ghost: "bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
    destructive: "bg-destructive text-destructive-foreground hover:opacity-90",
  };

  const sizes: Record<ButtonSize, string> = {
    sm: "min-h-11 md:min-h-0 px-3.5 py-2 md:px-3 md:py-1 text-[12px] font-semibold",
    md: "min-h-11 md:min-h-0 px-4 py-2 text-[13px] font-semibold",
    lg: "min-h-11 px-6 py-2.5 text-[13px] font-semibold",
    icon: "w-11 h-11 md:w-9 md:h-9 p-0",
  };

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-full transition-colors duration-150 cursor-pointer active:opacity-80 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

type BadgeVariant =
  | "secondary"
  | "outline"
  | "primary"
  | "soft"
  | "highlight"
  | "highlight-soft"
  | "warning"
  | "info"
  | "destructive";

export function Badge({
  variant = "secondary",
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  const variants: Record<BadgeVariant, string> = {
    secondary: "bg-secondary text-secondary-foreground",
    outline: "border border-border text-muted-foreground bg-transparent",
    primary: "bg-primary text-primary-foreground",
    soft: "bg-soft text-soft-foreground",
    highlight: "bg-highlight text-highlight-foreground",
    "highlight-soft": "bg-highlight-soft text-highlight-soft-foreground",
    warning: "bg-warning text-warning-foreground",
    info: "bg-info text-info-foreground",
    destructive: "bg-destructive text-destructive-foreground",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-semibold leading-5 tabular-nums",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}

export function Alert({
  variant = "soft",
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  variant?: "soft" | "highlight" | "destructive" | "warning";
}) {
  const variants = {
    soft: "bg-soft text-soft-foreground",
    highlight: "bg-highlight-soft text-highlight-soft-foreground border border-border",
    destructive: "bg-destructive-soft text-destructive-soft-foreground",
    warning: "bg-warning text-warning-foreground",
  };

  return (
    <div
      role="alert"
      className={cn("rounded-xl px-4 py-3 flex items-center gap-3", variants[variant], className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function Modal({
  open,
  onOpenChange,
  title,
  headerLeft,
  maxWidthClass = "max-w-lg",
  mobileBottomSheet = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  headerLeft?: ReactNode;
  maxWidthClass?: string;
  mobileBottomSheet?: boolean;
  children: ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-foreground/40 dark:bg-background/70 backdrop-blur-[1px]" />
        <DialogPrimitive.Content
          className={cn(
            "dens-pop-in fixed z-50 w-full bg-card text-card-foreground border border-border shadow-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-ring overflow-y-auto",
            mobileBottomSheet
              ? "bottom-0 left-0 right-0 rounded-t-3xl max-h-[90vh] p-6 sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl"
              : "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-3xl max-h-[90vh] p-6 max-w-[calc(100vw-2rem)]",
            maxWidthClass
          )}
        >
          <div className="flex items-start justify-between gap-4 mb-4">
            <div className="min-w-0 flex-1">
              {headerLeft ?? (
                <DialogPrimitive.Title className="text-[16px] font-semibold tracking-[-0.01em] text-foreground">
                  {title}
                </DialogPrimitive.Title>
              )}
              {headerLeft && (
                <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
              )}
            </div>
            <DialogPrimitive.Close
              aria-label="Tutup"
              className="w-11 h-11 md:w-8 md:h-8 rounded-full bg-secondary text-secondary-foreground hover:bg-accent active:opacity-80 flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X size={16} aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function PillSelect<T extends string>({
  value,
  onValueChange,
  options,
  ariaLabel,
}: {
  value: T;
  onValueChange: (val: T) => void;
  options: Array<{ value: T; label: string }>;
  ariaLabel: string;
}) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={(v) => onValueChange(v as T)}>
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className="inline-flex items-center gap-1.5 min-h-11 md:min-h-0 px-3.5 py-2 md:px-3 md:py-1 rounded-full bg-secondary text-secondary-foreground hover:bg-accent active:opacity-80 text-[12px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <SelectPrimitive.Value />
        <SelectPrimitive.Icon>
          <ChevronDown size={13} aria-hidden="true" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="z-[70] min-w-[140px] rounded-2xl bg-popover text-foreground border border-border shadow-raised p-1"
        >
          <SelectPrimitive.Viewport>
            {options.map((opt) => (
              <SelectPrimitive.Item
                key={opt.value}
                value={opt.value}
                className="flex items-center justify-between gap-2 min-h-11 md:min-h-0 px-3 py-2.5 md:py-1.5 rounded-xl text-[13px] font-medium cursor-pointer select-none outline-none data-[highlighted]:bg-accent"
              >
                <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator>
                  <Check size={14} className="text-primary" aria-hidden="true" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

export function PillSwitch({
  checked,
  onCheckedChange,
  id,
  label,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  id?: string;
  label: string;
}) {
  return (
    <label htmlFor={id} className="inline-flex items-center gap-2 min-h-11 md:min-h-0 cursor-pointer select-none">
      <SwitchPrimitive.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="w-10 h-6 rounded-full bg-secondary data-[state=checked]:bg-brand transition-colors p-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <SwitchPrimitive.Thumb className="block w-5 h-5 rounded-full bg-card shadow-sm transition-transform duration-150 translate-x-0 data-[state=checked]:translate-x-4" />
      </SwitchPrimitive.Root>
      <span className="text-[13px] font-medium text-foreground">{label}</span>
    </label>
  );
}

export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

export function DropdownMenuContent({
  children,
  align = "end",
}: {
  children: ReactNode;
  align?: "start" | "center" | "end";
}) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        align={align}
        sideOffset={6}
        className="z-[70] min-w-[180px] rounded-2xl bg-popover text-foreground border border-border shadow-raised p-1.5"
      >
        {children}
      </DropdownMenuPrimitive.Content>
    </DropdownMenuPrimitive.Portal>
  );
}

export function DropdownMenuItem({
  children,
  onSelect,
  destructive = false,
}: {
  children: ReactNode;
  onSelect: () => void;
  destructive?: boolean;
}) {
  return (
    <DropdownMenuPrimitive.Item
      onSelect={onSelect}
      className={cn(
        "flex items-center gap-2 min-h-11 md:min-h-0 px-3 py-2.5 md:py-1.5 rounded-xl text-[13px] font-medium cursor-pointer outline-none data-[highlighted]:bg-accent",
        destructive && "text-destructive"
      )}
    >
      {children}
    </DropdownMenuPrimitive.Item>
  );
}
