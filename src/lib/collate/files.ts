import { formatBytes, formatCount } from "@/lib/folio/paths";

const CHUNK = 4 * 1024 * 1024;
export const MAX_TEXT_BYTES = 32 * 1024 * 1024;

export type FileCheck = { identical: boolean; detail: string };

export type FileText = { text: string } | { problem: string };

const bytesAt = async (file: File, start: number) =>
  new Uint8Array(await file.slice(start, start + CHUNK).arrayBuffer());

export async function compareFiles(
  before: File,
  after: File,
  signal: AbortSignal,
  onProgress: (percent: number) => void,
): Promise<FileCheck> {
  if (before.size !== after.size) {
    return {
      identical: false,
      detail: `${formatBytes(before.size)} and ${formatBytes(after.size)}`,
    };
  }
  for (let start = 0; start < before.size; start += CHUNK) {
    const [left, right] = await Promise.all([
      bytesAt(before, start),
      bytesAt(after, start),
    ]);
    signal.throwIfAborted();
    for (let index = 0; index < left.length; index += 1) {
      if (left[index] !== right[index]) {
        return {
          identical: false,
          detail: `first difference at byte ${formatCount(start + index + 1)}`,
        };
      }
    }
    onProgress(
      Math.floor((Math.min(start + CHUNK, before.size) / before.size) * 100),
    );
  }
  return { identical: true, detail: "every byte matches" };
}

export async function readText(file: File): Promise<FileText> {
  if (file.size > MAX_TEXT_BYTES) {
    return {
      problem: `${file.name} is too big to look inside. The limit is ${formatBytes(MAX_TEXT_BYTES)}.`,
    };
  }
  let bytes: ArrayBuffer;
  try {
    bytes = await file.arrayBuffer();
  } catch {
    return {
      problem: `Couldn’t read ${file.name}. If it changed, open it again.`,
    };
  }
  try {
    const text = new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: true,
    }).decode(bytes);
    if (!text.includes("\0")) return { text };
  } catch {
    return { problem: `${file.name} isn’t a UTF-8 text file.` };
  }
  return { problem: `${file.name} isn’t a text file.` };
}

export const plainLines = (text: string) => text.replace(/\r\n?/g, "\n");
