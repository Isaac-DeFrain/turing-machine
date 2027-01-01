import type { ButtonHTMLAttributes, ReactNode } from "react";

import { Button, type ButtonVariant } from "./Button";
import { HoverInfo } from "./HoverInfo";

interface HoverInfoButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  info: string;
  variant?: ButtonVariant;
  children: ReactNode;
}

export function HoverInfoButton({
  info,
  variant,
  className = "",
  children,
  ...rest
}: HoverInfoButtonProps) {
  return (
    <HoverInfo info={info}>
      <Button variant={variant} className={className} {...rest}>
        {children}
      </Button>
    </HoverInfo>
  );
}
