import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixtures.ts";
import { refusal } from "./rag.ts";
test("Postgres and OpenAI API contract", async (t) => {
  const { db, state, app } = await fixture();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    server.close();
    await db.close();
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
  const upload = async (line: string, version?: string) => {
    const f = new FormData();
    if (version) f.append("version", version);
    f.append("file", new Blob([line]), "policy.txt");
    return (await a("docs", f)).data.id;
  };
  const id = await upload("Refund window is thirty days.");
  const q = { question: "What is the refund window?" };
  assert.equal((await b("chat", q)).data.text, refusal);
  assert.equal((await b("docs/" + id, undefined, "DELETE")).status, 404);
  assert.match((await a("chat", q)).data.text, /thirty/);
  assert.ok(id);
  state.failEmbed = true;
  assert.equal(await upload("failed", id), undefined);
  state.failEmbed = false;
  assert.match((await a("chat", q)).data.text, /thirty/);
  const current = await upload("Refund window is forty days.", id);
  assert.ok(current);
  assert.equal(await upload("stale", id), undefined);
  assert.equal(
    (await db.query("select * from lens.chunks where doc=$1", [id])).rows
      .length,
    0,
  );
  assert.equal((await a("chat", { question: "thirty" })).data.text, refusal);
  assert.match((await a("chat", q)).data.text, /forty/);
  state.fake = true;
  assert.equal((await a("chat", q)).data.text, refusal);
  state.fake = false;
  assert.equal((await a("chat", q)).data.sources[0].id, current);
  state.beforeReply = async () => {
    assert.equal((await a("docs/" + current, undefined, "DELETE")).status, 204);
  };
  assert.equal((await a("chat", q)).status, 409);
  assert.equal((await a("chat", q)).data.text, refusal);
  assert.equal((await db.query("select * from lens.chunks")).rows.length, 0);
  await a("logout", {});
  assert.equal((await a("docs")).status, 401);
  assert.equal((await a("login", credentials)).status, 200);
});
