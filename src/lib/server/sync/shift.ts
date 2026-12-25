import type { Shift } from '../../types/index.js';

export function shiftBatch(d1: D1Database, sh: Shift, now: string) {
	const statements: D1PreparedStatement[] = [];
	statements.push(
		d1.prepare(`
			INSERT INTO shifts (id, branch_id, branch_name, device_id, device_name, cashier_id, cashier_name, opening_cash, opened_at, closed_at, closing_cash, expected_cash, cash_difference, total_sales, cash_sales, non_cash_sales, total_transactions, voided_count, refunded_count, status, note, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET
				closed_at = excluded.closed_at,
				closing_cash = excluded.closing_cash,
				expected_cash = excluded.expected_cash,
				cash_difference = excluded.cash_difference,
				total_sales = excluded.total_sales,
				cash_sales = excluded.cash_sales,
				non_cash_sales = excluded.non_cash_sales,
				total_transactions = excluded.total_transactions,
				voided_count = excluded.voided_count,
				refunded_count = excluded.refunded_count,
				status = excluded.status,
				note = excluded.note,
				updated_at = excluded.updated_at
		`).bind(
			sh.id, sh.branch_id, sh.branch_name || '', sh.device_id || null, sh.device_name || null,
			sh.cashier_id, sh.cashier_name,
			Number(sh.opening_cash) || 0, sh.opened_at, sh.closed_at || null,
			sh.closing_cash ?? null, sh.expected_cash ?? null, sh.cash_difference ?? null,
			sh.total_sales ?? null, sh.cash_sales ?? null, sh.non_cash_sales ?? null,
			sh.total_transactions ?? null, sh.voided_count ?? null, sh.refunded_count ?? null,
			sh.status || 'open', sh.note || '', now
		)
	);
	return { key: 'shift:' + sh.id, statements };
}
