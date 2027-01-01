import { Button, type ButtonVariant } from "./Button";

interface OrPauseButtonProps {
  active: boolean;
  disabled: boolean;
  runLabel: string;
  onClick: () => void;
  idleVariant?: ButtonVariant;
  activeVariant?: ButtonVariant;
  className?: string;
}

export function OrPauseButton({
  active,
  disabled,
  runLabel,
  onClick,
  idleVariant = "step",
  activeVariant = "step",
  className = "",
}: OrPauseButtonProps) {
  return (
    <Button
      variant={active ? activeVariant : idleVariant}
      disabled={disabled}
      aria-pressed={active}
      className={className}
      onClick={onClick}
    >
      {active ? "Pause" : runLabel}
    </Button>
  );
}
