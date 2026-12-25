import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { saleBatch } from '../src/lib/server/sync/sale';

test('pengiriman ulang tidak menggandakan penjualan atau pengurangan stok', () => {
	const db = new DatabaseSync(':memory:');
	db.exec(readFileSync('schema.sql', 'utf8'));
	db.exec(`INSERT INTO products (id, sku, name, category, price, cost_price, stock, created_at, updated_at)
		VALUES ('p', 'K', 'Kopi', 'Minuman', 10, 5, 1, 'now', 'now')`);
	const adapter = {
		prepare(sql: string) {
			return { bind: (...args: string[]) => () => db.prepare(sql).run(...args) };
		}
	};
	const tx = {
		id: 't', invoice_no: 'INV1', branch_id: 'b', branch_name: 'Bali', cashier_id: 'k',
		cashier_name: 'Kasir', subtotal: 20, total: 20, payment_method: 'cash', amount_paid: 20,
		items: [{ id: 'i', product_id: 'p', product_name: 'Kopi', price: 10, quantity: 2, subtotal: 20 }]
	};
	const batch = saleBatch(adapter as unknown as D1Database, tx as Parameters<typeof saleBatch>[1], 'now');
	expect(batch.key).toBe('tx:t');
	for (let i = 0; i < 2; i++) {
		db.exec('BEGIN');
		for (const run of batch.statements as unknown as (() => void)[]) run();
		db.exec('COMMIT');
	}
	expect(db.prepare("SELECT stock FROM products WHERE id='p'").get()?.stock).toBe(-1);
	expect(db.prepare("SELECT reason FROM stock_movements WHERE reference_id='t'").all())
		.toEqual([{ reason: expect.stringContaining('Konflik stok') }]);
	db.close();
});
