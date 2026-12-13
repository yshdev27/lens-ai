import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { readFileSync } from "node:fs";
import OpenAI from "openai";
import { intelligence } from "./rag.ts";
import { createApp } from "./server.ts";
export async function fixture() {
  const db = new PGlite({ extensions: { vector } });
  await db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  await db.exec(
    "create role lens_runtime;" +
      readFileSync(new URL("./grants.sql", import.meta.url), "utf8") +
      ";set role lens_runtime;",
  );
  const state = { fake: false, beforeReply: async () => {}, failEmbed: false };
  const client = new OpenAI({
    apiKey: "fixture",
    maxRetries: 0,
    fetch: async (url, init) => {
      const body = JSON.parse(String(init?.body));
      if (String(url).endsWith("/embeddings")) {
        if (state.failEmbed)
          return Response.json(
            { error: { message: "fixture failure" } },
            { status: 503 },
          );
        return Response.json({
          data: body.input.map((_: string, index: number) => ({
            index,
            embedding: Array(1536).fill(0.01),
          })),
        });
      }
      if (body.store !== false || body.response_format.type !== "json_schema")
        throw Error();
      const { question, passages } = JSON.parse(body.messages[1].content);
      const sentence = passages[0].text;
      const claims =
        /refund/i.test(question) && /refund/i.test(sentence)
          ? [
              {
                statement: sentence,
                source: 0,
                quote: state.fake ? "invented quote" : sentence,
              },
            ]
          : [];
      await state.beforeReply();
      return Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: { role: "assistant", content: JSON.stringify({ claims }) },
          },
        ],
      });
    },
  });
  return { db, state, app: createApp(db, intelligence(client), true) };
}
if (import.meta.main)
  (await fixture()).app.listen(3000, "127.0.0.1", () =>
    console.log("Mock preview at http://127.0.0.1:3000"),
  );
