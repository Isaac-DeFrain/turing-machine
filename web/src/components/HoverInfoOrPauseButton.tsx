import type { ButtonVariant } from "./Button";
import { HoverInfo } from "./HoverInfo";
import { OrPauseButton } from "./OrPauseButton";

interface HoverInfoOrPauseButtonProps {
  info: string;
  active: boolean;
  disabled: boolean;
  runLabel: string;
  onClick: () => void;
  idleVariant?: ButtonVariant;
  activeVariant?: ButtonVariant;
  className?: string;
}

export function HoverInfoOrPauseButton({
  info,
  ...pauseProps
}: HoverInfoOrPauseButtonProps) {
  return (
    <HoverInfo info={info}>
      <OrPauseButton {...pauseProps} />
    </HoverInfo>
  );
}
