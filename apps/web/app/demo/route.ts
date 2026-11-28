// A sample storefront checkout that trusts its remote config, like most real apps do.
// It reads `checkout_config`, `promo_code` and `new_checkout` from Flagsmith with the JS SDK.
// Add ?plan=premium to be served the "premium" segment override.
import { connection } from "next/server";

export async function GET() {
  await connection(); // read env at request time, not at build time (Cache Components prerenders otherwise)
  const config = {
    api: (process.env.FLAGSMITH_PUBLIC_API_URL ?? process.env.FLAGSMITH_API_URL ?? "http://localhost:8000/api/v1") + "/",
    environmentID: process.env.DEMO_ENVIRONMENT_KEY ?? "",
  };
  return new Response(html.replace("__CONFIG__", JSON.stringify(config).replaceAll("<", "\\u003c")), {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

const html = /* html */ `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Acme Store · Checkout</title>
<style>
  :root { --ink:#1c1917; --muted:#78716c; --line:#e7e5e4; --brand:#ea580c; }
  * { box-sizing: border-box; }
  body { margin:0; font:15px/1.5 ui-sans-serif, system-ui, sans-serif; color:var(--ink); background:#fafaf9; }
  header { display:flex; justify-content:space-between; align-items:center; padding:16px 24px; background:#fff; border-bottom:1px solid var(--line); }
  header b { font-size:18px; letter-spacing:-.02em; } header b span { color:var(--brand); }
  .tag { font-size:12px; color:var(--muted); }
  main { max-width:760px; margin:32px auto; padding:0 16px; }
  .promo { background:var(--brand); color:#fff; border-radius:10px; padding:12px 16px; margin-bottom:16px; font-weight:600; }
  .card { background:#fff; border:1px solid var(--line); border-radius:12px; padding:20px; }
  .row { display:flex; justify-content:space-between; padding:10px 0; border-bottom:1px solid var(--line); }
  .row:last-child { border:0; }
  .muted { color:var(--muted); font-size:13px; }
  button { width:100%; margin-top:16px; padding:12px; border:0; border-radius:10px; background:var(--ink); color:#fff; font-weight:600; font-size:15px; cursor:pointer; }
  .new button { background:var(--brand); }
  .crash { background:#fff1f2; border:1px solid #fecdd3; color:#9f1239; border-radius:12px; padding:24px; }
  .crash h2 { margin:0 0 8px; } .crash code { display:block; margin-top:12px; font-size:13px; white-space:pre-wrap; }
  footer { max-width:760px; margin:0 auto 32px; padding:0 16px; font-size:12px; color:var(--muted); }
  footer code { background:#f5f5f4; padding:2px 6px; border-radius:4px; }
</style>
</head>
<body>
<header><b>acme<span>.</span>store</b><span class="tag" id="who"></span></header>
<main id="app"><p class="muted">Loading checkout…</p></main>
<footer>Live <code>checkout_config</code> from Flagsmith, refreshed every 3s · <span id="at"></span></footer>
<script type="module">
  import flagsmith from "https://cdn.jsdelivr.net/npm/flagsmith@10.0.0/index.mjs";
  const { api, environmentID } = __CONFIG__;
  const plan = new URLSearchParams(location.search).get("plan") ?? "free";
  const app = document.getElementById("app");
  document.getElementById("who").textContent = "Signed in · " + plan + " plan";

  const items = [
    { name: "Wireless earbuds", price: 2499, qty: 1 },
    { name: "Phone case", price: 599, qty: 2 },
  ];

  // Remote config is editable by many people, so never inject it as raw HTML.
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");

  // Written like most real apps: it trusts the *shape* of the config it is given.
  function render() {
    try {
      const cfg = JSON.parse(flagsmith.getValue("checkout_config"));
      const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: cfg.currency });
      const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
      const promo = flagsmith.getValue("promo_code");
      app.className = flagsmith.hasFeature("new_checkout") ? "new" : "";
      app.innerHTML =
        (promo ? '<div class="promo">Use code ' + esc(promo) + " for 10% off today</div>" : "") +
        '<div class="card"><h2 style="margin-top:0">Your cart</h2>' +
        items.map((i) => '<div class="row"><span>' + i.name + " × " + i.qty + "</span><span>" + money.format(i.price * i.qty) + "</span></div>").join("") +
        '<div class="row"><b>Total</b><b>' + money.format(total) + "</b></div>" +
        '<p class="muted">Max ' + cfg.max_items.toFixed(0) + " items per order · " +
        (total >= cfg.free_shipping_over ? "Free shipping applied" : "Free shipping over " + money.format(cfg.free_shipping_over)) + "</p>" +
        "<button>Pay " + money.format(total) + "</button></div>";
    } catch (error) {
      app.innerHTML =
        '<div class="crash"><h2>💥 Checkout is down</h2>Customers can\\'t pay right now.' +
        "<code>" + esc(error.name + ": " + error.message + "\\ncheckout_config = " + flagsmith.getValue("checkout_config")) + "</code></div>";
    }
    document.getElementById("at").textContent = "updated " + new Date().toLocaleTimeString();
  }

  await flagsmith.init({
    environmentID, api,
    identity: "demo-" + plan, traits: { plan },
    onChange: render,
  });
  flagsmith.startListening(3000);
</script>
</body>
</html>`;
