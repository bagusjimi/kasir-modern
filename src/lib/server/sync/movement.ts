import type { StockMovement } from '../../types/index.js';

export function movementBatch(d1: D1Database, mv: StockMovement, now: string) {
	const statements: D1PreparedStatement[] = [];
	statements.push(
		d1.prepare(`
			INSERT INTO stock_movements (id, branch_id, product_id, quantity, type, reference_id, reason, user_id, user_name, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO NOTHING
		`).bind(
			mv.id, mv.branch_id, mv.product_id, mv.quantity, mv.type,
			mv.reference_id || '', mv.reason || '', mv.user_id, mv.user_name,
			mv.created_at || now
		)
	);
	return { key: 'mv:' + mv.id, statements };
}
