export interface SimulationActivityInput {
  playing: boolean;
  unwinding: boolean;
  halted: boolean;
  flashLabel: string | null;
  flashVisible: boolean;
  flashPulse: number;
}

export interface SimulationActivityDisplay {
  label: string | null;
  visible: boolean;
  persistent: boolean;
  reactKey: string | number;
}

export function simulationActivityDisplay(
  input: SimulationActivityInput,
): SimulationActivityDisplay {
  const { playing, unwinding, halted, flashLabel, flashVisible, flashPulse } =
    input;
  const persistent = playing || unwinding || halted;
  const label = playing
    ? "Play"
    : unwinding
      ? "Rewind"
      : halted
        ? "Halt"
        : flashLabel;
  const visible = persistent || flashVisible;
  const reactKey = persistent
    ? playing
      ? "play"
      : unwinding
        ? "rewind"
        : "halt"
    : flashPulse;

  return { label, visible, persistent, reactKey };
}
