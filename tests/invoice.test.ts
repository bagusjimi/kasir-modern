import { expect, test } from 'vitest';
import { invoiceNumber } from '../src/lib/invoice';

test.each([
	['Asia/Jakarta', '20251231', '230000005'],
	['Asia/Makassar', '20260101', '000000005'],
	['Asia/Jayapura', '20260101', '010000005']
])('nomor nota mengikuti pergantian tahun di %s', (zone, day, time) => {
	const instant = new Date('2025-12-31T16:00:00.005Z');
	expect(invoiceNumber(instant, 'B1', zone)).toBe(`INV/${day}/B1/${time}`);
});

test('cabang lama mengikuti jam perangkat', () => {
	expect(invoiceNumber(new Date(2026, 0, 1, 0, 5), 'B2')).toBe('INV/20260101/B2/000500000');
});
