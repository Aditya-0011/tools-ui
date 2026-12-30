import { compareTexts, type Comparison } from "@/lib/diff/compare";
import { loadEngine } from "@/lib/diff/engine";
import xdiffUrl from "@/lib/diff/xdiff.wasm?url&no-inline";

export type EngineName = "js" | "wasm";

export type DiffRequest = {
  before: string;
  after: string;
  engine: EngineName;
};

export type DiffResponse =
  { result: Comparison; elapsed: number } | { failure: string };

async function fetchEngine(name: EngineName) {
  if (name === "js") {
    const { createJsEngine } = await import("@/lib/diff/js-engine");
    return createJsEngine();
  }
  const response = await fetch(xdiffUrl);
  if (!response.ok) throw new Error("The comparison engine didn’t load.");
  return loadEngine(await response.arrayBuffer());
}

self.onmessage = async (event: MessageEvent<DiffRequest>) => {
  const { before, after, engine } = event.data;
  let response: DiffResponse;
  try {
    const compare = await fetchEngine(engine);
    const started = performance.now();
    const result = compareTexts(compare, before, after);
    response = { result, elapsed: performance.now() - started };
  } catch (error) {
    response = {
      failure: error instanceof Error ? error.message : "Comparing failed.",
    };
  }
  self.postMessage(response);
};
