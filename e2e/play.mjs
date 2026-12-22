// Screenshots of every screen at 1920x1080 and 1366x768 with every button inside the window,
// and slow photographers who can still clear a stakeout.
// Usage: node e2e/play.mjs
import { launch, pageUrl } from "./pw.mjs";
import { mkdirSync } from "node:fs";
mkdirSync(new URL("../shots/", import.meta.url), { recursive: true });
const shot = (page, name) => page.screenshot({ path: new URL(`../shots/${name}.png`, import.meta.url).pathname });
const browser = await launch();
const errors = [];
let step = "start";
const ok = (cond, msg) => { if (!cond) throw new Error(`[${step}] ${msg}`); };

async function open(vp, q, freeze = true) {
  const page = await browser.newPage({ viewport: vp });
  page.on("pageerror", e => errors.push(`${step}: ${e.message}`));
  page.on("console", m => { if (m.type() === "error") errors.push(`${step}: ${m.text()}`); });
  await page.goto(pageUrl("?debug&test"));
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("weirdmas")) localStorage.removeItem(k); });
  await page.goto(pageUrl("?debug&test" + (q ? "=" + q : "") + (freeze ? "&freeze" : "")));
  await page.waitForFunction(() => window.__wm, null, { timeout: 5000 });
  return page;
}
async function fit(page) {
  return page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll("button, input")) {
      if (el.hidden || el.closest("[hidden]") || getComputedStyle(el).visibility === "hidden" || el.closest("#letters[style*=hidden]")) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) bad.push((el.id || el.textContent || "").trim().slice(0, 40));
    }
    for (const el of document.querySelectorAll(".card:not([hidden])")) if (el.scrollHeight > el.clientHeight + 2) bad.push("card scrolls: " + el.id);
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push("page scrolls sideways");
    return bad;
  });
}
const SHOTS = ["title", "who", "village", "build", "journal", "intro", "search", "search3", "decode", "decode2", "decode3", "decode4", "decode5", "decode6", "decode7", "decoded", "accuse", "stakeintro",
  "stake", "rustle", "stake3", "stake5", "stake6", "stake7", "pop", "pop2", "pop7", "caught", "solved", "solved4", "finale", "intro7", "search7",
  "journal8", "journal14", "build2", "intro8", "search8", "decode8", "decode9", "decode10", "decode11", "decode12", "decode13", "decode14", "stake8", "stake9", "stake10", "stake11", "stake12",
  "stake13", "stake14", "decoy9", "pop8", "pop14", "solved10", "finale14",
  "lot", "journal23", "intro15", "search15", "decode15", "decode16", "decode17", "decode18", "decode19", "decode20", "decode21", "decode22", "decode23", "decoded15", "decoded17",
  "stake15", "stake16", "stake17", "stake18", "stake19", "stake20", "stake21", "stake22", "stake23", "decoy16", "pop15", "pop19", "pop23", "solved17", "solved21", "finale23"];

try {
  for (const [vp, tag] of [[{ width: 1920, height: 1080 }, ""], [{ width: 1366, height: 768 }, "1366-"]]) {
    for (const [i, name] of SHOTS.entries()) {
      step = tag + name;
      const page = await open(vp, name);
      await page.waitForTimeout(120);
      const bad = await fit(page);
      ok(!bad.length, "outside the window: " + bad.join(", "));
      await shot(page, `${String(i + 1).padStart(2, "0")}-${tag}${name}`);
      await page.close();
    }
  }

  // Slow photographers: snap this many seconds after the culprit starts peeking, and retry until solved.
  const page = await open({ width: 1920, height: 1080 }, "village");
  for (const [ci, reacts] of [[0, [.6, 1.2, 1.7]], [6, [.6, 1.2, 1.7]], [8, [.6, 1.2, 1.7]], [13, [.6, 1.2, 1.7]], [14, [.6, 1.2, 1.7]], [18, [.6, 1.2, 1.7]], [22, [.6, 1.2, 1.7]]]) {
    for (const r of reacts) {
      step = `slow photographer case ${ci + 1} at ${r}s`;
      const res = await page.evaluate(([ci, r]) => {
        const w = __wm; w.save.ease = 1;
        w.openCase(ci); for (let k = 0; k < 3; k++) { w.CS.found[k] = w.CS.decoded[k] = true; }
        document.getElementById("stakeGo").click();
        let tries = 0;
        while (tries < 6) {
          tries++;
          let t = 0, peekFor = 0;
          while (w.screen === "stake" && t < 300) {
            const s = w.ST;
            peekFor = s.ph === "peek" ? peekFor + 1 / 60 : 0;
            if (s.ph === "peek" && peekFor >= r && !s.decoy) w.snap(s.cur);
            w.pump(1000 / 60); t += 1 / 60;
          }
          if (w.screen !== "caught") break;
          document.getElementById("retryBtn").click();
        }
        return { tries, screen: w.screen, ease: +w.save.ease.toFixed(2) };
      }, [ci, r]);
      console.log("  " + step + ": " + JSON.stringify(res));
      ok(["solved", "finale"].includes(res.screen), "finishes within 6 tries: " + JSON.stringify(res));
      if (r <= 1.2) ok(res.tries === 1, "a 1.2 s photographer clears it first try: " + JSON.stringify(res));
      await page.evaluate(() => document.getElementById(__wm.screen === "finale" ? "finaleBtn" : "solvedBtn").click());
    }
  }
  await page.close();

  ok(!errors.length, "console errors:\n" + errors.join("\n"));
  console.log("play: ok");
} catch (e) {
  console.error(e.message);
  if (errors.length) console.error(errors.join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close();
}
