import { empty, type Source } from "./rag.ts";
import { createApp } from "./server.ts";
import { temporaryDatabase } from "./fixtures.ts";

const skip = new Set(
  "the are i my what where when how much many a will an is does do this which and for at in of to by on about can who it did from please".split(
    " ",
  ),
);
function words(text: string) {
  return [
    ...new Set(
      (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
        (w) => !skip.has(w),
      ),
    ),
  ];
}

// Signed feature hashing for a local lexical preview without a hosted embedding model.
export const localSearch = {
  async embed(input: string[]) {
    return input.map((text) => {
      const vector = Array(1536).fill(0);
      for (const word of words(text)) {
        let hash = 0;
        for (const c of word)
          hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
        vector[hash % 1536] += hash & 1024 ? 1 : -1;
      }
      vector[0] += 0.001;
      return vector;
    });
  },
  async answer(question: string, hits: Source[]) {
    const terms = words(question);
    if (!terms.length) return empty;
    const ranked = hits
      .flatMap((h) =>
        h.body.split(/\n|(?<=[.!?])\s+/).map((line) => {
          const tokens = new Set(words(line));
          return { h, line, score: terms.filter((t) => tokens.has(t)).length };
        }),
      )
      .sort((a, b) => b.score - a.score);
    const top = ranked[0];
    if (!top || top.score / terms.length < 0.6) return empty;
    return {
      text: top.line + " [1]",
      mode: "Matching excerpt",
      sources: [top.h],
    };
  },
};
if (import.meta.main)
  createApp(await temporaryDatabase(), localSearch, true).listen(
    3000,
    "127.0.0.1",
    () => console.log("Local preview at http://127.0.0.1:3000"),
  );
