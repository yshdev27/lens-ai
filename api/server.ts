import express from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { connect, type Database } from "./db.ts";
import OpenAI from "openai";
import { intelligence, extract, passages, empty } from "./rag.ts";
const derive = promisify(scrypt);
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export function createApp(
  db: Database,
  ai: ReturnType<typeof intelligence>,
  preview = false,
) {
  async function one(sql: string, ...params: unknown[]) {
    return (await db.query(sql, params)).rows[0];
  }
  async function reserve(passages: number, questions: number) {
    return one(
      `insert into lens.daily_usage as usage(day,passages,questions)
 values((now() at time zone 'UTC')::date,$1,$2)
 on conflict(day) do update set passages=usage.passages+$1, questions=usage.questions+$2
 where usage.passages+$1<=5000 and usage.questions+$2<=300 returning day`,
      passages,
      questions,
    );
  }
  const app = express();
  if (process.env.RAILWAY_ENVIRONMENT_ID) app.set("trust proxy", 1);
  app.get("/health", async (_, res) => {
    await db.query("select 1 from lens.docs limit 0");
    res.json({ ok: true });
  });
  app.disable("x-powered-by");
  app.use(express.static("../web/out"));
  app.use(
    "/api",
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (req.get("X-Lens") !== "1") return res.sendStatus(403);
      next();
    },
    express.json({ limit: "8kb" }),
  );
  app.post(
    ["/api/signup", "/api/login"],
    rateLimit({ windowMs: 60000, limit: 15 }),
    async (req, res) => {
      const { email, password } = req.body ?? {};
      if (
        typeof email !== "string" ||
        !/^\S+@\S+\.\S+$/.test(email) ||
        email.length > 254 ||
        typeof password !== "string" ||
        password.length < 10 ||
        password.length > 256
      )
        return res.status(400).json({
          error: "Enter a valid email and a 10–256 character password.",
        });
      const address = email.toLowerCase();
      let user = await one("SELECT * FROM lens.users WHERE email=$1", address);
      const signup = req.path === "/api/signup";
      const salt =
        !signup && user
          ? String(user.password).split(".")[0]
          : randomBytes(16).toString("hex");
      const hash = (await derive(password, salt, 64)) as Buffer;
      if (signup) {
        user = await one(
          "insert into lens.users(email,password) values($1,$2) on conflict do nothing returning id",
          address,
          salt + "." + hash.toString("hex"),
        );
        if (!user)
          return res
            .status(409)
            .json({ error: "Email already registered. Try signing in." });
      } else if (
        !user ||
        !timingSafeEqual(
          hash,
          Buffer.from(String(user.password).split(".")[1], "hex"),
        )
      )
        return res
          .status(401)
          .json({ error: "Check your email and password." });
      const token = randomBytes(32).toString("hex");
      const ttl = 86400000;
      await db.query("delete from lens.sessions where expires<=now()");
      await db.query(
        "insert into lens.sessions values($1,$2,now()+interval '24 hours')",
        [digest(token), user.id],
      );
      res
        .cookie("sid", token, {
          httpOnly: true,
          sameSite: "strict",
          secure: process.env.NODE_ENV === "production",
          maxAge: ttl,
        })
        .json({ email: address });
    },
  );
  app.use("/api", async (req, res, next) => {
    const key = digest(
      req.headers.cookie?.match(/(?:^|; *)sid=([a-f0-9]{64})/)?.[1] ?? "",
    );
    const session = await one(
      "select owner,email from lens.sessions join lens.users on users.id=owner where token=$1 and expires>now()",
      key,
    );
    if (!session) return res.sendStatus(401);
    res.locals = { ...session, key };
    next();
  });
  app.post("/api/logout", async (_, res) => {
    await db.query("delete from lens.sessions where token=$1", [
      res.locals.key,
    ]);
    res.clearCookie("sid").sendStatus(204);
  });
  app.get("/api/docs", async (_, res) =>
    res.json({
      email: res.locals.email,
      preview,
      docs: (
        await db.query(
          "select id,name from lens.docs where owner=$1 order by created desc",
          [res.locals.owner],
        )
      ).rows,
    }),
  );
  app.delete("/api/docs/:id", async (req, res) => {
    const deleted = await one(
      "delete from lens.docs where owner=$1 and id=$2 returning id",
      res.locals.owner,
      req.params.id,
    );
    res.sendStatus(deleted ? 204 : 404);
  });
  app.post(
    "/api/docs",
    rateLimit({ limit: 20, windowMs: 60000 }),
    multer({
      limits: {
        fileSize: 20 * 1024 * 1024,
        files: 1,
        fields: 1,
        fieldSize: 64,
      },
    }).single("file"),
    async (req, res) => {
      if (!req.file) return res.sendStatus(400);
      const name = Buffer.from(req.file.originalname, "latin1")
        .toString("utf8")
        .normalize();
      const owner = res.locals.owner;
      const version = req.body.version || null;
      const old = await one(
        "select id from lens.docs where owner=$1 and name=$2",
        owner,
        name,
      );
      if ((old?.id ?? null) !== version)
        return res
          .status(409)
          .json({ error: "File changed. Reload before replacing." });
      let pages: string[];
      try {
        pages = await extract(name, req.file.buffer);
      } catch {
        return res.status(422).json({
          error: "Use a readable PDF up to 500 pages or a UTF-8 TXT file.",
        });
      }
      const parts = passages(pages);
      if (!parts.length || parts.length > 1000)
        return res.status(422).json({
          error:
            "No readable text or over 1,000 passages. Try OCR or split this file.",
        });
      if (!(await reserve(parts.length, 0)))
        return res.status(429).json({
          error: "Daily upload limit reached. Try again after midnight UTC.",
        });
      const vectors = await ai
        .embed(parts.map((p) => p.body))
        .catch(() => null);
      if (!vectors)
        return res.status(503).json({
          error:
            "Local embedding failed. Check the MiniLM model download and available memory.",
        });
      const saved = await one(
        "select lens.replace_document($1,$2,$3,$4) as id",
        owner,
        name,
        version,
        JSON.stringify(parts.map((p, i) => ({ ...p, embedding: vectors[i] }))),
      );
      res.json({
        ...saved,
        name,
        blank: pages.filter((p) => !p.trim()).length,
      });
    },
  );
  app.post(
    "/api/chat",
    rateLimit({ limit: 30, windowMs: 60000 }),
    async (req, res) => {
      const q = req.body?.question;
      if (typeof q !== "string" || !q.trim() || q.length > 1000)
        return res.sendStatus(400);
      const owner = res.locals.owner;
      if (!(await one("select 1 from lens.docs where owner=$1 limit 1", owner)))
        return res.json(empty);
      if (!(await reserve(0, 1)))
        return res.status(429).json({
          error: "Daily question limit reached. Try again after midnight UTC.",
        });
      const [vector] = await ai.embed([q]);
      const hits = (
        await db.query("select * from lens.retrieve($1,$2,$3)", [
          owner,
          q,
          JSON.stringify(vector),
        ])
      ).rows;
      const result = await ai.answer(q, hits);
      const ids = [...new Set(hits.map((h) => h.id))];
      if (
        (
          await db.query(
            "select id from lens.docs where owner=$1 and id=any($2::uuid[])",
            [owner, ids],
          )
        ).rows.length !== ids.length
      )
        return res.status(409).json({ error: "Documents changed. Ask again." });
      res.json(result);
    },
  );
  const errors: express.ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof OpenAI.APIError) {
      if (err.status === 429)
        return void res
          .status(429)
          .json({ error: "Groq rate limit reached. Please retry later." });
      if (err.status === 401)
        return void res
          .status(503)
          .json({ error: "Groq rejected the server API key." });
      return void res.status(502).json({
        error:
          "Groq request failed. Check the model and provider availability.",
      });
    }
    if (err.code === "P0002")
      return void res
        .status(409)
        .json({ error: "File changed. Reload and retry." });
    if (err instanceof multer.MulterError)
      return void res
        .status(413)
        .json({ error: "Upload one file up to 20 MB." });
    res
      .status(503)
      .json({ error: "Request failed. Check the service and retry." });
  };
  app.use(errors);
  return app;
}
if (import.meta.main) {
  if (!process.env.GROQ_API_KEY) throw Error("Set GROQ_API_KEY");
  const pool = connect();
  pool.on("error", () => console.error("Database connection failed"));
  const port = Number(process.env.PORT || 3000);
  createApp(
    pool,
    intelligence(
      new OpenAI({
        apiKey: process.env.GROQ_API_KEY,
        baseURL: "https://api.groq.com/openai/v1",
        maxRetries: 1,
        timeout: 45000,
      }),
    ),
  ).listen(port, "0.0.0.0", () => console.log("Listening on port " + port));
}
