export type ActivityBannerVariant = "success" | "accent" | "muted" | "halt";

export const ACTIVITY_BANNER_VARIANT_CLASSES: Record<
  ActivityBannerVariant,
  string
> = {
  success: "bg-success/18 text-success",
  accent: "bg-accent/18 text-accent",
  muted: "bg-muted/18 text-muted",
  halt: "bg-halt-alert/18 text-halt-alert",
};

export function activityBannerVariant(label: string): ActivityBannerVariant {
  switch (label) {
    case "Play":
    case "Rewind":
      return "success";
    case "Step":
    case "Back":
      return "accent";
    case "Reset":
      return "muted";
    case "Halt":
      return "halt";
    default:
      return "muted";
  }
}
