import express from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { openStore } from "./store.ts";
import { answer, extract } from "./rag.ts";
const derive = promisify(scrypt);
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export function createApp(path: string) {
  const { db, replace, search } = openStore(path);
  const app = express();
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
        return res
          .status(400)
          .json({
            error: "Enter a valid email and a 10–256 character password.",
          });
      const address = email.toLowerCase();
      let user = db.prepare("SELECT * FROM users WHERE email=?").get(address);
      const signup = req.path === "/api/signup";
      const salt =
        !signup && user
          ? String(user.password).split(".")[0]
          : randomBytes(16).toString("hex");
      const hash = (await derive(password, salt, 64)) as Buffer;
      if (signup) {
        user = db
          .prepare(
            "INSERT OR IGNORE INTO users(email,password) VALUES(?,?) RETURNING id",
          )
          .get(address, salt + "." + hash.toString("hex"));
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
      db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
      db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
        digest(token),
        user.id,
        Date.now() + ttl,
      );
      res
        .cookie("sid", token, {
          httpOnly: true,
          sameSite: "strict",
          secure: process.env.HTTPS === "1",
          maxAge: ttl,
        })
        .json({ email: address });
    },
  );
  app.use("/api", (req, res, next) => {
    const key = digest(
      req.headers.cookie?.match(/(?:^|; *)sid=([a-f0-9]{64})/)?.[1] ?? "",
    );
    const session = db
      .prepare(
        "SELECT owner,email FROM sessions JOIN users ON users.id=owner WHERE token=? AND expires>?",
      )
      .get(key, Date.now());
    if (!session) return res.sendStatus(401);
    res.locals = { ...session, key };
    next();
  });
  app.post("/api/logout", (_, res) => {
    db.prepare("DELETE FROM sessions WHERE token=?").run(res.locals.key);
    res.clearCookie("sid").sendStatus(204);
  });
  app.get("/api/docs", (_, res) =>
    res.json({
      email: res.locals.email,
      ai: !!process.env.OLLAMA_URL,
      docs: db
        .prepare("SELECT id,name FROM docs WHERE owner=? ORDER BY rowid DESC")
        .all(res.locals.owner),
    }),
  );
  app.delete("/api/docs/:id", (req, res) => {
    const result = db
      .prepare("DELETE FROM docs WHERE owner=? AND id=?")
      .run(res.locals.owner, req.params.id);
    res.sendStatus(result.changes ? 204 : 404);
  });
  app.post(
    "/api/docs",
    rateLimit({ limit: 20, windowMs: 60000 }),
    multer({
      limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 0 },
    }).single("file"),
    async (req, res) => {
      try {
        const file = req.file!;
        const name = Buffer.from(file.originalname, "latin1")
          .toString("utf8")
          .normalize();
        const pages = await extract(name, file.buffer);
        if (pages.join("").length > 3000000) throw Error();
        res.json({
          ...replace(res.locals.owner, name, pages),
          blank: pages.filter((p) => !p.trim()).length,
        });
      } catch {
        res
          .status(422)
          .json({
            error:
              "Use a readable text PDF or UTF-8 TXT, up to 500 pages and 3 million characters. Scans require OCR.",
          });
      }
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
      const hits = search(owner, q);
      const result = await answer(q, hits);
      if (
        hits.some(
          (h) =>
            !db
              .prepare("SELECT 1 FROM docs WHERE owner=? AND id=?")
              .get(owner, h.id),
        )
      )
        return res.status(409).json({ error: "Documents changed. Ask again." });
      res.json(result);
    },
  );
  const errors: express.ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof multer.MulterError)
      return void res
        .status(413)
        .json({ error: "Upload one file up to 20 MB." });
    res
      .status(503)
      .json({ error: "Request failed. Check the local service and retry." });
  };
  app.use(errors);
  return app;
}
if (import.meta.main)
  createApp(process.env.DB_PATH || "lens.sqlite").listen(
    3000,
    process.env.HOST || "127.0.0.1",
    () => console.log("http://localhost:3000"),
  );
