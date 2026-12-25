export const branchZones = {
	'Asia/Jakarta': 'WIB',
	'Asia/Makassar': 'WITA',
	'Asia/Jayapura': 'WIT'
};

export function invoiceNumber(date: Date, code: string, zone?: string | null) {
	const formatter = new Intl.DateTimeFormat('en-GB', {
		timeZone: zone && Object.hasOwn(branchZones, zone) ? zone : undefined,
		year: 'numeric', month: '2-digit', day: '2-digit',
		hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
	});
	const p = Object.fromEntries(formatter.formatToParts(date).map(part => [part.type, part.value]));
	const ms = String(date.getMilliseconds()).padStart(3, '0');
	return `INV/${p.year}${p.month}${p.day}/${code}/${p.hour}${p.minute}${p.second}${ms}`;
}
