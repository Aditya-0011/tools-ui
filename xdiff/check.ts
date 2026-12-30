import { $ } from "bun";

import { compareTexts } from "../src/lib/diff/compare";
import { loadEngine } from "../src/lib/diff/engine";

const PAIRS = 4000;
const WORDS = [
  "a",
  "b",
  "the",
  "日本",
  "😀",
  "x-y",
  "",
  "  ",
  "née",
  "}",
  "\t{",
];

const wasm = Bun.file(`${import.meta.dir}/../src/lib/diff/xdiff.wasm`);
const engine = await loadEngine(await wasm.arrayBuffer());

let seed = Number(Bun.argv[2] ?? 7);
console.log(`seed ${seed}`);
const random = (limit: number) => {
  seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
  return (seed >>> 8) % limit;
};
const line = () =>
  Array.from({ length: random(5) }, () => WORDS[random(WORDS.length)]).join(
    " ",
  );

function edit(source: string[]) {
  const lines = [...source];
  for (let left = random(8); left > 0; left -= 1) {
    const at = random(lines.length + 1);
    const kind = random(4);
    if (kind === 0) lines.splice(at, 0, line());
    else if (kind === 1) lines.splice(at, 1 + random(3));
    else if (kind === 2) lines.splice(at, 0, ...lines.slice(0, random(6)));
    else if (at < lines.length) lines[at] += ` ${WORDS[random(WORDS.length)]}`;
  }
  return lines;
}

const pairs = Array.from({ length: PAIRS }, () => {
  const before = Array.from({ length: 1 + random(40) }, line);
  const after = edit(before);
  return { before: before.join("\n"), after: after.join("\n") };
});

const root = `${Bun.env.TMPDIR ?? "/tmp"}/xdiff-check-${Bun.randomUUIDv7()}`;
let output: string;
try {
  await Promise.all(
    pairs.flatMap(({ before, after }, index) => [
      Bun.write(`${root}/a/${index}`, `${before}\n`),
      Bun.write(`${root}/b/${index}`, `${after}\n`),
    ]),
  );
  const git = Bun.spawn(
    [
      "git",
      "diff",
      "--no-index",
      "--no-ext-diff",
      "--no-color",
      "--no-renames",
      "--text",
      "--diff-algorithm=myers",
      "--indent-heuristic",
      "-U1000",
      "a",
      "b",
    ],
    { cwd: root, env: { ...Bun.env, GIT_CONFIG_GLOBAL: "/dev/null" } },
  );
  output = await git.stdout.text();
} finally {
  await $`rm -rf ${root}`;
}

const expected = new Map<number, string>();
for (const file of output.split(/^diff --git /m).slice(1)) {
  const index = Number(/^a\/a\/(\d+) /.exec(file)?.[1]);
  const body = file.slice(file.indexOf("\n", file.indexOf("\n@@ ") + 1) + 1);
  expected.set(index, body.replace(/\n$/, ""));
}

const signs = { same: " ", added: "+", removed: "-" };
let different = 0;
let broken = 0;
for (const [index, { before, after }] of pairs.entries()) {
  const { rows } = compareTexts(engine, before, after);
  const side = (skip: string) => rows.filter((row) => row.kind !== skip);
  const text = (skip: string) =>
    side(skip)
      .map((row) => row.parts?.map((part) => part.text).join("") ?? row.text)
      .join("\n");
  if (text("added") !== before || text("removed") !== after) broken += 1;
  const mine = rows.map((row) => signs[row.kind] + row.text).join("\n");
  if (before !== after && mine !== expected.get(index)) {
    different += 1;
    if (different === 1) {
      console.log(`first difference\n${mine}\n--- git\n${expected.get(index)}`);
    }
  }
}
console.log(`${PAIRS} pairs, ${expected.size} changed`);
console.log(`${different} differ from git, ${broken} lose text`);
if (different + broken > 0) throw new Error("xdiff check failed");
