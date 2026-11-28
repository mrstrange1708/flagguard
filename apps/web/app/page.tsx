import {
  flagsmithClient,
  goodKey,
  loadRules,
  readEvents,
  rememberGood,
  scan,
  type ScanResult,
} from "flagguard";
import { connection } from "next/server";
import { Suspense } from "react";
import { Spotlight } from "@/components/spotlight";
import { Activity, Badge } from "./activity";
import { AutoRefresh } from "./auto-refresh";

export default function Page() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <Spotlight
        gradientFirst="radial-gradient(68.54% 68.72% at 55.02% 31.46%, hsla(152, 90%, 70%, .08) 0, hsla(152, 90%, 45%, .02) 50%, hsla(152, 90%, 40%, 0) 80%)"
        gradientSecond="radial-gradient(50% 50% at 50% 50%, hsla(152, 90%, 70%, .05) 0, hsla(152, 90%, 45%, .02) 80%, transparent 100%)"
        gradientThird="radial-gradient(50% 50% at 50% 50%, hsla(152, 90%, 70%, .03) 0, hsla(152, 90%, 40%, .02) 80%, transparent 100%)"
      />
      <main className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <header className="relative flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-6">
          <div className="flex items-center gap-3">
            <Shield />
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
                FlagGuard
              </h1>
              <p className="text-sm text-zinc-400">
                Every Flagsmith value change checked against your rules. Bad
                ones rolled back.
              </p>
            </div>
          </div>
          <span className="flex items-center gap-2 rounded-full border border-zinc-800 px-3 py-1 text-xs text-zinc-400">
            <span className="size-2 animate-pulse rounded-full bg-emerald-400" />{" "}
            Live
          </span>
        </header>
        <div className="relative">
          <Suspense
            fallback={
              <p className="py-10 text-sm text-zinc-500">Checking Flagsmith…</p>
            }
          >
            <Dashboard />
          </Suspense>
        </div>
        <AutoRefresh />
      </main>
    </div>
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
    rememberGood(
      values
        .filter((v) => v.ok)
        .map((v) => [goodKey(v.feature, v.environment, v.target), v.value]),
    );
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
          <span className="text-amber-300">
            Monitor · invalid values are alerted, not rolled back
          </span>
        ) : (
          <span className="text-emerald-300">
            Enforce · invalid values are rolled back automatically
          </span>
        )}
      </p>
      <section className="grid grid-cols-2 gap-3 py-6 md:grid-cols-4">
        <Stat label="Guarded features" value={rules.features.length} />
        <Stat label="Live values checked" value={values?.length ?? "–"} />
        <Stat
          label="Invalid right now"
          value={values ? invalid : "–"}
          tone={invalid ? "bad" : "good"}
        />
        <Stat
          label="Bad changes rolled back"
          value={events.filter((e) => e.action === "reverted").length}
        />
      </section>

      {error && (
        <p className="mb-6 rounded-lg border border-rose-900 bg-rose-950/40 p-4 text-sm text-rose-300">
          Can&apos;t reach Flagsmith: {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <section>
          <h2 className="mb-3 text-sm font-medium text-zinc-300">Activity</h2>
          <Activity events={events} />
        </section>

        <aside className="space-y-6">
          <section>
            <h2 className="mb-3 text-sm font-medium text-zinc-300">
              Live values
            </h2>
            <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800">
              {values?.map((v) => (
                <li
                  key={v.feature + v.environment + v.target}
                  className="p-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-zinc-200">{v.feature}</span>
                    <Badge tone={v.ok ? "good" : "bad"}>
                      {v.ok ? "valid" : "invalid"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    {v.environment} · {v.target}
                  </p>
                  {!v.ok && (
                    <p className="mt-1 text-xs text-rose-300">
                      {v.errors.join("; ")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="mb-3 text-sm font-medium text-zinc-300">Rules</h2>
            <div className="space-y-2">
              {rules.features.map((f) => (
                <details
                  key={f}
                  className="rounded-lg border border-zinc-800 p-3 text-sm"
                >
                  <summary className="cursor-pointer font-mono text-zinc-200">
                    {f}
                  </summary>
                  <pre className="mt-2 overflow-x-auto text-xs text-zinc-400">
                    {JSON.stringify(rules.schema(f), null, 2)}
                  </pre>
                </details>
              ))}
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              From <code className="font-mono">flagguard.rules.json</code> (JSON
              Schema).
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone?: "good" | "bad";
}) {
  const color =
    tone === "bad"
      ? "text-rose-300"
      : tone === "good"
        ? "text-emerald-300"
        : "text-zinc-50";
  return (
    <div className="rounded-lg border border-zinc-800 p-4">
      <p className={`text-2xl font-semibold tabular-nums ${color}`}>{value}</p>
      <p className="mt-1 text-xs text-zinc-500">{label}</p>
    </div>
  );
}

function Shield() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-9 text-emerald-400"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z" />
      <path d="m8.8 12 2.2 2.2 4.3-4.4" />
    </svg>
  );
}
