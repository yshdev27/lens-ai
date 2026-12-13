import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";

export function openStore(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`
 PRAGMA foreign_keys=ON;
 PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,password TEXT);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,owner INTEGER REFERENCES users,expires INTEGER);
 CREATE TABLE IF NOT EXISTS docs(id TEXT PRIMARY KEY,owner INTEGER REFERENCES users,name TEXT, UNIQUE(owner,name));
 CREATE VIRTUAL TABLE IF NOT EXISTS passages USING fts5(doc UNINDEXED,page UNINDEXED,body,tokenize='porter unicode61');
 INSERT INTO passages(passages,rank) VALUES('secure-delete',1);
 CREATE TRIGGER IF NOT EXISTS cleanup AFTER DELETE ON docs BEGIN DELETE FROM passages WHERE doc=old.id; END;
 `);
  function replace(owner: number, name: string, pages: string[]) {
    const id = randomUUID();
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("DELETE FROM docs WHERE owner=? AND name=?").run(owner, name);
      db.prepare("INSERT INTO docs VALUES(?,?,?)").run(id, owner, name);
      const insert = db.prepare("INSERT INTO passages VALUES(?,?,?)");
      let count = 0;
      pages.forEach((page, i) => {
        for (let offset = 0; offset < page.length; offset += 1050) {
          const body = page.slice(offset, offset + 1250).trim();
          if (body) {
            insert.run(id, i + 1, body);
            count++;
          }
          if (offset + 1250 >= page.length) break;
        }
      });
      if (!count) throw Error("No text");
      db.exec("COMMIT");
      return { id, name };
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function search(owner: number, q: string) {
    const tokens = q
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter(
        (t) =>
          !"a an is are and or the for of to in what when how where do does my i can it on this that with was"
            .split(" ")
            .includes(t),
      )
      .slice(0, 32);
    if (!tokens?.length) return [];
    return db
      .prepare(
        `SELECT docs.id,name,page,body FROM passages JOIN docs ON docs.id=doc
    WHERE owner=? AND passages MATCH ? ORDER BY rank LIMIT 8`,
      )
      .all(owner, tokens.map((t) => '"' + t + '"').join(" OR ")) as {
      id: string;
      name: string;
      page: number;
      body: string;
    }[];
  }
  return { db, replace, search };
}
