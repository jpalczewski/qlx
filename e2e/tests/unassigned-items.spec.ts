import { test, expect } from '../fixtures/app';
import type { Page } from '@playwright/test';

const json = { 'Accept': 'application/json' };

async function createContainer(page: Page, baseURL: string, name: string): Promise<{ id: string }> {
  const res = await page.request.post(`${baseURL}/containers`, { headers: json, data: { name } });
  expect(res.status()).toBe(201);
  return res.json();
}

async function createUnassigned(page: Page, baseURL: string, name: string): Promise<{ id: string }> {
  const res = await page.request.post(`${baseURL}/items`, { headers: json, data: { name } });
  expect(res.status()).toBe(201);
  return res.json();
}

async function quickAdd(page: Page) {
  const posted = page.waitForResponse(r => r.url().endsWith('/items') && r.request().method() === 'POST');
  await page.keyboard.press('Enter');
  expect((await posted).ok()).toBe(true);
}

test.describe('Unassigned items', () => {
  test('add from the nav page, open the item and move it to a container', async ({ page, app }) => {
    const boxName = `Target Box ${Date.now()}`;
    const itemName = `Loose Cable ${Date.now()}`;
    const box = await createContainer(page, app.baseURL, boxName);

    await page.goto(app.baseURL);
    await page.locator('nav a[href="/unassigned"]').first().click();
    await expect(page.locator('h1')).toHaveText('Nieprzypisane');
    await expect(page).toHaveURL(/\/unassigned$/);

    await page.locator('.qe-input').click();
    await page.keyboard.type(`${itemName} x3`);
    await quickAdd(page);
    const row = page.locator('#item-list li', { hasText: itemName });
    await expect(row).toContainText('x3');

    await row.locator('a.item-item').click();
    await expect(page.locator('.item-view h1')).toHaveText(itemName);
    await expect(page.locator('.item-location')).toContainText('Nieprzypisane');
    await expect(page.locator('.item-back')).toHaveAttribute('href', '/unassigned');

    await page.locator('.item-footer-actions button', { hasText: 'Przenieś' }).first().click();
    await page.locator(`#move-picker .tree-node[data-id="${box.id}"] .tree-label`).click();
    const moved = page.waitForResponse(r => r.url().endsWith('/move') && r.request().method() === 'PATCH');
    await page.locator('#move-picker-confirm').click();
    expect((await moved).ok()).toBe(true);
    await expect(page.locator('.container-detail h2')).toHaveText(boxName);
    await expect(page.locator('#item-list')).toContainText(itemName);

    await page.goto(`${app.baseURL}/unassigned`);
    await expect(page.locator('.unassigned-view')).toBeVisible();
    await expect(page.locator('#item-list')).not.toContainText(itemName);
  });

  test('an @container token places the item there, not on the unassigned list', async ({ page, app }) => {
    const boxName = `TokenBox${Date.now()}`;
    const itemName = `Placed Cable ${Date.now()}`;
    const box = await createContainer(page, app.baseURL, boxName);

    await page.goto(`${app.baseURL}/unassigned`);
    await page.locator('.qe-input').click();
    await page.keyboard.type(`${itemName} @${boxName}`);
    await page.locator('.container-ac-option', { hasText: boxName }).first().click();
    await expect(page.locator('.qe-token--container')).toContainText(boxName);
    await quickAdd(page);

    await expect(page.locator('#toast-container')).toContainText('Przedmiot dodany do kontenera');
    await expect(page.locator('#item-list')).not.toContainText(itemName);
    const res = await page.request.get(`${app.baseURL}/containers/${box.id}/items`, { headers: json });
    expect((await res.json()).items.map((i: { name: string }) => i.name)).toContain(itemName);
  });

  test('home search opens an unassigned item directly', async ({ page, app }) => {
    const itemName = `Searchable Loose ${Date.now()}`;
    const item = await createUnassigned(page, app.baseURL, itemName);

    await page.goto(app.baseURL);
    await page.locator('#home-search').fill(itemName);
    const hit = page.locator('.home-result', { hasText: itemName });
    await expect(hit).toContainText('Nieprzypisane');
    await hit.locator('a').click();
    await expect(page.locator('.item-view h1')).toHaveText(itemName);
    await expect(page).toHaveURL(new RegExp(`/items/${item.id}$`));
  });

  test('deleting an unassigned item returns to the unassigned list', async ({ page, app }) => {
    const itemName = `Disposable ${Date.now()}`;
    const item = await createUnassigned(page, app.baseURL, itemName);

    await page.goto(`${app.baseURL}/items/${item.id}`);
    page.on('dialog', d => d.accept());
    await page.locator('.item-footer .btn-action-danger').click();
    await expect(page.locator('.unassigned-view')).toBeVisible();
    expect((await page.request.get(`${app.baseURL}/items/${item.id}`, { headers: json })).status()).toBe(404);
  });

  test('a label preview renders for an unassigned item', async ({ page, app }) => {
    const item = await createUnassigned(page, app.baseURL, `Previewed ${Date.now()}`);
    for (const query of ['template=simple', 'template=pair&width=696']) {
      const res = await page.request.get(`${app.baseURL}/items/${item.id}/preview?${query}`);
      expect(res.status(), query).toBe(200);
      expect(res.headers()['content-type']).toContain('image/png');
    }
  });

  test('quick entry placeholders follow the page language', async ({ page, app }) => {
    const box = await createContainer(page, app.baseURL, `Language Box ${Date.now()}`);
    await page.context().addCookies([{ name: 'lang', value: 'en', domain: '127.0.0.1', path: '/' }]);

    await page.goto(`${app.baseURL}/unassigned`);
    await expect(page.locator('.qe-input')).toHaveAttribute('data-placeholder', /^New item/);

    const translations = page.waitForResponse(r => r.url().endsWith('/i18n/en'));
    await page.goto(`${app.baseURL}/containers/${box.id}`);
    await (await translations).finished();
    const input = page.locator('.qe-input');
    await expect(input).toHaveAttribute('data-placeholder', /^New item/);
    await page.locator('.qe-type-toggle').click();
    await expect(input).toHaveAttribute('data-placeholder', /^New container/);
    await page.locator('.qe-type-toggle').click();
    await expect(input).toHaveAttribute('data-placeholder', /^New item/);
  });
});
