"use client";
import { useState, useEffect, useRef } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  ScanLine,
  ArrowUp,
  FileText,
  Plus,
  Trash2,
  LogOut,
  BookOpen,
} from "lucide-react";
type Doc = { id: string; name: string };
type Workspace = { preview: boolean; email: string; docs: Doc[] };
type Turn = {
  question: string;
  text: string;
  mode: string;
  sources: (Doc & { body: string; page: number })[];
};
async function api(
  path: string,
  data?: FormData | object,
  method = data ? "POST" : "GET",
) {
  const json = data && !(data instanceof FormData);
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      "X-Lens": "1",
      ...(json ? { "Content-Type": "application/json" } : {}),
    },
    body: data instanceof FormData ? data : JSON.stringify(data),
  });
  const result = await r.json().catch(() => null);
  if (!r.ok)
    throw Error(
      result?.error ||
        (r.status === 401
          ? "Session expired. Reload to sign in."
          : "Request failed. Please retry."),
    );
  return result;
}
export default function Workspace({ route }: { route: string }) {
  const [space, set] = useState<Workspace | null>(null),
    [signup, toggle] = useState(route === "signup"),
    [busy, wait] = useState("Loading"),
    [error, warn] = useState(""),
    [turns, chat] = useState<Turn[]>([]),
    [query, type] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  async function run(label: string, fn: () => Promise<void>) {
    wait(label);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait("");
    }
  }
  async function refresh() {
    chat([]);
    set(await api("docs"));
    if (route === "login" || route === "signup")
      location.replace("/dashboard/");
  }
  useEffect(() => {
    refresh()
      .catch(() => {
        set(null);
        if (route === "dashboard" || route === "chat")
          location.replace("/login/");
      })
      .finally(() => wait(""));
  }, []);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [turns]);
  const status = (
    <p role="status" className="text-sm text-center text-slate-600 my-2">
      {busy ? busy + "…" : error}
    </p>
  );
  if (!space)
    return (
      <main className="desk min-h-dvh grid place-content-center justify-items-center px-6 gap-6 [background:radial-gradient(125%_125%_at_50%_10%,var(--background)_40%,var(--secondary)_100%)]">
        <a href="/" className="flex items-center gap-2 text-2xl font-semibold">
          <ScanLine className="text-secondary" />
          Lens
        </a>
        <h1 className="text-3xl tracking-tight">
          {signup ? "Create your workspace" : "Welcome back"}
        </h1>
        <form
          className="bg-white w-full max-w-sm p-7 border shadow-xl shadow-blue-950/5 rounded-3xl grid gap-4 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            const values = Object.fromEntries(new FormData(e.currentTarget));
            void run("Opening workspace", async () => {
              await api(signup ? "signup" : "login", values);
              await refresh();
            });
          }}
        >
          <label>
            Email
            <input
              className="field"
              name="email"
              type="email"
              required
              placeholder="you@company.com"
            />
          </label>
          <label>
            Password
            <input
              className="field"
              name="password"
              type="password"
              required
              minLength={10}
              placeholder="At least 10 characters"
            />
          </label>
          <button disabled={!!busy} className="action">
            {signup ? "Create workspace" : "Sign in"}
          </button>
          <button
            type="button"
            className="text-secondary"
            onClick={() => {
              location.assign(signup ? "/login/" : "/signup/");
              warn("");
            }}
          >
            {signup ? "Already registered? Sign in" : "Create an account"}
          </button>
          {status}
        </form>
      </main>
    );
  return (
    <main className="desk flex h-dvh flex-col md:flex-row">
      <aside className="bg-slate-50 border-r p-5 flex flex-col gap-4 md:w-72 max-md:max-h-[40vh] overflow-auto">
        <div className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          <a href="/" className="flex gap-2">
            <ScanLine className="text-secondary" /> Lens
          </a>
          <ThemeToggle />
          <button
            className="ml-auto"
            aria-label="Sign out"
            disabled={!!busy}
            onClick={() =>
              run("Signing out", async () => {
                await api("logout", {});
                chat([]);
                type("");
                set(null);
                toggle(false);
                location.replace("/login/");
              })
            }
          >
            <LogOut size={17} />
          </button>
        </div>
        <p className="truncate text-xs text-slate-500 shrink-0">
          {space.email}
        </p>
        <label htmlFor="upload" className="action">
          <Plus size={17} /> Upload document
        </label>
        <input
          id="upload"
          className="sr-only"
          type="file"
          accept=".pdf,.txt"
          disabled={!!busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (
              !file ||
              (space.docs.some((d) => d.name === file.name.normalize()) &&
                !confirm(
                  "Replace " + file.name + " and clear this conversation?",
                ))
            )
              return;
            const data = new FormData();
            const prior = space.docs.find(
              (d) => d.name === file.name.normalize(),
            );
            if (prior) data.append("version", prior.id);
            data.append("file", file);
            void run("Indexing", async () => {
              const r = await api("docs", data);
              await refresh();
              if (r.blank) warn(r.blank + " pages had no readable text.");
            });
          }}
        />
        <p className="text-xs text-slate-500">
          PDF or TXT · 20 MB max. Same filename replaces a document.{" "}
          {space.preview
            ? "No data leaves this preview."
            : "OpenAI processes extracted text and questions."}
        </p>
        <h2 className="text-xs uppercase font-semibold tracking-wider text-slate-500">
          Documents · {space.docs.length}
        </h2>
        {space.docs.map((d) => (
          <div className="flex gap-2 items-center text-sm shrink-0" key={d.id}>
            <FileText size={17} className="text-secondary shrink-0" />
            <span title={d.name} className="truncate">
              {d.name}
            </span>
            <button
              className="ml-auto hover:text-red-600"
              aria-label={"Delete " + d.name}
              disabled={!!busy}
              onClick={() =>
                confirm("Delete " + d.name + " and clear this conversation?") &&
                run("Deleting", async () => {
                  await api("docs/" + d.id, undefined, "DELETE");
                  await refresh();
                })
              }
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </aside>
      <section className="flex-1 min-w-0 min-h-0 flex flex-col">
        <header className="p-5 border-b flex justify-between items-center text-sm">
          <nav className="flex gap-3">
            <a
              href="/dashboard/"
              className={
                route === "dashboard" ? "font-semibold text-secondary" : ""
              }
            >
              Documents
            </a>
            <a
              className={route === "chat" ? "font-semibold text-secondary" : ""}
              href="/chat/"
            >
              Chat
            </a>
          </nav>
          <span className="text-slate-500">
            {space.preview ? "Local excerpts" : "OpenAI · Cited answers"}
          </span>
        </header>
        {route === "dashboard" ? (
          <div className="flex-1 overflow-auto p-6 md:p-12 max-w-4xl w-full mx-auto">
            <h1 className="text-3xl font-medium tracking-tight mb-3">
              Your documents
            </h1>
            <p className="text-slate-500 mb-6">
              {space.docs.length
                ? "Ask a question across all of your current files."
                : "Upload a text PDF or TXT file to get started."}
            </p>
            {status}
            {space.docs.map((d) => (
              <div className="border-b py-4 flex gap-3 items-center" key={d.id}>
                <FileText className="text-secondary" />
                <span className="truncate">{d.name}</span>
                <span className="ml-auto text-sm text-emerald-600">
                  Indexed
                </span>
              </div>
            ))}
            <div className="flex gap-4 items-center mt-6">
              <label className="action" htmlFor="upload">
                Add file
              </label>
              {!!space.docs.length && (
                <a className="text-secondary font-medium" href="/chat/">
                  Open chat →
                </a>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-auto p-6">
              {!turns.length && (
                <div className="grid place-content-center justify-items-center h-full text-center gap-4">
                  <BookOpen size={36} className="text-secondary" />
                  <h1 className="text-3xl tracking-tight font-medium">
                    {space.docs.length
                      ? "What would you like to know?"
                      : "Start with a document"}
                  </h1>
                  <p className="text-slate-500">
                    {space.docs.length
                      ? "Ask a complete question to search all your files."
                      : "Upload a PDF or text file to ask your first question."}
                  </p>
                </div>
              )}
              {turns.map((t, i) => (
                <article
                  key={i}
                  className="max-w-2xl mx-auto mb-8 grid gap-4 wrap-anywhere"
                >
                  <p className="bg-blue-50 rounded-2xl p-4 justify-self-end">
                    {t.question}
                  </p>
                  <strong className="text-sm text-secondary">{t.mode}</strong>
                  <p className="whitespace-pre-wrap">{t.text}</p>
                  {t.sources.map((s, j) => (
                    <details key={j} className="border rounded-xl p-4 text-sm">
                      <summary className="cursor-pointer">
                        {`[${j + 1}] `}
                        {s.name} · Page {s.page}
                      </summary>
                      <blockquote className="whitespace-pre-wrap mt-3 text-slate-600">
                        {s.body}
                      </blockquote>
                    </details>
                  ))}
                </article>
              ))}
              <div ref={bottom} />
            </div>
            <footer className="p-5 mx-auto w-full max-w-3xl">
              {status}
              <form
                className="flex border rounded-3xl p-2 shadow-md shadow-slate-100"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run("Searching documents", async () => {
                    const result = await api("chat", { question: query });
                    chat([...turns, { ...result, question: query }]);
                    type("");
                  });
                }}
              >
                <input
                  aria-label="Question"
                  disabled={!!busy || !space.docs.length}
                  value={query}
                  onChange={(e) => type(e.target.value)}
                  className="min-w-0 flex-1 px-4"
                  placeholder="Ask about your documents…"
                  maxLength={1000}
                />
                <button
                  aria-label="Send"
                  className="action"
                  disabled={!query.trim() || !!busy || !space.docs.length}
                >
                  <ArrowUp size={18} />
                </button>
              </form>
              <p className="text-xs text-slate-500 text-center mt-3">
                Verify answers against the source. Changing files clears this
                chat.
              </p>
            </footer>
          </>
        )}
      </section>
    </main>
  );
}
