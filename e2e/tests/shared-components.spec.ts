import { test, expect } from '../fixtures/app';
import type { APIRequestContext, Page } from '@playwright/test';

const headers = { 'Accept': 'application/json' };

async function create(request: APIRequestContext, url: string, data: object): Promise<{ id: string }> {
  const res = await request.post(url, { headers, data });
  expect(res.ok()).toBe(true);
  return res.json();
}

/** One page of every kind, filled with enough data to show its components. */
async function seed(request: APIRequestContext, baseURL: string): Promise<string[]> {
  const mark = `Shc${Date.now()}`;
  const box = await create(request, `${baseURL}/containers`, { name: `${mark} Box`, description: 'Top shelf' });
  await create(request, `${baseURL}/containers`, { name: `${mark} Inner`, parent_id: box.id });
  const item = await create(request, `${baseURL}/items`, { name: `${mark} Cable`, description: 'Black', container_id: box.id, quantity: 3 });
  const tag = await create(request, `${baseURL}/tags`, { name: `${mark}wires` });
  await create(request, `${baseURL}/items/${item.id}/tags`, { tag_id: tag.id });
  await create(request, `${baseURL}/printers`, { name: `${mark} Printer`, encoder: 'brother-ql', model: 'QL-700', transport: 'remote', address: 'http://127.0.0.1:1' });
  return ['/', '/containers', `/containers/${box.id}`, `/containers/${box.id}/edit`, '/unassigned', `/items/${item.id}`,
    `/items/${item.id}/edit`, '/tags', `/tags/${tag.id}`, `/search?q=${mark}`, '/stats', '/settings', '/templates',
    '/templates/new', '/printers', '/quick-print'];
}

/** Visible text whose contrast with what is behind it is below WCAG AA. */
function lowContrast(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const rgba = (c: string) => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = c;
      canvas.fillRect(0, 0, 1, 1);
      const d = canvas.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2], d[3] / 255];
    };
    const over = (top: number[], under: number[]) =>
      [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
    const lum = (c: number[]) => {
      const [r, g, b] = c.slice(0, 3).map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const background = (el: Element | null): number[] => {
      if (!el) return [255, 255, 255, 1];
      const own = rgba(getComputedStyle(el).backgroundColor);
      return own[3] === 1 ? own : over(own, background(el.parentElement));
    };
    const bad = new Set<string>();
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      const text = [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent!.trim()).join('');
      if (!text || !el.checkVisibility() || el.closest('script, style, option, .canvas-container')) continue;
      const style = getComputedStyle(el);
      const bg = background(el);
      const a = lum(over(rgba(style.color), bg));
      const b = lum(bg);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5)) bad.add(`${location.pathname} .${el.className} "${text.slice(0, 30)}" ${ratio.toFixed(2)}`);
    }
    return [...bad];
  });
}

test.describe('Shared components', () => {
  test('text is readable and buttons and fields look the same on every page', async ({ page, app, request }) => {
    // Colors are read right after load, so they must not be mid-transition.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const unreadable: string[] = [];
    const buttons = new Set<string>();
    const fields = new Set<string>();
    for (const path of await seed(request, app.baseURL)) {
      await page.goto(`${app.baseURL}${path}`);
      unreadable.push(...await lowContrast(page));
      const look = (selector: string, sizes: boolean) => page.locator(selector).evaluateAll((els, withSize) => els.map(el => {
        const s = getComputedStyle(el);
        return [el.classList.contains('btn-small') ? 'small' : 'regular', s.borderRadius, s.fontWeight,
          withSize ? `${s.fontSize} ${s.minHeight}` : `${s.backgroundColor} ${s.borderColor}`].join(' ');
      }), sizes);
      (await look('#content .btn:visible', true)).forEach(v => buttons.add(v));
      (await look('#content .form-group :is(select, input[type="text"]:not(.tag-ac-input), input[type="number"]):visible', false)).forEach(v => fields.add(v));
      const plain = page.locator('#content button[type="submit"]:not(.btn, .quick-entry-submit):visible');
      expect(await plain.count(), `unstyled submit button on ${path}`).toBe(0);
    }
    expect(unreadable).toEqual([]);
    expect([...buttons].sort()).toHaveLength(2);
    expect([...fields]).toHaveLength(1);
  });

  test('list rows look the same for things, printers and templates', async ({ page, app, request }) => {
    const paths = await seed(request, app.baseURL);
    await create(request, `${app.baseURL}/templates`, { name: 'Row template', target: 'universal', width_mm: 50, height_mm: 30, elements: '[]' });
    const looks = new Set<string>();
    for (const path of [paths[2], '/printers', '/templates', paths[9]]) {
      await page.goto(`${app.baseURL}${path}`);
      const rows = page.locator(':is(.container-list, .item-list) > li:not(.empty-state)');
      expect(await rows.count(), path).toBeGreaterThan(0);
      (await rows.evaluateAll(els => els.map(el => {
        const s = getComputedStyle(el);
        const name = el.querySelector('.name')!;
        const n = getComputedStyle(name);
        return [s.backgroundColor, s.borderColor, s.borderRadius, n.fontSize, n.fontWeight,
          Math.round(name.getBoundingClientRect().left - el.getBoundingClientRect().left)].join(' ');
      }))).forEach(v => looks.add(v));
    }
    expect([...looks]).toHaveLength(1);
  });

  test('pages fit a phone screen', async ({ page, app, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of await seed(request, app.baseURL)) {
      if (path === '/templates/new') continue; // the designer is a desktop tool
      await page.goto(`${app.baseURL}${path}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(390);
    }
  });

  test('a focused field and button show a visible ring', async ({ page, app }) => {
    await page.goto(`${app.baseURL}/quick-print`);
    await page.locator('#global-search').focus();
    await expect(page.locator('#global-search')).toHaveCSS('outline-style', 'solid');
    await page.goto(`${app.baseURL}/settings`);
    await page.locator('.lang-option').first().focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('.lang-option').nth(1)).toHaveCSS('outline-style', 'solid');
  });
});
