import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import * as SelectPrimitive from "@radix-ui/react-select";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { Check, ChevronDown, Radar, X } from "lucide-react";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function BrandMark({
  size = "md",
  ringColor = "border-card",
}: {
  size?: "sm" | "md" | "lg";
  ringColor?: string;
}) {
  const sizes = {
    sm: { wrap: "w-8 h-8", icon: 17, dot: "w-2 h-2" },
    md: { wrap: "w-9 h-9", icon: 18, dot: "w-2.5 h-2.5" },
    lg: { wrap: "w-12 h-12", icon: 24, dot: "w-3 h-3" },
  }[size];

  return (
    <div
      className={cn(
        "rounded-full bg-brand flex items-center justify-center relative shrink-0",
        sizes.wrap
      )}
    >
      <Radar size={sizes.icon} className="text-brand-foreground" aria-hidden="true" />
      <span
        className={cn(
          "rounded-full bg-highlight absolute -top-0.5 -right-0.5 border-2",
          sizes.dot,
          ringColor
        )}
        aria-hidden="true"
      />
    </div>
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
    sm: "px-3 py-1 text-[12px] font-semibold",
    md: "px-4 py-2 text-[13px] font-semibold",
    lg: "px-6 py-2.5 text-[13px] font-semibold",
    icon: "w-9 h-9 p-0",
  };

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-full transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
            "dens-pop-in fixed z-50 w-full bg-card text-card-foreground border border-border shadow-raised focus:outline-none overflow-y-auto",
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
              className="w-8 h-8 rounded-full bg-secondary text-secondary-foreground hover:bg-accent flex items-center justify-center shrink-0 cursor-pointer"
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
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-secondary-foreground hover:bg-accent text-[12px] font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-ring"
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
                className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl text-[13px] font-medium cursor-pointer select-none outline-none data-[highlighted]:bg-accent"
              >
                <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator>
                  <Check size={14} className="text-primary" />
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
    <label htmlFor={id} className="inline-flex items-center gap-2 cursor-pointer select-none">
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
        "flex items-center gap-2 px-3 py-1.5 rounded-xl text-[13px] font-medium cursor-pointer outline-none data-[highlighted]:bg-accent",
        destructive && "text-destructive"
      )}
    >
      {children}
    </DropdownMenuPrimitive.Item>
  );
}
