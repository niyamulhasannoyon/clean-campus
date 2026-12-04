"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Field } from "@/components/ui/field";

interface PasswordFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  floatingLabel?: boolean;
  error?: string;
  hint?: string;
  leadingIcon?: ReactNode;
}

export function PasswordField({
  label,
  floatingLabel = false,
  error,
  hint,
  leadingIcon,
  ...props
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <Field
      label={label}
      floatingLabel={floatingLabel}
      error={error}
      hint={hint}
      leadingIcon={leadingIcon}
      type={visible ? "text" : "password"}
      inputClassName="pr-12"
      trailing={
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute right-0 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-xl text-ledger-muted transition hover:text-ledger-ink active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      }
      {...props}
    />
  );
}
