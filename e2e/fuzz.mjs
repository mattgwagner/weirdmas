// Audits every code, then plays mystery 1 by clicking (wrong letter, wrong suspect, a stakeout catch and retry, building),
// checks a reload keeps progress, and plays mysteries 2-7 to the finale. No console errors.
// Usage: node e2e/fuzz.mjs
import { launch, pageUrl } from "./pw.mjs";

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on("pageerror", e => errors.push(e.message));
page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
let step = "start";
const ok = (cond, msg) => { if (!cond) throw new Error(`[${step}] ${msg}`); };
const screen = () => page.evaluate(() => __wm.screen);
const pump = ms => page.evaluate(ms => __wm.pump(ms), ms);
async function click(id) {
  const el = page.locator("#" + id);
  await el.waitFor({ state: "visible", timeout: 6000 });
  await el.click();
}
async function boot() {
  await page.goto(pageUrl("?debug&test&freeze"));
  await page.waitForFunction(() => window.__wm);
}
// Clicks every clue spot and cracks each note. The first note gets two wrong letters first.
async function crackAll(withMistakes, byKeyboard) {
  const clueAt = await page.evaluate(() => __wm.CS.clueAt);
  let first = true;
  for (let i = 0; i < 6; i++) {
    if (clueAt[i] < 0) continue;
    await click("spot" + i);
    ok(await screen() === "decode", "a note opens the decoder");
    const word = await page.evaluate(() => __wm.DEC.word);
    if (withMistakes && first) {
      const wrong = word[0] === "Q" ? "Z" : "Q";
      await click("L" + wrong);
      ok((await page.textContent("#hintS")).match(/^(Dipper|Mabel):/), "a wrong letter gets a hint in a character's voice");
      ok(await page.evaluate(() => __wm.DEC.pos) === 0, "a wrong letter is not filled in");
      await click("L" + wrong);
      ok(await page.locator("#keyStrip .kc.hl").count() === 1, "two misses light up the answer on the key");
    }
    if (byKeyboard && !first) await page.keyboard.type(word.toLowerCase());
    else for (const L of word) await click("L" + L);
    ok(await page.evaluate(() => __wm.DEC.done), "the word is cracked: " + word);
    await click("decDone");
    ok(await screen() === "search", "back to searching");
    first = false;
  }
  ok(await page.evaluate(() => __wm.CS.decoded.every(Boolean)), "all three notes cracked");
}
// Snaps every peek at once by clicking the real button.
async function snapUntilDone() {
  for (let n = 0; n < 900; n++) {
    const s = await page.evaluate(() => ({ sc: __wm.screen, ph: __wm.ST && __wm.ST.ph, cur: __wm.ST && __wm.ST.cur }));
    if (s.sc !== "stake") return s.sc;
    if (s.ph === "peek") await page.locator("#stk" + s.cur).dispatchEvent("pointerdown");
    await pump(100);
  }
  return await screen();
}

try {
  await page.goto(pageUrl("?debug&test"));
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("weirdmas")) localStorage.removeItem(k); });
  await boot();

  step = "audit";
  const problems = await page.evaluate(() => __wm.audit());
  ok(!problems.length, "audit: " + problems.join(" | "));

  step = "title";
  await click("soundBtn"); await click("soundBtn"); await click("musicBtn"); await click("musicBtn");
  await click("whoBtn"); await click("whoClose");
  await click("playBtn");
  ok(await screen() === "who", "Play asks who you are first");
  await page.fill("#plName", "Tester");
  await click("plAdd");
  ok(await screen() === "village", "adding a player opens the village");

  step = "build";
  await click("pc_snowman"); await click("plot1");
  ok(await page.evaluate(() => __wm.save.plots[1]) === "snowman", "a snowman is placed");
  await click("pc_remove"); await click("plot1"); await click("plot0");
  ok(await page.evaluate(() => __wm.save.plots[1] === null && __wm.save.plots[0] === null), "remove clears plots");
  await click("pc_remove");
  await click("plot2");
  ok(await page.isVisible("#vMsg"), "clicking a plot with nothing picked says what to do");
  await click("lightsBtn"); await click("lightsBtn");
  await click("homeBtn"); await click("playBtn");
  ok(await screen() === "village", "back into the village");

  step = "journal";
  await click("journalBtn");
  ok(await page.locator("#jList button").count() === 1, "only the first mystery is open");
  await click("jPlay0"); await click("introBack");
  ok(await screen() === "village", "intro goes back to the village");

  step = "mystery 1";
  await click("nextBtn");
  ok(await screen() === "intro", "next mystery opens the case");
  await click("goBtn");
  ok(await page.evaluate(() => document.getElementById("accuseBtn").disabled), "who-did-it waits for the clues");
  const empty = await page.evaluate(() => __wm.CS.clueAt.findIndex(k => k < 0));
  await click("spot" + empty);
  ok((await page.textContent("#sayS")).match(/^(Dipper|Mabel):/), "an empty spot gets a line");
  // Open a note, back out, come back: progress kept.
  const firstClue = await page.evaluate(() => __wm.CS.clueAt.findIndex(k => k >= 0));
  await click("spot" + firstClue);
  const w0 = await page.evaluate(() => __wm.DEC.word);
  await click("L" + w0[0]);
  await click("decBack");
  ok(await screen() === "search", "back out of a note");
  await crackAll(true, true);

  step = "accuse";
  await click("accuseBtn");
  const ans = await page.evaluate(() => __wm.CS.cs.ans);
  await click("sus" + ((ans + 1) % 3));
  ok((await page.textContent("#accSay")).startsWith("Stan:"), "a wrong suspect gets a Stan line");
  ok(await page.evaluate(a => document.getElementById("sus" + ((a + 1) % 3)).disabled, ans), "a wrong suspect is crossed out");
  await click("sus" + ans);
  ok(await screen() === "stakeIntro", "the right suspect starts the stakeout");

  step = "stakeout caught";
  await click("stakeGo");
  const ease0 = await page.evaluate(() => __wm.save.ease);
  for (let n = 0; n < 200 && await screen() === "stake"; n++) await pump(500);
  ok(await screen() === "caught", "doing nothing gets you caught");
  ok((await page.textContent("#caughtP")).includes("the L"), "the catch is a honk and the L");
  ok(await page.evaluate(() => __wm.save.ease) > ease0, "the hidden ease kicks in");
  await click("retryBtn");
  ok(await screen() === "stake", "retry");
  // A wrong-spot click charges the camera.
  await page.evaluate(() => { __wm.ST.ph = "wait"; __wm.ST.t = 5; });
  await page.locator("#stk0").dispatchEvent("pointerdown");
  ok(await page.evaluate(() => __wm.ST.cd > 0 && __wm.ST.snaps === 0), "an empty spot just recharges the camera");
  await pump(800); await page.evaluate(() => { __wm.ST.t = .1; });
  step = "stakeout snaps";
  ok(await snapUntilDone() === "solved", "snapping every peek solves it");
  ok(await page.evaluate(() => __wm.save.solved[0] && __wm.save.unlocked.includes("cottage") && __wm.sel === "cottage"), "the cottage is unlocked and picked");

  step = "place reward";
  await click("solvedBtn");
  await click("plot1");
  ok(await page.evaluate(() => __wm.save.plots[1]) === "cottage", "the cottage goes in the village");

  step = "reload";
  await boot();
  ok(await page.evaluate(() => __wm.me.name === "Tester" && __wm.save.solved[0] && __wm.save.plots[1] === "cottage"), "progress kept after a reload");
  await click("playBtn");

  for (let c = 1; c < 7; c++) {
    step = `mystery ${c + 1}`;
    await click("nextBtn"); await click("goBtn");
    ok(await page.evaluate(c => __wm.CS.i === c, c), "the next mystery opens");
    await crackAll(c === 1, true);
    await click("accuseBtn");
    await click("sus" + await page.evaluate(() => __wm.CS.cs.ans));
    await click("stakeGo");
    const end = await snapUntilDone();
    ok(end === (c === 6 ? "finale" : "solved"), "stakeout ends in " + end);
    await click(c === 6 ? "finaleBtn" : "solvedBtn");
    ok(await screen() === "village", "back to the village");
  }
  step = "after the finale";
  ok(await page.evaluate(() => Object.keys(__wm.PIECES).every(id => __wm.save.unlocked.includes(id))), "every piece is unlocked");
  ok((await page.textContent("#nextBtn")).includes("again"), "next becomes replay");
  await click("nextBtn");
  ok(await screen() === "journal" && await page.locator("#jList button").count() === 7, "every mystery can be replayed");
  await click("jPlay2"); await click("goBtn");
  ok(await page.evaluate(() => __wm.CS.i === 2), "a replay opens");
  await click("leaveCase");

  step = "who am I";
  await click("homeBtn"); await click("whoBtn");
  await page.fill("#plName", "Second"); await click("plAdd");
  ok(await page.evaluate(() => __wm.me.name === "Second" && __wm.save.solved.every(s => !s)), "a new player starts fresh");
  await click("whoBtn");
  await page.locator(".plRow").nth(1).locator("button").nth(1).click();
  await page.locator(".plRow").nth(1).locator("button").nth(1).click();
  ok(await page.locator(".plRow").count() === 1, "a player can be deleted");

  ok(!errors.length, "console errors:\n" + errors.join("\n"));
  console.log("fuzz: ok");
} catch (e) {
  console.error(e.message);
  if (errors.length) console.error(errors.join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close();
}
