import { STEPS_PER_SEC } from "../constants";

export const PLAY_PAUSE_INFO = `Step forward (${STEPS_PER_SEC} per second) until halt or pause. Space toggles play and pause.`;
export const REWIND_PLAY_PAUSE_INFO = `Step backward (${STEPS_PER_SEC} per second) until initial state or pause. Shift+Space toggles rewind and pause.`;

export const STEP_INFO =
  "Apply one transition. Click or Enter to step forward once.";
export const BACK_INFO =
  "Undo the last applied step. Click or Shift+Enter to step back once.";

export const RESET_INFO =
  "Restore the initial configuration from the loaded machine.";
