import { BundledExampleControl } from "./BundledExampleControl";

interface ExampleLoaderProps {
  exampleEnabled: boolean;
  onLoadExample: (exampleId: string) => void;
}

export function ExampleLoader({
  exampleEnabled,
  onLoadExample,
}: ExampleLoaderProps) {
  return (
    <div className="px-4 pt-4 pb-4 sm:px-8">
      <div className="max-w-md">
        <BundledExampleControl
          disabled={!exampleEnabled}
          onLoad={onLoadExample}
        />
      </div>
    </div>
  );
}
