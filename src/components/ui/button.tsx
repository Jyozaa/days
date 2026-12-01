import * as React from "react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

export function Button({
  className,
  variant = "default",
  size = "md",
  disabled,
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center rounded-md border font-sans text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none";
  const variants: Record<string, string> = {
    default: "bg-[#252623] text-[#FAF9F6] border-[#252623] hover:bg-[#3a3b36]",
    outline: "bg-transparent text-[#252623] border-[#252623] hover:bg-[#F3F2EA]",
    ghost: "bg-transparent text-[#252623] hover:bg-[#F3F2EA]",
    danger: "bg-[#AF674B] text-[#FAF9F6] border-[#AF674B] hover:bg-[#9a523c]",
  };
  const sizes: Record<string, string> = {
    sm: "h-8 px-2 text-xs",
    md: "h-9 px-3 py-1",
    lg: "h-10 px-4",
  };
  return (
    <button
      className={[base, variants[variant], sizes[size], className].filter(Boolean).join(" ")}
      disabled={disabled}
      {...props}
    />
  );
}
