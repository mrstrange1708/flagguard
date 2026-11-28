import { BackgroundBeams } from "@/components/ui/background-beams";
import { BentoGrid, BentoGridItem } from "@/components/ui/bento-grid";
import { Hero } from "@/components/hero";
import { Playground } from "@/components/playground";

const REPO = "https://github.com/mrstrange1708/flagguard";

const GAPS = [
  ["A warning, not a block", "The dashboard asks “Are you sure you wish to save?”, and Save still wins."],
  ["Syntax, not meaning", "{\"max_items\": \"ten\"} is valid JSON. It still crashes the app."],
  ["Dashboard only", "API, CLI, Terraform, MCP and AI-agent changes skip the check entirely."],
  ["Nothing after the save", "No rollback, no alert. You find out from your users."],
];

const FEATURES = [
  { title: "Automatic rollback", description: "Invalid values go back to the last valid one within seconds, through Flagsmith's Admin API.", className: "md:col-span-2", tag: "rolled back", tone: "text-sky-300 border-sky-500/20 bg-sky-500/10" },
  { title: "Segments and A/B variants", description: "Segment overrides and every experiment variant are checked too, not just defaults.", tag: "segment: premium", tone: "text-violet-300 border-violet-500/20 bg-violet-500/10" },
  { title: "Slack and Discord alerts", description: "Who changed what, the rejected value, the reason, and what was restored.", tag: "#releases", tone: "text-amber-300 border-amber-500/20 bg-amber-500/10" },
  { title: "flagguard check in CI", description: "The same rules as a GitHub Action. Fails the build if any live value is invalid, and catches anything missed while FlagGuard was down.", className: "md:col-span-2", tag: "exit 1", tone: "text-rose-300 border-rose-500/20 bg-rose-500/10" },
  { title: "An Agent Skill for safe edits", description: "flagsmith-safe-config takes a coding agent through a change with the Flagsmith CLI: check, diff, human approval for production, verify, rollback command.", className: "md:col-span-2", tag: "approval required", tone: "text-emerald-300 border-emerald-500/20 bg-emerald-500/10" },
  { title: "Monitor mode first", description: "Alert-only mode to try it on a live project before it is allowed to roll back.", tag: "monitor", tone: "text-neutral-300 border-white/10 bg-white/5" },
];

export default function Home() {
  return (
    <main>
      <Hero />

      <section className="mx-auto max-w-5xl px-4 py-20 sm:px-6">
        <h2 className="text-2xl font-semibold text-white sm:text-3xl">Remote config is code that skips code review.</h2>
        <p className="mt-3 max-w-2xl text-neutral-400">
          Teams hand config to PMs, support and now AI agents. Flagsmith&apos;s dashboard has a syntax check, but it leaves four gaps.
        </p>
        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {GAPS.map(([title, body]) => (
            <div key={title} className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
              <p className="font-medium text-white">{title}</p>
              <p className="mt-1 text-sm text-neutral-400">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="playground" className="mx-auto max-w-6xl scroll-mt-8 px-4 py-20 sm:px-6">
        <h2 className="text-2xl font-semibold text-white sm:text-3xl">Try it: break the checkout.</h2>
        <p className="mt-3 max-w-2xl text-neutral-400">
          This is FlagGuard&apos;s real rule engine running in your browser, with the rules file from the repo. Save a bad value, then
          switch FlagGuard off and save it again.
        </p>
        <div className="mt-8">
          <Playground />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <h2 className="mb-8 text-2xl font-semibold text-white sm:text-3xl">Everything a team needs to trust remote config</h2>
        <BentoGrid className="md:auto-rows-[13rem]">
          {FEATURES.map((f) => (
            <BentoGridItem
              key={f.title}
              className={`border-white/10 bg-white/[0.02] dark:border-white/10 dark:bg-white/[0.02] ${f.className ?? ""}`}
              header={<span className={`w-fit rounded-full border px-2.5 py-0.5 font-mono text-xs ${f.tone}`}>{f.tag}</span>}
              title={<span className="text-base text-white">{f.title}</span>}
              description={<span className="text-sm text-neutral-400">{f.description}</span>}
            />
          ))}
        </BentoGrid>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-20 sm:px-6">
        <h2 className="text-2xl font-semibold text-white sm:text-3xl">How it plugs into Flagsmith</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["1 · Write rules", "flagguard.rules.json in your repo: one JSON Schema per feature. Reviewed in PRs like code."],
            ["2 · Add a webhook", "Point each Flagsmith environment's webhook at FlagGuard. Signed with HMAC-SHA256."],
            ["3 · Done", "Every change, from any source, is checked. Bad ones are rolled back and reported."],
          ].map(([t, d]) => (
            <div key={t} className="rounded-xl border border-white/10 p-5">
              <p className="font-mono text-sm text-emerald-300">{t}</p>
              <p className="mt-2 text-sm text-neutral-400">{d}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-sm text-neutral-500">
          Built only on public Flagsmith APIs: environment webhooks, the Admin API, the JS SDK and the Flagsmith CLI. Runs next to
          self-hosted Flagsmith in Docker.
        </p>
      </section>

      <footer className="relative overflow-hidden border-t border-white/5">
        <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center gap-4 px-4 py-20 text-center sm:px-6">
          <p className="text-2xl font-semibold text-white">Ship config like you ship code.</p>
          <a href={REPO} className="rounded-xl bg-white px-5 py-2.5 text-sm font-medium text-black hover:bg-neutral-200">
            Get FlagGuard on GitHub
          </a>
          <p className="text-xs text-neutral-500">
            Open source (MIT) · Built for the{" "}
            <a className="underline" href="https://www.wemakedevs.org/hackathons/flagsmith">WeMakeDevs × Flagsmith hackathon</a> ·{" "}
            <a className="underline" href="https://github.com/Flagsmith/flagsmith/issues/3457">Flagsmith #3457</a>
          </p>
        </div>
        <BackgroundBeams />
      </footer>
    </main>
  );
}
