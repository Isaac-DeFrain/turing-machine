import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "play" | "rewind" | "step" | "back" | "reset";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

const OUTLINE_ACCENT = "bg-transparent text-accent enabled:hover:bg-accent/12";
const OUTLINE_SUCCESS =
  "bg-transparent text-success enabled:hover:bg-success/12";
const OUTLINE_MUTED = "bg-transparent text-muted enabled:hover:bg-muted/12";

const BORDER_BY_VARIANT: Record<ButtonVariant, string> = {
  play: "border-success",
  rewind: "border-success",
  step: "border-accent",
  back: "border-accent",
  reset: "border-muted",
};
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  play: OUTLINE_SUCCESS,
  rewind: OUTLINE_SUCCESS,
  step: OUTLINE_ACCENT,
  back: OUTLINE_ACCENT,
  reset: OUTLINE_MUTED,
};
const BASE_CLASSES =
  "cursor-pointer rounded-md border px-3.5 py-1.5 disabled:cursor-not-allowed disabled:opacity-60";

export function Button({
  variant = "step",
  type = "button",
  className = "",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${BASE_CLASSES} ${BORDER_BY_VARIANT[variant]} ${VARIANT_CLASSES[variant]} ${className}`}
      {...rest}
    />
  );
}
