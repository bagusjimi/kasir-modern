import type { Purchase } from '../../types/index.js';

export function purchaseBatch(d1: D1Database, po: Purchase, now: string) {
	const statements: D1PreparedStatement[] = [];
	statements.push(
		d1.prepare(`
			INSERT INTO purchases (id, branch_id, branch_name, supplier_name, supplier_phone, total, note, user_id, user_name, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO NOTHING
		`).bind(
			po.id, po.branch_id, po.branch_name || '', po.supplier_name,
			po.supplier_phone || '', Number(po.total) || 0, po.note || '',
			po.user_id, po.user_name, po.created_at || now, now
		)
	);
	for (const it of po.items || []) {
		statements.push(
			d1.prepare(`
				INSERT INTO purchase_items (id, purchase_id, product_id, product_name, quantity, cost_price, subtotal)
				VALUES (?, ?, ?, ?, ?, ?, ?)
				ON CONFLICT(id) DO NOTHING
			`).bind(
				it.id, po.id, it.product_id, it.product_name,
				it.quantity, it.cost_price, it.subtotal
			)
		);
	}
	return { key: 'po:' + po.id, statements };
}
