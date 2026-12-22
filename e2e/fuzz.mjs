// Audits every code, then plays mystery 1 by clicking (wrong letter, wrong suspect, a stakeout catch and retry, building),
// checks a reload keeps progress, plays mysteries 2-7 to the Book 1 finale, Book 2 (8-14) with its raccoon decoys, then
// Book 3 (15-23) with its missing-number codes. Also loads saves from before Book 2 and before Book 3 (31 pieces, an 18-plot
// village) and checks nothing is lost, then builds on the second page of the lot. No console errors.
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
async function crackAll(withMistakes, byKeyboard, hintRe = /^(Dipper|Mabel):/) {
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
      ok((await page.textContent("#hintS")).match(hintRe), "a wrong letter gets the right kind of hint: " + await page.textContent("#hintS"));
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
    const s = await page.evaluate(() => ({ sc: __wm.screen, ph: __wm.ST && __wm.ST.ph, cur: __wm.ST && __wm.ST.cur, decoy: __wm.ST && __wm.ST.decoy }));
    if (s.sc !== "stake") return s.sc;
    if (s.ph === "peek" && !s.decoy) await page.locator("#stk" + s.cur).dispatchEvent("pointerdown");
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

  const fin = await page.evaluate(() => __wm.CASES.map(c => !!c.finale));
  const N = fin.length;
  ok(N === 23, "three books: 7, 7 and 9");
  for (let c = 1; c < N; c++) {
    step = `mystery ${c + 1}`;
    await click("nextBtn"); await click("goBtn");
    ok(await page.evaluate(c => __wm.CS.i === c, c), "the next mystery opens");
    if (c === 14) ok((await page.textContent("#introP")).includes("missing"), "mystery 15 explains the missing-number code");
    await crackAll(c === 1 || c === 14, true, c === 14 ? /^(What number|.* take away what|.* times what)/ : undefined);
    if (c === 14) ok((await page.textContent("#hintS")).length > 0, "the cracked note shows its clue");
    await click("accuseBtn");
    await click("sus" + await page.evaluate(() => __wm.CS.cs.ans));
    if (c === 7) {
      step = "raccoon decoy";
      ok((await page.textContent("#stakeP")).includes("raccoon"), "Book 2 stakeouts warn about raccoons");
      await click("stakeGo");
      await page.evaluate(() => { const s = __wm.ST; s.ph = "peek"; s.cur = 2; s.decoy = true; s.peek = 1; s.t = 1; });
      await page.locator("#stk2").dispatchEvent("pointerdown");
      ok(await page.evaluate(() => __wm.ST.creep === 1 && __wm.ST.snaps === 0), "snapping the raccoon lets the culprit creep closer");
      await page.evaluate(() => { const s = __wm.ST; s.ph = "peek"; s.cur = 3; s.decoy = true; s.peek = 1; s.t = .05; });
      await pump(200);
      ok(await page.evaluate(() => __wm.ST.creep === 1), "letting the raccoon go costs nothing");
      await page.evaluate(() => { __wm.ST.creep = 0; });
      step = `mystery ${c + 1}`;
    } else await click("stakeGo");
    const end = await snapUntilDone();
    ok(end === (fin[c] ? "finale" : "solved"), "stakeout ends in " + end);
    if (c === 6) {
      ok((await page.textContent("#finaleP")).includes("Book 2 is open"), "the Book 1 finale opens Book 2");
      ok(await page.evaluate(() => __wm.save.solved.filter(Boolean).length === 7), "seven solved");
    }
    if (c === 13) {
      ok((await page.textContent("#finaleT")).includes("Winter Notebook"), "the Book 2 finale has its own title");
      ok((await page.textContent("#finaleP")).includes("Book 3 is open"), "the Book 2 finale opens Book 3");
    }
    if (c === N - 1) ok((await page.textContent("#finaleT")).includes("Moon Almanac"), "the Book 3 finale has its own title");
    await click(fin[c] ? "finaleBtn" : "solvedBtn");
    ok(await screen() === "village", "back to the village");
    if (c === 6) ok((await page.textContent("#nextBtn")).includes("#8"), "next is mystery 8");
    if (c === 13) ok((await page.textContent("#nextBtn")).includes("#15"), "next is mystery 15");
  }
  step = "after the finale";
  ok(await page.evaluate(() => Object.keys(__wm.PIECES).every(id => __wm.save.unlocked.includes(id))), "every piece is unlocked");
  ok((await page.textContent("#nextBtn")).includes("again"), "next becomes replay");
  await click("nextBtn");
  ok(await screen() === "journal" && await page.locator("#jList button").count() === 23, "every mystery can be replayed");
  ok(await page.locator("#jList > div").count() === 3, "the journal has a column per book");
  await click("jPlay2"); await click("goBtn");
  ok(await page.evaluate(() => __wm.CS.i === 2), "a replay opens");
  await click("leaveCase");

  step = "old save";
  // A save from before Book 2: seven solved, 17 pieces. It keeps everything and opens mystery 8.
  await page.evaluate(() => {
    const old = { solved: [true, true, true, true, true, true, true], unlocked: ["pine", "lamp", "snowman", "cottage", "xtree", "church", "bench", "pond", "sled", "bakery", "ginger", "station", "cane", "toyshop", "gazebo", "tower", "statue"],
      plots: Array(18).fill(null).map((_, i) => i === 4 ? "statue" : null), ease: 1.1, lights: true, right: 50, wrong: 3, catches: 2 };
    const r = JSON.parse(localStorage.getItem("weirdmas.test.players"));
    r.list.push({ id: "oldie", name: "Oldie" }); r.last = "oldie";
    localStorage.setItem("weirdmas.test.players", JSON.stringify(r));
    localStorage.setItem("weirdmas.test.v1.oldie", JSON.stringify(old));
  });
  await boot();
  ok(await page.evaluate(() => __wm.me.name === "Oldie" && __wm.save.solved.length === 23 && __wm.save.solved.filter(Boolean).length === 7 && __wm.save.plots[4] === "statue"), "an old save keeps its progress");
  await click("playBtn");
  ok((await page.textContent("#nextBtn")).includes("#8"), "an old save goes straight to mystery 8");
  await click("journalBtn");
  ok(await page.locator("#jList button").count() === 8, "the journal shows Book 1 and the first Book 2 mystery");
  await click("jBack");

  step = "pre-Book-3 save";
  // The shape of Dean's save before Book 3: both books solved, all 31 pieces, a full 18-plot village.
  const deanPlots = ["pine", "cottage", "xtree", "church", "bench", "pond", "pine", "sled", "bakery", "ginger", "station", "cane", "toyshop", "lamp", "gazebo", "tower", "statue", "icecastle"];
  const dean31 = ["pine", "lamp", "snowman", "cottage", "xtree", "church", "bench", "pond", "sled", "bakery", "ginger", "station", "cane", "toyshop", "gazebo", "tower", "statue",
    "postoffice", "present", "snowfort", "reindeer", "cocoa", "carousel", "clocktower", "bridge", "firehouse", "bells", "library", "fountain", "icecastle", "fireworks"];
  await page.evaluate(([plots, unlocked]) => {
    const old = { solved: Array(14).fill(true), unlocked, plots, ease: 1.2, lights: false, right: 400, wrong: 22, catches: 5 };
    const r = JSON.parse(localStorage.getItem("weirdmas.test.players"));
    r.list.push({ id: "dean2", name: "Detective" }); r.last = "dean2";
    localStorage.setItem("weirdmas.test.players", JSON.stringify(r));
    localStorage.setItem("weirdmas.test.v1.dean2", JSON.stringify(old));
  }, [deanPlots, dean31]);
  await boot();
  const got = await page.evaluate(() => ({ s: __wm.save, n: __wm.save.solved.filter(Boolean).length }));
  ok(got.s.plots.length === 36, "the village pads to 36 plots: " + got.s.plots.length);
  ok(JSON.stringify(got.s.plots.slice(0, 18)) === JSON.stringify(deanPlots), "all 18 placed pieces stay where they were");
  ok(got.s.plots.slice(18).every(p => p === null), "the new plots start empty");
  ok(got.s.unlocked.length === 31 && dean31.every(id => got.s.unlocked.includes(id)), "all 31 pieces stay unlocked");
  ok(got.n === 14 && got.s.solved.length === 23 && !got.s.solved[14], "14 solved, Book 3 waiting");
  ok(got.s.lights === false && got.s.right === 400 && got.s.ease === 1.2, "settings and counts kept");
  await click("playBtn");
  ok((await page.textContent("#nextBtn")).includes("#15"), "a pre-Book-3 save goes straight to mystery 15");
  ok(await page.isVisible("#pgNext") && !(await page.isVisible("#pgPrev")), "the Shack side shows More room ▶");
  await click("journalBtn");
  ok(await page.locator("#jList button").count() === 15, "the journal opens Book 3's first mystery");
  ok(!(await page.textContent("#jList > div:nth-child(3) h3")).includes("🔒"), "Book 3 is unlocked");
  await click("jBack");

  step = "second page of the lot";
  await click("pc_snowman");
  ok((await page.textContent("#vMsg")).includes("More room"), "a full Shack side points to the next page");
  await click("pgNext");
  ok(await page.evaluate(() => __wm.vPage) === 1, "▶ goes to the second page");
  ok(!(await page.isVisible("#plot0")) && await page.isVisible("#plot18"), "only the second page's plots are clickable");
  ok(await page.isVisible("#pgPrev") && !(await page.isVisible("#pgNext")), "the second page shows ◀");
  await click("plot20");
  ok(await page.evaluate(() => __wm.save.plots[20]) === "snowman", "a piece goes on the second page");
  await page.keyboard.press("ArrowLeft");
  ok(await page.evaluate(() => __wm.vPage) === 0, "the left arrow key goes back");
  await boot();
  ok(await page.evaluate(() => __wm.save.plots[20] === "snowman" && __wm.save.plots[16] === "statue" && __wm.save.plots.length === 36), "the second page is saved too");
  await click("playBtn");

  step = "who am I";
  await click("homeBtn"); await click("whoBtn");
  await page.fill("#plName", "Second"); await click("plAdd");
  ok(await page.evaluate(() => __wm.me.name === "Second" && __wm.save.solved.every(s => !s)), "a new player starts fresh");
  await click("whoBtn");
  const before = await page.locator(".plRow").count();
  await page.locator(".plRow").nth(1).locator("button").nth(1).click();
  await page.locator(".plRow").nth(1).locator("button").nth(1).click();
  ok(await page.locator(".plRow").count() === before - 1, "a player can be deleted");

  ok(!errors.length, "console errors:\n" + errors.join("\n"));
  console.log("fuzz: ok");
} catch (e) {
  console.error(e.message);
  if (errors.length) console.error(errors.join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close();
}
