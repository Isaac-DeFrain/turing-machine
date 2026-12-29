import { useEffect, useState } from "react";

import init from "../../pkg/tm_wasm.js";

import { formatWasmError } from "../tm/format";

export function useWasmBoot() {
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    init()
      .then(() => {
        if (!cancelled) {
          setReady(true);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setBootError(formatWasmError(err));
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { ready, bootError };
}
