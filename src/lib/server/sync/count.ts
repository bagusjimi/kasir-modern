import type { StockCount } from '../../types/index.js';

export function countBatch(d1: D1Database, sc: StockCount, now: string) {
	const statements: D1PreparedStatement[] = [];
	statements.push(
		d1.prepare(`
			INSERT INTO stock_counts (id, branch_id, branch_name, note, user_id, user_name, total_difference_qty, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO NOTHING
		`).bind(
			sc.id, sc.branch_id, sc.branch_name || '', sc.note || '',
			sc.user_id, sc.user_name, Number(sc.total_difference_qty) || 0,
			sc.created_at || now
		)
	);
	for (const it of sc.items || []) {
		statements.push(
			d1.prepare(`
				INSERT INTO stock_count_items (id, stock_count_id, product_id, product_name, system_qty, counted_qty, difference)
				VALUES (?, ?, ?, ?, ?, ?, ?)
				ON CONFLICT(id) DO NOTHING
			`).bind(
				it.id, sc.id, it.product_id, it.product_name,
				it.system_qty, it.counted_qty, it.difference
			)
		);
	}
	return { key: 'sc:' + sc.id, statements };
}
