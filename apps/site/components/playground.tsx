"use client";

import { compileRules } from "flagguard/rules";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import repoRules from "../../../flagguard.rules.json";

// The same rule engine FlagGuard runs on every webhook, running here in your browser.
const PRESETS = {
  checkout_config: {
    good: '{"currency":"INR","max_items":10,"free_shipping_over":999}',
    bad: ['{"currency":"INR","max_items":"ten","free_shipping_over":999}', '{"currency":"INR",max_items:10}', '{"currency":"RUPEES","max_items":10}'],
  },
  promo_code: { good: "DIWALI", bad: ["diwali 50%", "X"] },
} as const;
type Feature = keyof typeof PRESETS;

type Step = { tone: "info" | "ok" | "bad" | "fix"; title: string; detail?: string };

export function Playground() {
  const [feature, setFeature] = useState<Feature>("checkout_config");
  const [rule, setRule] = useState(() => JSON.stringify(repoRules[feature], null, 2));
  const [value, setValue] = useState<string>(PRESETS[feature].bad[0]);
  const [live, setLive] = useState<string>(PRESETS[feature].good);
  const [lastGood, setLastGood] = useState<string>(PRESETS[feature].good);
  const [guard, setGuard] = useState(true);
  const [steps, setSteps] = useState<Step[]>([]);
  const [run, setRun] = useState(0);

  function pick(f: Feature) {
    setFeature(f);
    setRule(JSON.stringify(repoRules[f], null, 2));
    setValue(PRESETS[f].bad[0]);
    setLive(PRESETS[f].good);
    setLastGood(PRESETS[f].good);
    setSteps([]);
  }

  function save() {
    let schema: object;
    try {
      schema = JSON.parse(rule);
    } catch {
      setSteps([{ tone: "bad", title: "Your rule is not valid JSON", detail: "Fix the JSON Schema on the left first." }]);
      return;
    }
    let verdict;
    try {
      verdict = compileRules({ [feature]: schema }).check(feature, value)!;
    } catch (e) {
      setSteps([{ tone: "bad", title: "Your rule is not a valid JSON Schema", detail: String(e) }]);
      return;
    }

    const next: Step[] = [{ tone: "info", title: "Flagsmith → FlagGuard", detail: "FLAG_UPDATED webhook · HMAC signature verified" }];
    if (verdict.ok) {
      next.push({ tone: "ok", title: "Valid: change allowed", detail: "Remembered as the last good value" });
      setLive(value);
      setLastGood(value);
    } else if (!guard) {
      next.push({ tone: "bad", title: "Invalid, and nothing stops it", detail: verdict.errors.join("; ") });
      setLive(value);
    } else {
      next.push({ tone: "bad", title: "Rejected by your rule", detail: verdict.errors.join("; ") });
      next.push({ tone: "fix", title: "Rolled back through the Admin API", detail: `Restored ${lastGood}` });
      setLive(lastGood);
      next.push({ tone: "info", title: "Alert sent to #releases", detail: "Slack and Discord: who changed it, what, and why it was blocked" });
    }
    setSteps(next);
    setRun((r) => r + 1);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
      <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.02] p-5">
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(PRESETS) as Feature[]).map((f) => (
            <button
              key={f}
              onClick={() => pick(f)}
              className={`rounded-lg px-3 py-1.5 font-mono text-xs ${f === feature ? "bg-emerald-500/15 text-emerald-300" : "text-neutral-400 hover:bg-white/5"}`}
            >
              {f}
            </button>
          ))}
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs text-neutral-400">
            FlagGuard
            <button
              role="switch"
              aria-checked={guard}
              onClick={() => setGuard((g) => !g)}
              className={`relative h-5 w-9 rounded-full transition ${guard ? "bg-emerald-500" : "bg-neutral-700"}`}
            >
              <span className={`absolute top-0.5 size-4 rounded-full bg-white transition ${guard ? "left-[18px]" : "left-0.5"}`} />
            </button>
            <span className={guard ? "text-emerald-300" : "text-neutral-500"}>{guard ? "on" : "off"}</span>
          </label>
        </div>

        <label className="block">
          <span className="text-xs text-neutral-500">Rule · flagguard.rules.json (JSON Schema, editable)</span>
          <textarea
            value={rule}
            onChange={(e) => setRule(e.target.value)}
            spellCheck={false}
            rows={8}
            className="mt-1 w-full resize-y rounded-lg border border-white/10 bg-black/50 p-3 font-mono text-xs text-neutral-300 outline-none focus:border-emerald-500/40"
          />
        </label>

        <label className="block">
          <span className="text-xs text-neutral-500">New value someone saves in Flagsmith</span>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            spellCheck={false}
            className="mt-1 w-full rounded-lg border border-white/10 bg-black/50 p-3 font-mono text-xs text-neutral-200 outline-none focus:border-emerald-500/40"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {[PRESETS[feature].good, ...PRESETS[feature].bad].map((v) => (
            <button key={v} onClick={() => setValue(v)} className="rounded-md border border-white/10 px-2 py-1 font-mono text-[11px] text-neutral-400 hover:bg-white/5">
              {v.length > 34 ? v.slice(0, 32) + "…" : v}
            </button>
          ))}
        </div>
        <button onClick={save} className="w-full rounded-lg bg-white py-2.5 text-sm font-medium text-black hover:bg-neutral-200">
          Save in Flagsmith
        </button>
      </div>

      <div className="space-y-4">
        <div className="min-h-56 rounded-2xl border border-white/10 bg-white/[0.02] p-5">
          <p className="text-xs text-neutral-500">What FlagGuard does</p>
          {steps.length === 0 && <p className="mt-6 text-sm text-neutral-500">Pick a value and press Save.</p>}
          <ol className="mt-3 space-y-2">
            <AnimatePresence mode="popLayout">
              {steps.map((s, i) => (
                <motion.li
                  key={`${run}-${i}`}
                  initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ delay: i * 0.45, duration: 0.3 }}
                  className="rounded-lg border border-white/5 bg-black/40 p-3"
                >
                  <p className={`text-sm font-medium ${TONE[s.tone]}`}>{s.title}</p>
                  {s.detail && <p className="mt-0.5 break-all font-mono text-[11px] text-neutral-500">{s.detail}</p>}
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        </div>
        <Shop feature={feature} value={live} />
      </div>
    </div>
  );
}

const TONE = { info: "text-sky-300", ok: "text-emerald-300", bad: "text-rose-300", fix: "text-emerald-300" };

/** The customer-facing app, written like most apps: it trusts the config's shape. */
function Shop({ feature, value }: { feature: Feature; value: string }) {
  let body: React.ReactNode;
  try {
    if (feature === "checkout_config") {
      const cfg = JSON.parse(value);
      const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: cfg.currency });
      body = (
        <>
          <p className="flex justify-between text-sm"><span>Wireless earbuds × 1</span><span>{money.format(2499)}</span></p>
          <p className="mt-1 text-xs text-stone-500">Max {cfg.max_items.toFixed(0)} items per order</p>
          <p className="mt-3 rounded-md bg-stone-900 py-2 text-center text-sm font-medium text-white">Pay {money.format(2499)}</p>
        </>
      );
    } else {
      body = <p className="rounded-md bg-orange-600 px-3 py-2 text-sm font-semibold text-white">Use code {value} for 10% off today</p>;
    }
  } catch (e) {
    body = (
      <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-rose-800">
        <p className="font-semibold">💥 Checkout is down</p>
        <p className="mt-1 font-mono text-[11px]">{(e as Error).name}: {(e as Error).message}</p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-white/10 bg-stone-50 p-5 text-stone-900">
      <p className="mb-3 text-xs text-stone-500">acme.store · what customers see right now</p>
      {body}
    </div>
  );
}
