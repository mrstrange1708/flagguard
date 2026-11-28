"use client";

import type { GuardEvent } from "flagguard";
import { AnimatePresence, motion } from "motion/react";

const ACTION = {
  reverted: { tone: "info", label: "rolled back" },
  alerted: { tone: "warn", label: "invalid · alerted" },
  allowed: { tone: "good", label: "valid" },
} as const;

/** New events slide in; a rollback from the last 15 seconds glows so it stands out. */
export function Activity({ events }: { events: GuardEvent[] }) {
  if (events.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500">
        No changes yet. Edit a guarded flag in Flagsmith and it shows up here.
      </p>
    );
  }
  return (
    <ol className="space-y-3">
      <AnimatePresence initial={false}>
        {events.map((e) => (
          <motion.li
            key={e.at + e.feature + e.target}
            layout
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
          >
            <EventCard event={e} />
          </motion.li>
        ))}
      </AnimatePresence>
    </ol>
  );
}

function EventCard({ event: e }: { event: GuardEvent }) {
  const action = ACTION[e.action];
  const fresh = e.action !== "allowed" && Date.now() - Date.parse(e.at) < 15_000;
  return (
    <div
      className={`rounded-lg border bg-zinc-900/40 p-4 transition-shadow duration-1000 ${
        fresh
          ? e.action === "reverted"
            ? "border-sky-700/60 shadow-[0_0_32px_-4px_rgba(56,189,248,0.35)]"
            : "border-amber-700/60 shadow-[0_0_32px_-4px_rgba(251,191,36,0.3)]"
          : "border-zinc-800"
      }`}
    >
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
    </div>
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

export function Badge({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) {
  return <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${TONES[tone]}`}>{children}</span>;
}

function ago(iso: string) {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return new Date(iso).toLocaleString();
}
