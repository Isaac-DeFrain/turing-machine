import {
  BACK_INFO,
  PLAY_PAUSE_INFO,
  RESET_INFO,
  REWIND_PLAY_PAUSE_INFO,
  STEP_INFO,
} from "../constants/simulationHelp";

import { HoverInfoButton } from "./HoverInfoButton";
import { HoverInfoOrPauseButton } from "./HoverInfoOrPauseButton";

interface SimulationControlsProps {
  title?: string;
  className?: string;
  canStep: boolean;
  canRewind: boolean;
  playing: boolean;
  unwinding: boolean;
  onStep: () => void;
  onPlayPause: () => void;
  onUnwindPause: () => void;
  onRewind: () => void;
  onReset: () => void;
}

const runGroupClass = "flex min-w-0 flex-1 flex-wrap justify-center gap-1";
const stepGroupClass = "flex shrink-0 flex-wrap justify-center gap-1";
const resetGroupClass = "flex min-w-0 flex-1 justify-center";
const disabledButtonClass = "disabled:opacity-60";

export function SimulationControls({
  title = "Controls",
  className = "",
  canStep,
  canRewind,
  playing,
  unwinding,
  onStep,
  onPlayPause,
  onUnwindPause,
  onRewind,
  onReset,
}: SimulationControlsProps) {
  const runMode = playing ? "play" : unwinding ? "rewind" : null;
  const resetDisabled = runMode !== null;
  const motionLocked = playing || unwinding;

  return (
    <>
      <div
        className={`flex w-full items-center gap-2 ${className}`}
        role="group"
        aria-label="Simulation controls"
      >
        <h3 className="mb-2 text-sm font-medium text-ink">{title}</h3>
        <div className={runGroupClass}>
          <HoverInfoOrPauseButton
            info={PLAY_PAUSE_INFO}
            active={playing}
            disabled={!playing && !canStep}
            runLabel="Play"
            idleVariant="play"
            activeVariant="play"
            className={disabledButtonClass}
            onClick={onPlayPause}
          />
          <HoverInfoOrPauseButton
            info={REWIND_PLAY_PAUSE_INFO}
            active={unwinding}
            disabled={!unwinding && !canRewind}
            runLabel="Rewind"
            idleVariant="rewind"
            activeVariant="rewind"
            className={disabledButtonClass}
            onClick={onUnwindPause}
          />
        </div>
        <div className={stepGroupClass}>
          <HoverInfoButton
            info={STEP_INFO}
            disabled={!canStep || motionLocked}
            variant="step"
            className={disabledButtonClass}
            onClick={onStep}
          >
            Step
          </HoverInfoButton>
          <HoverInfoButton
            info={BACK_INFO}
            disabled={!canRewind || motionLocked}
            variant="back"
            className={disabledButtonClass}
            onClick={onRewind}
          >
            Back
          </HoverInfoButton>
        </div>
        <div className={resetGroupClass}>
          <HoverInfoButton
            info={RESET_INFO}
            variant="reset"
            className={disabledButtonClass}
            disabled={resetDisabled}
            onClick={onReset}
          >
            Reset
          </HoverInfoButton>
        </div>
      </div>
    </>
  );
}
