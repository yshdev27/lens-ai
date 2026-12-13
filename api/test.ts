import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./server.ts";
import { openStore } from "./store.ts";
import { refusal } from "./rag.ts";
test("failed replacement preserves the working version", () => {
  const { db, search, replace } = openStore(":memory:");
  db.exec("INSERT INTO users VALUES(1,'a','b')");
  const old = replace(1, "a", ["January"]);
  assert.throws(() => replace(1, "a", [""]));
  assert.equal(search(1, "January")[0].id, old.id);
  db.close();
});
test("account isolation, versioning, model evidence checks and deletion", async (t) => {
  delete process.env.OLLAMA_URL;
  const server = createApp(":memory:").listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => {
    server.close();
    delete process.env.OLLAMA_URL;
  });
  const base =
    "http://127.0.0.1:" + (server.address() as { port: number }).port + "/api/";
  function client() {
    let cookie = "";
    return async (
      route: string,
      data?: object,
      method = data ? "POST" : "GET",
    ) => {
      const r = await fetch(base + route, {
        method,
        headers: {
          cookie,
          "X-Lens": "1",
          ...(data instanceof FormData
            ? {}
            : { "Content-Type": "application/json" }),
        },
        body: data instanceof FormData ? data : JSON.stringify(data),
      });
      cookie = r.headers.get("set-cookie")?.split(";")[0] ?? cookie;
      return { status: r.status, data: await r.json().catch(() => null) };
    };
  }
  const a = client(),
    b = client();
  const credentials = { email: "first@example.org", password: "long-password" };
  assert.equal((await a("docs")).status, 401);
  assert.equal((await a("signup", credentials)).status, 200);
  await b("signup", { ...credentials, email: "second@example.org" });
  const upload = async (line: string) => {
    const f = new FormData();
    f.append("file", new Blob([line]), "policy.txt");
    return (await a("docs", f)).data.id;
  };
  const id = await upload("Refund window is thirty days.");
  const q = { question: "What is the refund window?" };
  assert.equal((await b("chat", q)).data.text, refusal);
  assert.equal((await b("docs/" + id, undefined, "DELETE")).status, 404);
  assert.match((await a("chat", q)).data.text, /thirty/);
  const current = await upload("Refund window is forty days.");
  assert.equal((await a("chat", { question: "thirty" })).data.text, refusal);
  assert.match((await a("chat", q)).data.text, /forty/);
  process.env.OLLAMA_URL = "http://mock";
  const original = global.fetch;
  t.after(() => {
    global.fetch = original;
  });
  let quote = "fabricated";
  let beforeReply = async () => {};
  global.fetch = async (url, options) => {
    if (!String(url).startsWith("http://mock/")) return original(url, options);
    await beforeReply();
    return Response.json({
      message: {
        content: JSON.stringify({ answer: "40 days", quotes: [quote] }),
      },
    });
  };
  assert.equal((await a("chat", q)).data.text, refusal);
  quote = "forty days";
  assert.equal((await a("chat", q)).data.sources[0].id, current);
  beforeReply = async () => {
    assert.equal((await a("docs/" + current, undefined, "DELETE")).status, 204);
  };
  assert.equal((await a("chat", q)).status, 409);
  assert.equal((await a("chat", q)).data.text, refusal);
  await a("logout", {});
  assert.equal((await a("docs")).status, 401);
  assert.equal((await a("login", credentials)).status, 200);
});
