const { test, expect } = require('./helpers');

const days = n => Array.from({ length: 24 }, (_, i) => (i < n ? 1 : 0));

test('every calendar day lies on the map piece that covers it, clear of the torn edges', async ({ game }) => {
  await game.open();
  const r = await game.eval(() => TM_DAYS.map(([x, y], i) => {
    const k = tmPieceOf(i);
    return { day: i + 1, ok: x > TM_EDGE[k] + 14 && x < TM_EDGE[k + 1] - 14 && y > TM_TOP + 14 && y < TM_BOT - 14 };
  }));
  expect(r).toHaveLength(24);
  expect(r.filter(d => !d.ok)).toEqual([]);
});

test('day spots are far enough apart to be told from each other', async ({ game }) => {
  await game.open();
  const min = await game.eval(() => Math.min(...TM_DAYS.flatMap((a, i) => TM_DAYS.slice(i + 1).map(b => Math.hypot(a[0] - b[0], a[1] - b[1])))));
  expect(min).toBeGreaterThan(30);
});

test('the Schatzkarte draws at every stage of the story, including the final reveal', async ({ game, page }) => {
  await game.open({ lvDone: days(0) });
  for (const n of [0, 6, 12, 18, 23, 24]) {
    await game.eval(done => { const d = window.__dino; d.save.lvDone = done; d.go('tmap'); }, days(n));
    await page.waitForTimeout(250);
  }
  // the last piece flies in and the three slide together
  await game.eval(done => { const d = window.__dino; d.save.lvDone = done; d.go('tmap'); tmapNew = 2; }, days(18));
  await page.waitForTimeout(2000);
  expect(await game.eval(() => window.__dino.buttons.map(b => b.label))).toContain('Weiter');
  await game.eval(() => { window.__dino.lowfx = true; });
  await page.waitForTimeout(250);
  expect(game.errors).toEqual([]);
});

test('beaten bosses keep their wounds at full size, also when the land is painted only once', async ({ game, page }) => {
  await game.open({ lvDone: days(24) });
  await game.eval(() => { window.__dino.lowfx = true; window.__dino.go('tmap'); });
  await page.waitForTimeout(250);
  const seen = await game.eval(() => Object.keys(TM_BOSS_AT).map(kind => woundSeen[kind + 'tm0']));
  expect(seen).toEqual([-1, -1, -1, -1]);
});

test('no "you are here" figure on a missing piece when the doors were played out of order', async ({ game, page }) => {
  await game.open({ lvDone: days(0).map((v, i) => (i === 11 ? 1 : 0)) });
  await game.eval(() => { window.heres = 0; const f = tmHere; tmHere = (...a) => { window.heres++; f(...a); }; window.__dino.go('tmap'); });
  await page.waitForTimeout(250);
  expect(await game.eval(() => window.heres)).toBe(0);
});

test('"you are here" follows the story and waits at the end of a piece until the next one is found', async ({ game }) => {
  await game.open();
  const at = done => game.eval(done => { window.__dino.save.lvDone = done; return tmHereDay(); }, done);
  expect(await at(days(0))).toBe(-1); // no piece yet
  expect(await at(days(6))).toBe(6);
  expect(await at(days(10))).toBe(8); // day 11 lies on the missing second piece
  expect(await at(days(16))).toBe(14);
  expect(await at(days(23))).toBe(23);
});

test('on the last day the figure does not hide the golden egg', async ({ game }) => {
  await game.open();
  const clear = await game.eval(() => { const [x, y] = TM_DAYS[23], [px, py] = TM_PERCH[23]; return y + py - 80 > 184 + 15; }); // top of the hopping riders is below the egg
  expect(clear).toBe(true);
});

test('leaving the map gives its canvases back', async ({ game, page }) => {
  await game.open({ lvDone: days(18) });
  await game.eval(() => window.__dino.go('tmap'));
  await page.waitForTimeout(250);
  expect(await game.eval(() => Object.keys(tmCache).length)).toBeGreaterThan(0);
  await game.eval(() => window.__dino.go('map'));
  expect(await game.eval(() => Object.keys(tmCache).length)).toBe(0);
  await game.eval(() => window.__dino.go('tmap'));
  await page.waitForTimeout(250);
  expect(game.errors).toEqual([]);
});

const labels = game => game.eval(() => window.__dino.buttons.map(b => b.label).filter(l => l && l.startsWith('tm:')).map(l => l.slice(3)));

test('everything on a found piece answers a tap, and a missing piece answers as its boss', async ({ game, page }) => {
  await game.open({ lvDone: days(6) });
  await game.eval(() => window.__dino.go('tmap'));
  await page.waitForTimeout(250);
  expect((await labels(game)).sort()).toEqual(['bones', 'crab', 'parrot', 'raptor', 'rex', 'slot1', 'slot2']);
  await page.mouse.click(230, 405); // the crab
  expect(await game.eval(() => tmPoke && tmPoke.word)).toBe('Schnapp!');
  await page.mouse.click(760, 230); // the silhouette on the third slot
  expect(await game.eval(() => tmPoke && tmPoke.word)).toBe('Kraaah!');
  await page.waitForTimeout(1400);
  expect(await game.eval(() => tmPoke)).toBe(null);
  expect(game.errors).toEqual([]);
});

test('each thing on the finished map can be reached by a tap at its centre', async ({ game, page }) => {
  await game.open({ lvDone: days(20) });
  await game.eval(() => window.__dino.go('tmap'));
  await page.waitForTimeout(250);
  const things = await game.eval(() => Object.entries(TM_THINGS).concat([['egg', TM_EGG]]).map(([id, t]) => [id, t.x, t.y, t.word]));
  for (const [id, x, y, word] of things) {
    await page.mouse.click(x, y);
    expect(await game.eval(() => tmPoke && tmPoke.word), id).toBe(word);
  }
  await page.mouse.click(480, 511); // "Zurück" still works
  expect(await game.eval(() => window.__dino.scene)).toBe('map');
  expect(game.errors).toEqual([]);
});
