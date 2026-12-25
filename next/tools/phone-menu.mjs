// node next/tools/phone-menu.mjs (same setup as drive.mjs). Use a fresh browser save.
import assert from 'node:assert/strict';
import { openGame } from './page.mjs';

const game = await openGame('/roam/', { width: 750, height: 343, phone: true });
const { page } = game;
try {
  const touch = await page.context().newCDPSession(page);
  const tap = name => page.locator('.rows button').filter({ hasText: name }).first().tap();
  const menu = page.locator('#menu');
  await tap('Career');
  await page.evaluate(() => document.fonts.ready);
  assert.match(await game.menu(), /Pick your first car/);
  assert.ok(await menu.evaluate(m => [...m.querySelectorAll('.rows button')].every(b => {
    const r = b.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && r.height >= 44;
  })), 'starter choices must fit the landscape screen');
  await tap('Kaze');
  await tap('Take it');
  await tap('Events');
  for (const [width, height] of [[750, 343], [390, 844], [568, 320], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await menu.evaluate(m => { m.scrollTop = 0; });
    assert.ok(await menu.evaluate(m => {
      const rows = m.querySelector('.rows');
      return m.scrollWidth <= m.clientWidth && rows.scrollHeight <= rows.clientHeight;
    }), 'no horizontal overflow or nested list scrolling');
    // Drag from outside the button column in landscape.
    for (let i = 0; i <= 6; i++) {
      await touch.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart',
        touchPoints: [{ x: width * .75, y: height * (.8 - i * .09) }] });
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction(() => document.querySelector('#menu').scrollTop > 40, null, { polling: 100 });
    assert.match(await game.menu(), /^Events/);
  }
  assert.deepEqual(game.errors, []);
  console.log('Phone Career menus passed');
} finally { await game.close(); }
