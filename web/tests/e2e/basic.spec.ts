import { test, expect } from '@playwright/test';

test.describe('Landing -> Auth flow smoke', () => {
  test('should load landing and navigate to login', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(/Swipe\. Submit\. Celebrate\./i)).toBeVisible();
    await page.getByRole('link', { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/auth\/login/);
  });
});
