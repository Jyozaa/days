"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { TimelineEvent } from "@/lib/events";
import { validateImport } from "@/lib/events";
const empty = { date: "", title: "", description: "", url: "" };
export default function Admin({ authenticated }: { authenticated: boolean }) {
  const [logged, setLogged] = useState(authenticated),
    [events, setEvents] = useState<TimelineEvent[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [draft, setDraft] = useState(empty),
    [id, setId] = useState<number | undefined>(),
    [search, setSearch] = useState(""),
    [reverse, setReverse] = useState(false),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const load = useCallback(async () => {
    const r = await fetch("/api/admin", { cache: "no-store" });
    const data = await r.json();
    if (!r.ok) {
      if (r.status === 401) setLogged(false);
      throw new Error(data.error);
    }
    setEvents(data);
  }, []);
  useEffect(() => {
    if (logged) {
      const controller = new AbortController();
      fetch("/api/admin", { cache: "no-store", signal: controller.signal })
        .then(async (r) => {
          const data = await r.json();
          if (!r.ok) throw new Error(data.error);
          setEvents(data);
        })
        .catch((e) => {
          if (e.name !== "AbortError") setMessage(e.message);
        });
      return () => controller.abort();
    }
  }, [logged, load]);
  async function mutate(body: unknown) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      if (!r.ok) {
        if (r.status === 401) setLogged(false);
        throw new Error(data.error);
      }
      return data;
    } finally {
      setBusy(false);
    }
  }
  function report(e: unknown) {
    setMessage(e instanceof Error ? e.message : "Request failed.");
  }
  return (
    <main className="container admin">
      <h1>
        days. <span>admin</span>
      </h1>
      <Link href="/">View timeline</Link>
      {message && <p role="status">{message}</p>}
      {!logged ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            try {
              await mutate({ action: "login", password: f.get("password") });
              setLogged(true);
            } catch (e) {
              report(e);
            }
          }}
        >
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
            />
          </label>
          <button disabled={busy}>Log in</button>
        </form>
      ) : (
        <>
          <button
            disabled={busy}
            onClick={async () => {
              try {
                await mutate({ action: "logout" });
                setLogged(false);
              } catch (e) {
                report(e);
              }
            }}
          >
            Log out
          </button>
          <h2>{id ? "Edit event" : "Create event"}</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await mutate({ action: "save", id, event: draft });
                setDraft(empty);
                setId(undefined);
                await load();
                setMessage("Event saved.");
              } catch (e) {
                report(e);
              }
            }}
          >
            {(
              [
                ["date", "Date", "date"],
                ["title", "Title", "text"],
                ["description", "Description", "textarea"],
                ["url", "External URL", "url"],
              ] as const
            ).map(([key, label, type]) => (
              <label key={key}>
                {label}
                {type === "textarea" ? (
                  <textarea
                    value={draft[key]}
                    maxLength={5000}
                    onChange={(e) =>
                      setDraft({ ...draft, [key]: e.target.value })
                    }
                  />
                ) : (
                  <input
                    type={type}
                    value={draft[key]}
                    required={key === "date" || key === "title"}
                    maxLength={key === "title" ? 200 : 2048}
                    onChange={(e) =>
                      setDraft({ ...draft, [key]: e.target.value })
                    }
                  />
                )}
              </label>
            ))}
            <button disabled={busy}>Save event</button>
            {id && (
              <button
                type="button"
                onClick={() => {
                  setDraft(empty);
                  setId(undefined);
                }}
              >
                Cancel edit
              </button>
            )}
          </form>
          <h2>Published events</h2>
          <label>
            Search
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <div className="filters">
            <label>
              From
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label>
              To
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
            <label>
              Order
              <select
                value={String(reverse)}
                onChange={(e) => setReverse(e.target.value === "true")}
              >
                <option value="false">Oldest first</option>
                <option value="true">Newest first</option>
              </select>
            </label>
          </div>
          <button
            onClick={() => {
              const u = URL.createObjectURL(
                new Blob([JSON.stringify(events, null, 2)], {
                  type: "application/json",
                }),
              );
              const a = document.createElement("a");
              a.href = u;
              a.download = "days-events.json";
              a.click();
              URL.revokeObjectURL(u);
            }}
          >
            Export JSON
          </button>
          <label>
            Import JSON (identical events are skipped)
            <input
              disabled={busy}
              type="file"
              accept="application/json,.json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  if (file.size > 2_000_000)
                    throw new Error("File must be smaller than 2 MB.");
                  const data = validateImport(JSON.parse(await file.text()));
                  if (
                    !confirm(
                      `Import ${data.length} events? All imported events will be public. Identical entries will be skipped.`,
                    )
                  )
                    return;
                  const result = await mutate({
                    action: "import",
                    events: data,
                  });
                  await load();
                  setMessage(`${result.added} events imported.`);
                } catch (e) {
                  report(e);
                }
              }}
            />
          </label>
          <ul className="event-list">
            {events
              .filter(
                (e) =>
                  (!from || e.date >= from) &&
                  (!to || e.date <= to) &&
                  `${e.title} ${e.description ?? ""}`
                    .toLowerCase()
                    .includes(search.toLowerCase()),
              )
              .sort(
                (a, b) =>
                  (reverse ? -1 : 1) *
                  (a.date.localeCompare(b.date) || a.id - b.id),
              )
              .map((e) => (
                <li key={e.id}>
                  <time>{e.date}</time>
                  <strong>{e.title}</strong>
                  <p>{e.description}</p>
                  {e.url && (
                    <a href={e.url} rel="noopener noreferrer" target="_blank">
                      External link
                    </a>
                  )}
                  <div>
                    <button
                      disabled={busy}
                      onClick={() => {
                        setId(e.id);
                        setDraft({
                          date: e.date,
                          title: e.title,
                          description: e.description ?? "",
                          url: e.url ?? "",
                        });
                        window.scrollTo({ top: 0 });
                      }}
                    >
                      Edit
                    </button>
                    <button
                      disabled={busy}
                      onClick={async () => {
                        if (!confirm(`Delete “${e.title}”?`)) return;
                        try {
                          await mutate({ action: "delete", id: e.id });
                          await load();
                        } catch (e) {
                          report(e);
                        }
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
          </ul>
          {!events.length && <p>No events published yet.</p>}
        </>
      )}
    </main>
  );
}
