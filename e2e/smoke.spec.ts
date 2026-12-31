import { expect, test } from '@playwright/test';

test.describe('WazzimaGiygg Acadêmico smoke suite', () => {
  test('health endpoint returns ok with Helmet security headers', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.ok()).toBeTruthy();
    expect(await res.json()).toEqual({ ok: true });

    const headers = res.headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
    expect(headers['permissions-policy']).toContain('camera=()');
    expect(headers['x-powered-by']).toBeUndefined();
  });

  test('admin error reports endpoint rejects unauthenticated requests', async ({ request }) => {
    const res = await request.get('/api/admin/error-reports');
    expect(res.status()).toBe(401);
  });

  test('PWA web manifest is served with icons and standalone display', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.ok()).toBeTruthy();
    const manifest = (await res.json()) as {
      name: string;
      display: string;
      icons: { src: string; sizes: string }[];
    };
    expect(manifest.name).toContain('WazzimaGiygg');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  });

  test('home page renders search and public reported articles option', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/WazzimaGiygg Acadêmico/i);
    await expect(page.getByText(/Listar todos os artigos reportados/i).first()).toBeVisible();
  });

  test('admin route shows authorization gate when signed out', async ({ page }) => {
    await page.goto('/?page=admin');
    await expect(page.getByText(/Entrar como Administrador/i)).toBeVisible();
  });
});
