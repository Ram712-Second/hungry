import { forwardRef } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface PhoneInputProps {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  id?: string;
  name?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  error?: boolean;
  className?: string;
  placeholder?: string;
}

/** 10 digit Indian mobile number with a fixed +91 prefix. */
export const PhoneInput = forwardRef<HTMLInputElement, PhoneInputProps>(
  ({ value, onChange, onBlur, id, name, disabled, autoFocus, error, className, placeholder }, ref) => {
    return (
      <div
        className={cn(
          "flex h-11 items-center rounded-md border border-input bg-background pl-3 text-base ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
          error && "border-destructive focus-within:ring-destructive",
          disabled && "opacity-60",
          className,
        )}
      >
        <span className="select-none pr-2 text-sm font-medium text-muted-foreground">+91</span>
        <Input
          ref={ref}
          id={id}
          name={name}
          inputMode="numeric"
          autoComplete="tel-national"
          autoFocus={autoFocus}
          disabled={disabled}
          placeholder={placeholder ?? "98765 43210"}
          value={value}
          onBlur={onBlur}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 10))}
          className="h-full border-0 px-0 text-base shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
          aria-invalid={error || undefined}
        />
      </div>
    );
  },
);
PhoneInput.displayName = "PhoneInput";

/** Shared validation for Indian mobile numbers. */
export function isValidIndianPhone(phone: string): boolean {
  return /^[6-9]\d{9}$/.test(phone);
}

export function formatPhone(phone: string): string {
  if (phone.length !== 10) return phone;
  return `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;
}
