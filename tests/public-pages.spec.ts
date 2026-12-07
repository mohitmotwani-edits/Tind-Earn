import { test, expect } from '@playwright/test';

test('public pages load, private workspaces require authentication, and mobile navigation fits', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const route of ['/', '/login', '/register', '/demo', '/about', '/terms', '/privacy']) {
    const response = await page.goto(route);
    expect(response?.status(), route).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page).toHaveTitle(/TindEarn/);
  }
  for (const role of ['student','business','admin']) {
    await page.goto('/' + role + '/dashboard');
    await expect(page).toHaveURL(/\/login/);
  }
  const missing = await page.goto('/this-page-does-not-exist');
  expect(missing?.status()).toBe(404);
  for (const role of ['Student','Business','Admin']) {
    await page.goto('/demo');
    await page.getByRole('button', { name: `${role} demo`, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${role.toLowerCase()}/dashboard`));
    await expect(page.locator('h1')).toBeVisible();
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page).toHaveURL(/\/login/);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('h1')).toBeVisible();
  const widths = await page.evaluate(() => ({ viewport: innerWidth, content: document.documentElement.scrollWidth }));
  expect(widths.content).toBeLessThanOrEqual(widths.viewport + 2);
  expect(errors).toEqual([]);
});
