import { useEffect, useState } from "react";

import { formatWasmError } from "../tm/format";

type GraphvizInstance = Awaited<
  ReturnType<(typeof import("@hpcc-js/wasm-graphviz"))["Graphviz"]["load"]>
>;

let graphvizLoader: Promise<GraphvizInstance> | null = null;

function loadGraphviz(): Promise<GraphvizInstance> {
  if (!graphvizLoader) {
    graphvizLoader = import("@hpcc-js/wasm-graphviz").then((mod) =>
      mod.Graphviz.load(),
    );
  }
  return graphvizLoader;
}

export function useStateDiagram(dotSource: string | null): {
  svg: string | null;
  error: string | null;
} {
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!dotSource?.trim()) {
      setSvg(null);
      setError(null);
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const graphviz = await loadGraphviz();
        const rendered = graphviz.dot(dotSource, "svg");

        if (!cancelled) {
          setSvg(rendered);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setSvg(null);
          setError(formatWasmError(err));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [dotSource]);

  return { svg, error };
}
