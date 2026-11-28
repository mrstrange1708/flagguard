"use client";

import { Spotlight } from "@/components/ui/spotlight-new";
import { TextGenerateEffect } from "@/components/ui/text-generate-effect";
import { Button as MovingBorderButton } from "@/components/ui/moving-border";

const REPO = "https://github.com/mrstrange1708/flagguard";

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-white/5">
      <Spotlight
        gradientFirst="radial-gradient(68.54% 68.72% at 55.02% 31.46%, hsla(152, 90%, 70%, .10) 0, hsla(152, 90%, 45%, .03) 50%, hsla(152, 90%, 40%, 0) 80%)"
        gradientSecond="radial-gradient(50% 50% at 50% 50%, hsla(152, 90%, 70%, .07) 0, hsla(152, 90%, 45%, .02) 80%, transparent 100%)"
        gradientThird="radial-gradient(50% 50% at 50% 50%, hsla(152, 90%, 70%, .05) 0, hsla(152, 90%, 40%, .02) 80%, transparent 100%)"
      />
      <div className="relative mx-auto max-w-5xl px-4 pt-24 pb-20 text-center sm:px-6 sm:pt-32">
        <a
          href="https://github.com/Flagsmith/flagsmith/issues/3457"
          className="inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1 text-xs text-emerald-300 hover:border-emerald-500/40"
        >
          <span className="size-1.5 rounded-full bg-emerald-400" /> Solves Flagsmith issue #3457 · open since 2024
        </a>
        <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-semibold tracking-tight text-white sm:text-6xl">
          Bad config never reaches your users.
        </h1>
        <TextGenerateEffect
          className="mx-auto mt-6 max-w-2xl [&_div]:text-base [&_div]:font-normal [&_div]:leading-relaxed [&_span]:!text-neutral-400 sm:[&_div]:text-lg"
          words="FlagGuard checks every Flagsmith value change against a JSON Schema in your repo. Invalid values are rolled back in seconds, and your team hears about it in Slack."
          duration={0.4}
        />
        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <MovingBorderButton
            as="a"
            href={REPO}
            borderRadius="0.75rem"
            containerClassName="h-12 w-48"
            className="border-white/10 bg-[#05070a] text-sm font-medium text-white"
            borderClassName="bg-[radial-gradient(#34d399_40%,transparent_60%)]"
          >
            View on GitHub →
          </MovingBorderButton>
          <a href="#playground" className="h-12 rounded-xl border border-white/10 px-6 text-sm leading-[3rem] text-neutral-300 hover:bg-white/5">
            Try it in your browser
          </a>
          <a href="https://youtu.be/hRBJTalJWuE" className="h-12 rounded-xl border border-white/10 px-6 text-sm leading-[3rem] text-neutral-300 hover:bg-white/5">
            ▶ Watch the demo (2:40)
          </a>
        </div>
        <pre className="mx-auto mt-12 w-fit rounded-xl border border-white/10 bg-black/60 px-5 py-3 text-left font-mono text-sm text-neutral-400">
          <span className="text-neutral-600">$</span> git clone {REPO.replace("https://", "")}{"\n"}
          <span className="text-neutral-600">$</span> pnpm install && <span className="text-emerald-300">pnpm demo</span>
          <span className="text-neutral-600">   # Flagsmith + FlagGuard + demo shop</span>
        </pre>
      </div>
    </section>
  );
}
