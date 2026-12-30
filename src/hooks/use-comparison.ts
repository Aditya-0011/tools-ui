import { useEffect, useState } from "react";

import type { Comparison } from "@/lib/diff/compare";
import type { DiffRequest, DiffResponse, EngineName } from "@/lib/diff/worker";

type Settled = {
  request: DiffRequest;
  result: Comparison | null;
  elapsed: number;
  failure: string | null;
};

const BROKEN: DiffResponse = {
  failure: "Comparing doesn’t work in this browser.",
};

function compareInWorker(
  request: DiffRequest,
  onDone: (response: DiffResponse) => void,
): () => void {
  let worker: Worker;
  try {
    worker = new Worker(new URL("../lib/diff/worker.ts", import.meta.url), {
      type: "module",
      name: "diff",
    });
  } catch {
    onDone(BROKEN);
    return () => undefined;
  }
  const finish = (response: DiffResponse) => {
    worker.terminate();
    onDone(response);
  };
  worker.onmessage = (event: MessageEvent<DiffResponse>) => finish(event.data);
  worker.onerror = () => finish(BROKEN);
  worker.postMessage(request);
  return () => worker.terminate();
}

export function useComparison(
  before: string | undefined,
  after: string | undefined,
  { engine = "wasm", delay = 0 }: { engine?: EngineName; delay?: number } = {},
) {
  const [settled, setSettled] = useState<Settled | null>(null);

  useEffect(() => {
    if (before === undefined || after === undefined) return;
    const request: DiffRequest = { before, after, engine };
    let stop = () => {};
    const timer = window.setTimeout(() => {
      stop = compareInWorker(request, (response) =>
        setSettled({
          request,
          result: "result" in response ? response.result : null,
          elapsed: "result" in response ? response.elapsed : 0,
          failure: "failure" in response ? response.failure : null,
        }),
      );
    }, delay);
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [before, after, engine, delay]);

  const wanted = before !== undefined && after !== undefined;
  const fresh =
    wanted &&
    settled !== null &&
    settled.request.before === before &&
    settled.request.after === after &&
    settled.request.engine === engine;
  return {
    result: fresh ? settled.result : null,
    elapsed: fresh ? settled.elapsed : 0,
    failure: fresh ? settled.failure : null,
    failed: fresh && settled.result === null,
    stale: wanted && !fresh ? (settled?.result ?? null) : null,
    pending: wanted && !fresh,
  };
}
