import type { StockTransfer } from '../../types/index.js';

export function transferBatch(d1: D1Database, trf: StockTransfer, now: string) {
	const statements: D1PreparedStatement[] = [];
	statements.push(
		d1.prepare(`
			INSERT INTO stock_transfers (id, transfer_no, from_branch_id, from_branch_name, to_branch_id, to_branch_name, status, notes, user_id, user_name, received_by, received_by_name, received_at, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET
				status = excluded.status,
				notes = excluded.notes,
				received_by = excluded.received_by,
				received_by_name = excluded.received_by_name,
				received_at = excluded.received_at,
				updated_at = excluded.updated_at
		`).bind(
			trf.id, trf.transfer_no, trf.from_branch_id, trf.from_branch_name || '',
			trf.to_branch_id, trf.to_branch_name || '', trf.status || 'dikirim',
			trf.notes || '', trf.user_id, trf.user_name,
			trf.received_by || null, trf.received_by_name || null, trf.received_at || null,
			trf.created_at || now, trf.updated_at || now
		)
	);
	for (const it of trf.items || []) {
		statements.push(
			d1.prepare(`
				INSERT INTO stock_transfer_items (id, transfer_id, product_id, product_name, sku, quantity, quantity_received, created_at, price, cost_price, category, unit, min_stock)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				ON CONFLICT(id) DO UPDATE SET
					quantity = excluded.quantity,
					quantity_received = excluded.quantity_received,
					price = excluded.price,
					cost_price = excluded.cost_price,
					category = excluded.category,
					unit = excluded.unit,
					min_stock = excluded.min_stock
				`).bind(
				it.id, trf.id, it.product_id, it.product_name,
				it.sku || '', Number(it.quantity) || 0,
				Number(it.quantity_received) || 0, it.created_at || trf.created_at || now,
				Number(it.price) || 0, Number(it.cost_price) || 0,
				it.category || '', it.unit || '', Number(it.min_stock) || 0
			)
		);
	}
	return { key: 'trf:' + trf.id, statements };
}
