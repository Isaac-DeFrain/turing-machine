import { BundledExampleControl } from "./BundledExampleControl";

interface ExampleLoaderProps {
  compact?: boolean;
  showLabel?: boolean;
  exampleEnabled: boolean;
  onLoadExample: (exampleId: string) => void;
}

export function ExampleLoader({
  compact = false,
  showLabel = true,
  exampleEnabled,
  onLoadExample,
}: ExampleLoaderProps) {
  return (
    <div className={compact ? "w-full py-2" : "w-full py-6"}>
      <BundledExampleControl
        disabled={!exampleEnabled}
        showLabel={showLabel}
        onLoad={onLoadExample}
      />
    </div>
  );
}
