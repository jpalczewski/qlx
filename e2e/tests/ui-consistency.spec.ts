import { test, expect } from '../fixtures/app';
import type { APIRequestContext, Page } from '@playwright/test';

const json = { 'Accept': 'application/json' };

async function create(request: APIRequestContext, url: string, data: object): Promise<{ id: string }> {
  const res = await request.post(url, { headers: json, data });
  expect(res.ok()).toBe(true);
  return res.json();
}

async function seed(request: APIRequestContext, baseURL: string) {
  const mark = `Uic${Date.now()}`;
  const shelf = await create(request, `${baseURL}/containers`, { name: `${mark} Shelf` });
  const box = await create(request, `${baseURL}/containers`, { name: `${mark} Box`, parent_id: shelf.id });
  const item = await create(request, `${baseURL}/items`, { name: `${mark} Cable`, container_id: box.id, quantity: 1 });
  const parent = await create(request, `${baseURL}/tags`, { name: `${mark}electronics` });
  const tag = await create(request, `${baseURL}/tags`, { name: `${mark}wires`, parent_id: parent.id });
  await create(request, `${baseURL}/items/${item.id}/tags`, { tag_id: tag.id });
  return { mark, shelf, box, item, tag };
}

async function search(page: Page, text: string) {
  const done = page.waitForResponse(r => new URL(r.url()).pathname === '/search');
  await page.fill('#global-search', text);
  await done;
}

test.describe('Layout', () => {
  test('content has the same position and width on every page', async ({ page, app }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const boxes = new Set<string>();
    for (const path of ['/', '/containers', '/unassigned', '/tags', '/stats', '/settings', '/templates', '/printers', '/quick-print', '/search?q=x']) {
      await page.goto(`${app.baseURL}${path}`);
      const b = await page.locator('#content').boundingBox();
      boxes.add(`${b!.x}/${b!.width}`);
    }
    expect([...boxes]).toHaveLength(1);
  });

  test('breadcrumb scrolls away instead of covering the top menu', async ({ page, app, request }) => {
    const { box } = await seed(request, app.baseURL);
    await page.setViewportSize({ width: 1440, height: 400 });
    await page.goto(`${app.baseURL}/containers/${box.id}`);
    await page.evaluate(() => {
      document.getElementById('content')!.style.minHeight = '2000px';
      window.scrollTo(0, 600);
    });
    await expect(page.locator('.breadcrumb')).not.toBeInViewport();
    await expect(page.locator('body > nav')).toBeInViewport();
  });

  test('parent and child tag names do not overlap in list rows', async ({ page, app, request }) => {
    const { box, item } = await seed(request, app.baseURL);
    await page.goto(`${app.baseURL}/containers/${box.id}`);
    const chip = page.locator(`#tag-chips-${item.id} .tag-chip`);
    const overlap = await chip.evaluate(el => {
      const textRight = (n: Element) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect(); };
      return textRight(el.querySelector('.tag-parent')!).right - textRight(el.querySelector('.tag-name')!).left;
    });
    expect(overlap).toBeLessThanOrEqual(0);
  });
});

test.describe('Top menu', () => {
  test('marks the current section, also after in-page navigation', async ({ page, app, request }) => {
    const { item } = await seed(request, app.baseURL);
    const current = page.locator('body > nav a[aria-current]');

    await page.goto(`${app.baseURL}/stats`);
    await expect(current).toHaveText(['Statystyki']);
    await page.click('body > nav a[href="/tags"]');
    await expect(current).toHaveText(['Tagi']);
    await page.goto(`${app.baseURL}/items/${item.id}`);
    await expect(current).toHaveText(['Segregatory']);
  });

  test('back and forward show the page that matches the address', async ({ page, app }) => {
    await page.goto(`${app.baseURL}/stats`);
    await page.click('body > nav a[href="/tags"]');
    await expect(page.locator('#content h1')).toHaveText('Tagi');
    await page.goBack();
    await expect(page.locator('#content h1')).toHaveText('Statystyki');
    await page.goForward();
    await expect(page.locator('#content h1')).toHaveText('Tagi');
  });
});

test.describe('Global search', () => {
  test('results say where things are and link tags to their page', async ({ page, app, request }) => {
    const { mark, tag } = await seed(request, app.baseURL);
    await page.goto(`${app.baseURL}/search?q=${mark}`);

    await expect(page.locator('#global-search')).toHaveValue(mark);
    await expect(page.locator('.item-list .row-path')).toHaveText(`${mark} Shelf / ${mark} Box`);
    await expect(page.locator('.container-list .row-path')).toHaveText([`${mark} Shelf`]);

    await page.click(`.tag-pill[href="/tags/${tag.id}"]`);
    await expect(page.locator('.tag-detail-view h1')).toHaveText(`${mark}wires`);
  });

  test('an item without a container is shown as unassigned', async ({ page, app, request }) => {
    const name = `Loose${Date.now()}`;
    await create(request, `${app.baseURL}/items`, { name, quantity: 1 });
    await page.goto(`${app.baseURL}/search?q=${name}`);
    await expect(page.locator('.item-list .row-path')).toHaveText('Nieprzypisane');
  });

  test('clearing the box returns to the page the search started from', async ({ page, app, request }) => {
    const { mark, box } = await seed(request, app.baseURL);
    await page.goto(`${app.baseURL}/containers/${box.id}`);

    await search(page, mark.slice(0, 5));
    await search(page, mark);
    await expect(page).toHaveURL(`${app.baseURL}/search?q=${mark}`);

    await page.fill('#global-search', '');
    await expect(page).toHaveURL(`${app.baseURL}/containers/${box.id}`);
    await expect(page.locator('.container-detail h2')).toHaveText(`${mark} Box`);
    await expect(page.locator('#global-search')).toBeFocused();
  });

  test('back leaves a search in one step and returns to it from a result', async ({ page, app, request }) => {
    const { mark, box, item } = await seed(request, app.baseURL);
    await page.goto(`${app.baseURL}/containers/${box.id}`);
    await search(page, mark.slice(0, 5));
    await search(page, mark);

    await page.click(`.item-list a[href="/items/${item.id}"]`);
    await expect(page).toHaveURL(`${app.baseURL}/items/${item.id}`);
    await expect(page.locator('#global-search')).toHaveValue('');

    await page.goBack();
    await expect(page.locator('#content h1')).toContainText(mark);
    await expect(page.locator('#global-search')).toHaveValue(mark);
    await page.goBack();
    await expect(page.locator('.container-detail h2')).toHaveText(`${mark} Box`);
  });

  test('clearing a search opened by address goes home', async ({ page, app }) => {
    await page.goto(`${app.baseURL}/search?q=zzznothing`);
    await expect(page.locator('.empty-state')).toContainText('zzznothing');
    await page.fill('#global-search', '');
    await expect(page.locator('.home-view')).toBeVisible();
    await expect(page).toHaveURL(`${app.baseURL}/`);
  });

  test('an empty query asks for input', async ({ page, app }) => {
    await page.goto(`${app.baseURL}/search?q=`);
    await expect(page.locator('.empty-state')).toHaveText('Wpisz, czego szukasz.');
  });
});

test.describe('Polish labels', () => {
  test('edit form and note actions are translated', async ({ page, app, request }) => {
    const { mark, box } = await seed(request, app.baseURL);
    await page.goto(`${app.baseURL}/containers/${box.id}/edit`);
    await expect(page.locator('.color-swatch').first()).toHaveAttribute('title', 'Czerwony');
    await expect(page.locator('.icon-picker-category-header').first()).toHaveText('Narzędzia');

    await create(request, `${app.baseURL}/notes`, { container_id: box.id, title: `${mark} note`, content: '' });
    await page.goto(`${app.baseURL}/containers/${box.id}`);
    await page.click('.tab-btn[data-tab="notes"]');
    await expect(page.locator('.note-card [hx-delete]')).toHaveAttribute('hx-confirm', 'Usunąć tę notatkę?');
  });
});
