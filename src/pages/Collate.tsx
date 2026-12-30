import { useState } from "react";

import { ArrowLeftRight } from "lucide-react";

import { isEmpty, useCollation, type Side } from "@/hooks/use-collation";
import { useMediaQuery } from "@/hooks/use-media-query";
import type { EngineName } from "@/lib/diff/worker";
import { readStorage, writeStorage } from "@/lib/storage";
import { barButtonClass } from "@/lib/stencil/ui";
import { quietActionClass } from "@/lib/styles";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ResultPane } from "@/components/collate/ResultPane";
import { SourcePane } from "@/components/collate/SourcePane";
import { IconTooltip } from "@/components/IconTooltip";

const ENGINE_KEY = "collate-engine";
const EMPTY: Side = { text: "", file: null };

const ENGINES: { value: EngineName; label: string }[] = [
  { value: "js", label: "JavaScript" },
  { value: "wasm", label: "WebAssembly (Experimental)" },
];

const TABS = [
  { value: "before", label: "Original" },
  { value: "after", label: "Changed" },
  { value: "result", label: "Result" },
] as const;

export default function Collate() {
  const [before, setBefore] = useState(EMPTY);
  const [after, setAfter] = useState(EMPTY);
  const [deep, setDeep] = useState(false);
  const [tab, setTab] = useState("before");
  const [engine, setEngine] = useState<EngineName>(() =>
    readStorage("localStorage", ENGINE_KEY) === "wasm" ? "wasm" : "js",
  );
  const wide = useMediaQuery("(min-width: 768px)");
  const collation = useCollation(before, after, deep, engine);

  const chooseEngine = (next: EngineName) => {
    setEngine(next);
    writeStorage("localStorage", ENGINE_KEY, next);
  };

  const swap = () => {
    setBefore(after);
    setAfter(before);
  };

  const panes = {
    before: (className?: string) => (
      <SourcePane
        title="Original"
        side={before}
        className={className}
        onChange={setBefore}
      />
    ),
    after: (className?: string) => (
      <SourcePane
        title="Changed"
        side={after}
        className={className}
        onChange={setAfter}
      />
    ),
    result: (className?: string) => (
      <ResultPane
        className={className}
        collation={collation}
        engine={engine}
        deep={deep}
        onDeep={setDeep}
        onEngine={chooseEngine}
      />
    ),
  };

  return (
    <div className="flex min-w-0 flex-col md:h-[calc(100svh-6rem)] md:min-h-128">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-3">
        <h1 className="text-2xl font-semibold sm:text-3xl">Collate</h1>
        <div className="flex items-center gap-1.5">
          <Select
            items={ENGINES}
            value={engine}
            onValueChange={(value) => {
              if (value) chooseEngine(value);
            }}
          >
            <SelectTrigger
              size="sm"
              aria-label="Engine"
              className={cn(
                barButtonClass,
                "border-0 bg-transparent focus-visible:ring-2 focus-visible:ring-violet-500",
              )}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="border-input w-auto max-w-(--available-width) min-w-(--anchor-width) rounded-md border px-1 py-2">
              <SelectGroup>
                {ENGINES.map((choice) => (
                  <SelectItem
                    key={choice.value}
                    value={choice.value}
                    className="rounded-md"
                  >
                    {choice.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <IconTooltip label="Swap Sides">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Swap sides"
              className={quietActionClass}
              disabled={isEmpty(before) && isEmpty(after)}
              onClick={swap}
            >
              <ArrowLeftRight aria-hidden="true" />
            </Button>
          </IconTooltip>
        </div>
      </div>

      {wide ? (
        <div className="-mx-4 grid min-h-0 flex-1 grid-rows-[minmax(0,45fr)_minmax(0,55fr)] border-t border-white/10">
          <div className="grid min-h-0 grid-cols-2">
            {panes.before()}
            {panes.after("border-l border-white/10")}
          </div>
          {panes.result("border-t border-white/10")}
        </div>
      ) : (
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(String(value))}
          className="-mx-4 min-w-0 gap-0"
        >
          <TabsList
            variant="line"
            className="w-full items-start justify-start gap-4 border-b border-white/10 px-4 group-data-[orientation=horizontal]/tabs:h-10"
          >
            {TABS.map(({ value, label }) => (
              <TabsTrigger
                key={value}
                value={value}
                className="flex-none px-0 after:bg-violet-500 data-active:text-white"
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          {TABS.map(({ value }) => (
            <TabsContent
              key={value}
              value={value}
              className="flex h-[calc(100svh-11rem)] min-h-80 flex-col"
            >
              {panes[value]("flex-1")}
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}
