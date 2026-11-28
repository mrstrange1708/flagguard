import {
  flagsmithClient,
  goodKey,
  loadRules,
  readEvents,
  rememberGood,
  scan,
  type GuardEvent,
  type ScanResult,
} from "flagguard";
import { connection } from "next/server";
import { Suspense } from "react";
import { AutoRefresh } from "./auto-refresh";

export default function Page() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-6">
        <div className="flex items-center gap-3">
          <Shield />
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-50">FlagGuard</h1>
            <p className="text-sm text-zinc-400">Every Flagsmith value change checked against your rules. Bad ones rolled back.</p>
          </div>
        </div>
        <span className="flex items-center gap-2 rounded-full border border-zinc-800 px-3 py-1 text-xs text-zinc-400">
          <span className="size-2 animate-pulse rounded-full bg-emerald-400" /> Live
        </span>
      </header>
      <Suspense fallback={<p className="py-10 text-sm text-zinc-500">Checking Flagsmith…</p>}>
        <Dashboard />
      </Suspense>
      <AutoRefresh />
    </main>
  );
}

async function Dashboard() {
  await connection();
  const rules = loadRules();
  const events = readEvents(30);
  const projectId = Number(process.env.FLAGSMITH_PROJECT_ID);
  let values: ScanResult[] | null = null;
  let error: string | null = null;
  try {
    values = await scan(rules, flagsmithClient(), projectId);
    // Remember what is valid now, so overrides Flagsmith sends no previous_state for can still be rolled back.
    rememberGood(values.filter((v) => v.ok).map((v) => [goodKey(v.feature, v.environment, v.target), v.value]));
  } catch (e) {
    error = String(e);
  }
  const invalid = values?.filter((v) => !v.ok).length ?? 0;
  const monitor = process.env.FLAGGUARD_MODE === "monitor";

  return (
    <>
      <p className="pt-6 text-sm text-zinc-400">
        Mode:{" "}
        {monitor ? (
          <span className="text-amber-300">Monitor · invalid values are alerted, not rolled back</span>
        ) : (
          <span className="text-emerald-300">Enforce · invalid values are rolled back automatically</span>
        )}
      </p>
      <section className="grid grid-cols-2 gap-3 py-6 md:grid-cols-4">
        <Stat label="Guarded features" value={rules.features.length} />
        <Stat label="Live values checked" value={values?.length ?? "–"} />
        <Stat label="Invalid right now" value={values ? invalid : "–"} tone={invalid ? "bad" : "good"} />
        <Stat label="Bad changes rolled back" value={events.filter((e) => e.action === "reverted").length} />
      </section>

      {error && (
        <p className="mb-6 rounded-lg border border-rose-900 bg-rose-950/40 p-4 text-sm text-rose-300">
          Can&apos;t reach Flagsmith: {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <section>
          <h2 className="mb-3 text-sm font-medium text-zinc-300">Activity</h2>
          {events.length === 0 ? (
            <p className="rounded-lg border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500">
              No changes yet. Edit a guarded flag in Flagsmith and it shows up here.
            </p>
          ) : (
            <ol className="space-y-3">
              {events.map((e) => (
                <EventCard key={e.at + e.feature + e.target} event={e} />
              ))}
            </ol>
          )}
        </section>

        <aside className="space-y-6">
          <section>
            <h2 className="mb-3 text-sm font-medium text-zinc-300">Live values</h2>
            <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800">
              {values?.map((v) => (
                <li key={v.feature + v.environment + v.target} className="p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-zinc-200">{v.feature}</span>
                    <Badge tone={v.ok ? "good" : "bad"}>{v.ok ? "valid" : "invalid"}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    {v.environment} · {v.target}
                  </p>
                  {!v.ok && <p className="mt-1 text-xs text-rose-300">{v.errors.join("; ")}</p>}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="mb-3 text-sm font-medium text-zinc-300">Rules</h2>
            <div className="space-y-2">
              {rules.features.map((f) => (
                <details key={f} className="rounded-lg border border-zinc-800 p-3 text-sm">
                  <summary className="cursor-pointer font-mono text-zinc-200">{f}</summary>
                  <pre className="mt-2 overflow-x-auto text-xs text-zinc-400">{JSON.stringify(rules.schema(f), null, 2)}</pre>
                </details>
              ))}
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              From <code className="font-mono">flagguard.rules.json</code> (JSON Schema).
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}

const ACTION = {
  reverted: { tone: "info", label: "rolled back" },
  alerted: { tone: "warn", label: "invalid · alerted" },
  allowed: { tone: "good", label: "valid" },
} as const;

function EventCard({ event: e }: { event: GuardEvent }) {
  const action = ACTION[e.action];
  return (
    <li className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm">
          <span className="font-mono text-zinc-100">{e.feature}</span>
          <span className="text-zinc-500">
            {" "}
            · {e.environment} · {e.target}
          </span>
        </div>
        <Badge tone={action.tone}>{action.label}</Badge>
      </div>
      <p className="mt-1 text-xs text-zinc-500">
        {e.changedBy} · {ago(e.at)}
      </p>
      {!e.ok && (
        <div className="mt-3 space-y-2 text-xs">
          <Value label="Rejected" value={e.value} tone="text-rose-300" />
          <p className="text-rose-300">↳ {e.errors.join("; ")}</p>
          {e.action === "reverted" && <Value label="Restored" value={e.previous} tone="text-emerald-300" />}
        </div>
      )}
    </li>
  );
}

function Value({ label, value, tone }: { label: string; value: unknown; tone: string }) {
  return (
    <p className="flex gap-2">
      <span className="w-16 shrink-0 text-zinc-500">{label}</span>
      <code className={`break-all font-mono ${tone}`}>{String(value)}</code>
    </p>
  );
}

const TONES = {
  good: "border-emerald-900 bg-emerald-950/50 text-emerald-300",
  bad: "border-rose-900 bg-rose-950/50 text-rose-300",
  warn: "border-amber-900 bg-amber-950/50 text-amber-300",
  info: "border-sky-900 bg-sky-950/50 text-sky-300",
};

function Badge({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) {
  return <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${TONES[tone]}`}>{children}</span>;
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: "good" | "bad" }) {
  const color = tone === "bad" ? "text-rose-300" : tone === "good" ? "text-emerald-300" : "text-zinc-50";
  return (
    <div className="rounded-lg border border-zinc-800 p-4">
      <p className={`text-2xl font-semibold tabular-nums ${color}`}>{value}</p>
      <p className="mt-1 text-xs text-zinc-500">{label}</p>
    </div>
  );
}

function ago(iso: string) {
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return new Date(iso).toLocaleString();
}

function Shield() {
  return (
    <svg viewBox="0 0 24 24" className="size-9 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z" />
      <path d="m8.8 12 2.2 2.2 4.3-4.4" />
    </svg>
  );
}
