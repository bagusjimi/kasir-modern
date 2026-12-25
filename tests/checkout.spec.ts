import { expect, test } from '@playwright/test';

test('pembayaran tunai offline memakai zona cabang dan hanya tercatat sekali', async ({ page, context }) => {
	await page.clock.setFixedTime(new Date('2026-02-28T16:00:00.007Z'));
	await page.goto('/', { waitUntil: 'domcontentloaded' });
	await page.evaluate(async () => {
		const { db } = await import('/src/lib/db/index.ts');
		await db.branches.put({ id: 'b', name: 'Bali', code: 'BL', timezone: 'Asia/Makassar' });
		await db.devices.put({ id: 'd', branch_id: 'b', name: 'Kasir' });
		await db.shifts.put({ id: 's', device_id: 'd', status: 'open', cashier_id: 'k',
			cashier_name: 'Kasir', branch_id: 'b', opened_at: new Date().toISOString() });
		await db.products.put({ id: 'p', name: 'Kopi Uji', branch_id: 'b', is_active: true,
			sku: 'kopi', price: 10000, cost_price: 5000, stock: 2, category: 'Minuman', unit: 'pcs' });
		localStorage.setItem('kasir_device_id', 'd');
		localStorage.setItem('kasir_session_branch_id', 'b');
	});
	await page.reload({ waitUntil: 'domcontentloaded' });
	await page.getByText('Kopi Uji', { exact: true }).click();
	await context.setOffline(true);
	await page.getByRole('button', { name: /Bayar/ }).click();
	await page.getByText('Uang Pas').click();
	await page.getByText('Konfirmasi Pembayaran').evaluate(button => {
		(button as HTMLElement).click();
		(button as HTMLElement).click();
	});
	await expect.poll(() => page.evaluate(async () => {
		const { db } = await import('/src/lib/db/index.ts');
		return [(await db.transactions.toArray()).map(t => t.invoice_no), (await db.products.get('p')).stock];
	})).toEqual([['INV/20260301/BL/000000007'], 1]);
});
