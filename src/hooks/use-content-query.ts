import { useEffect, useState } from "react";

const PAUSE = 300;
const MIN_TYPED = 3;
const MIN_ENTERED = 2;

export function useContentQuery(search: string) {
  const text = search.trim();
  const [settled, setSettled] = useState("");

  useEffect(() => {
    if (text === settled) return;
    const timer = window.setTimeout(
      () => setSettled(text.length >= MIN_TYPED ? text : ""),
      PAUSE,
    );
    return () => window.clearTimeout(timer);
  }, [text, settled]);

  return {
    contentQuery: text ? settled : "",
    searchNow: () => {
      if (text.length >= MIN_ENTERED) setSettled(text);
    },
  };
}
