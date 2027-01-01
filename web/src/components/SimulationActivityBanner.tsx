import { activityBannerVariant } from "../activityBannerVariant";
import { simulationActivityDisplay } from "../simulationActivityDisplay";

import { ActivityBanner } from "./ActivityBanner";

interface SimulationActivityBannerProps {
  playing: boolean;
  unwinding: boolean;
  halted: boolean;
  flashLabel: string | null;
  flashVisible: boolean;
  flashPulse: number;
  fadeMs: number;
  inline?: boolean;
}

export function SimulationActivityBanner({
  playing,
  unwinding,
  halted,
  flashLabel,
  flashVisible,
  flashPulse,
  fadeMs,
  inline = false,
}: SimulationActivityBannerProps) {
  const { label, visible, persistent, reactKey } = simulationActivityDisplay({
    playing,
    unwinding,
    halted,
    flashLabel,
    flashVisible,
    flashPulse,
  });

  if (label === null) {
    return null;
  }

  return (
    <ActivityBanner
      label={label}
      visible={visible}
      persistent={persistent}
      reactKey={reactKey}
      fadeMs={fadeMs}
      variant={activityBannerVariant(label)}
      inline={inline}
    />
  );
}
