import { localSearch } from "./preview.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { fixture, temporaryDatabase } from "./fixtures.ts";
import { refusal, padVector } from "./rag.ts";
test("Postgres and Groq chat contract", async (t) => {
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

test("vector ranking and transaction rollback", async (t) => {
  const { db } = await fixture();
  t.after(async () => {
    await db.close();
  });
  const id = (
    await db.query<{ id: string }>(
      "insert into lens.users(email,password) values('one','hash') returning id",
    )
  ).rows[0].id;
  const vector = [1, ...Array(1535).fill(0)];
  const parts = JSON.stringify([
    { body: "Unrelated", page: 1, embedding: [0, 1, ...Array(1534).fill(0)] },
    { body: "Relevant", page: 2, embedding: vector },
  ]);
  const statement = "select lens.replace_document($1,$2,$3,$4) as id";
  const doc = (
    await db.query<{ id: string }>(statement, [id, "doc", null, parts])
  ).rows[0].id;
  await assert.rejects(
    db.query(statement, [
      id,
      "doc",
      doc,
      JSON.stringify([{ body: "bad", page: 1, embedding: [1] }]),
    ]),
  );
  const hits = await db.query<{ body: string }>(
    "select * from lens.retrieve($1,$2,$3)",
    [id, "synonym", JSON.stringify(vector)],
  );
  assert.equal(hits.rows[0].body, "Relevant");
  assert.equal(hits.rows.length, 2);
});
test("local preview finds unfamiliar wording and declines irrelevant questions", async () => {
  const docs = [
    {
      id: "1",
      name: "manual.txt",
      page: 1,
      body: "Press reset. The battery capacity is 80 Wh.",
    },
  ];
  assert.equal(
    (await localSearch.answer("What is the battery capacity?", docs)).text,
    "The battery capacity is 80 Wh. [1]",
  );
  assert.equal(
    (await localSearch.answer("What is the warranty period?", docs)).text,
    refusal,
  );
});

test("a late upload cannot overwrite a newer revision or restore a deleted file", async (t) => {
  const db = await temporaryDatabase();
  t.after(async () => {
    await db.close();
  });
  const {
    rows: [user],
  } = await db.query<{ id: string }>(
    "insert into lens.users(email,password) values('revision@example.org','hash') returning id",
  );
  async function publish(expected: string | null, body: string) {
    const parts = [{ page: 1, body, embedding: Array(1536).fill(0.01) }];
    const result = await db.query<{ id: string }>(
      "select lens.replace_document($1,$2,$3,$4) as id",
      [user.id, "terms.pdf", expected, JSON.stringify(parts)],
    );
    return result.rows[0].id;
  }
  const original = await publish(null, "30 days");
  const current = await publish(original, "45 days");
  await assert.rejects(publish(original, "late revision"), { code: "P0002" });
  assert.deepEqual((await db.query("select body from lens.chunks")).rows, [
    { body: "45 days" },
  ]);
  await db.query("delete from lens.docs where id=$1", [current]);
  await assert.rejects(publish(current, "late revision"), { code: "P0002" });
  assert.equal((await db.query("select id from lens.docs")).rows.length, 0);
  assert.equal((await db.query("select id from lens.chunks")).rows.length, 0);
});

test("MiniLM embeddings fit the deployed column without changing coordinates", () => {
  const input = Array.from({ length: 384 }, (_, i) => i / 384);
  const row = padVector(input);
  assert.equal(row.length, 1536);
  assert.deepEqual(row.slice(0, 384), input);
  assert.ok(row.slice(384).every((x) => x === 0));
  assert.throws(() => padVector([1]));
});
