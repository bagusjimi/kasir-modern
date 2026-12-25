import type { Transaction } from '../../types/index.js';

export function saleBatch(d1: D1Database, tx: Transaction, now: string) {
	const statements: D1PreparedStatement[] = [];
	statements.push(
		d1.prepare(`
			INSERT INTO transactions (id, invoice_no, branch_id, branch_name, cashier_id, cashier_name, customer_name, subtotal, discount, tax, total, payment_method, amount_paid, change, status, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET
				status = excluded.status,
				updated_at = excluded.updated_at
		`).bind(
			tx.id, tx.invoice_no, tx.branch_id, tx.branch_name, tx.cashier_id,
			tx.cashier_name, tx.customer_name || '', tx.subtotal, tx.discount || 0,
			tx.tax || 0, tx.total, tx.payment_method, tx.amount_paid, tx.change || 0,
			tx.status || 'completed', tx.created_at || now, tx.updated_at || now
		)
	);
	if (tx.items && tx.items.length > 0) {
		for (const item of tx.items) {
			// Cek detail di dalam batch sebelum INSERT agar retry tidak mengurangi
			// stok lagi. Mutasi bisa sudah dikirim terpisah oleh perangkat.
			if (item.product_id) {
				statements.push(
					d1.prepare(`
						UPDATE products
						SET stock = stock - ?, version = version + 1, updated_at = ?
						WHERE id = ? AND NOT EXISTS (SELECT 1 FROM transaction_items WHERE id = ?)
					`).bind(item.quantity, now, item.product_id, item.id)
				);
				// Catat ledger stok keluar (audit)
				statements.push(
					d1.prepare(`
						INSERT INTO stock_movements (id, branch_id, product_id, quantity, type, reference_id, user_id, user_name, created_at, reason)
						VALUES (?, ?, ?, ?, 'sale', ?, ?, ?, ?,
							CASE WHEN (SELECT stock FROM products WHERE id = ?) < 0
								THEN 'Konflik stok offline: perlu rekonsiliasi' END)
						ON CONFLICT(id) DO UPDATE SET reason = excluded.reason
						WHERE excluded.reason IS NOT NULL
							AND NOT EXISTS (SELECT 1 FROM transaction_items WHERE id = ?)
					`).bind(
						`mv-sale-${item.id}`, tx.branch_id, item.product_id, -item.quantity,
						tx.id, tx.cashier_id, tx.cashier_name, tx.created_at || now, item.product_id, item.id
					)
				);
			}
			statements.push(
				d1.prepare(`
					INSERT INTO transaction_items (id, transaction_id, product_id, product_name, price, cost_price, quantity, subtotal, notes)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
					ON CONFLICT(id) DO NOTHING
				`).bind(
					item.id, tx.id, item.product_id, item.product_name,
					item.price, item.cost_price || 0, item.quantity, item.subtotal, item.notes || ''
				)
			);
		}
	}
	return { key: 'tx:' + tx.id, statements };
}
