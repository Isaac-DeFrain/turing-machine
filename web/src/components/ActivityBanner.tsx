import {
  ACTIVITY_BANNER_VARIANT_CLASSES,
  type ActivityBannerVariant,
} from "../activityBannerVariant";

interface ActivityBannerProps {
  label: string;
  visible: boolean;
  persistent: boolean;
  reactKey: string | number;
  fadeMs: number;
  variant: ActivityBannerVariant;
  inline?: boolean;
}

export function ActivityBanner({
  label,
  visible,
  persistent,
  reactKey,
  fadeMs,
  variant,
  inline = false,
}: ActivityBannerProps) {
  const layout = inline
    ? "rounded-md px-2.5 py-0.5 text-sm font-medium"
    : "mb-4 rounded-md px-3 py-2 text-center text-sm font-medium";

  return (
    <p
      key={reactKey}
      aria-live="polite"
      className={`transition-opacity ease-out ${layout} ${ACTIVITY_BANNER_VARIANT_CLASSES[variant]}`}
      style={{
        opacity: visible ? 1 : 0,
        transitionDuration: persistent ? "0ms" : `${fadeMs}ms`,
      }}
    >
      {label}
    </p>
  );
}
