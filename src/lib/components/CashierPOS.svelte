<script lang="ts">
	import { invoiceNumber } from '../invoice.js';
	import { liveQuery } from 'dexie';
	import { onMount } from 'svelte';
	import { db } from '../db/index.js';
	import { authState } from '../stores/auth.svelte.js';
	import { cartStore } from '../stores/cart.svelte.js';
	import { syncEngine } from '../sync/index.js';
	import { getOpenShiftForDevice } from '../shift/index.js';
	import type { Product, Category, Transaction, TransactionItem, PaymentMethod, TaxSettings, PaymentSettings, Shift } from '../types/index.js';
	import ReceiptModal from './ReceiptModal.svelte';
	import {
		Plus,
		Minus,
		Trash2,
		CreditCard,
		Banknote,
		QrCode,
		CheckCircle,
		AlertCircle,
		ShoppingBag,
		ArrowRight,
		Clock,
		Barcode
	} from 'lucide-svelte';

	let products = $state<Product[]>([]);
	let categories = $state<Category[]>([]);
	let selectedCategory = $state<string>('all');
	let searchQuery = $state<string>('');

	// Scan barcode / SKU ke keranjang (alat pemindai tipe keyboard wedge mengetik lalu Enter)
	let scanFeedback = $state<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null);
	let scanSuggestions = $state<Product[]>([]);
	let activeSuggestion = $state<number>(-1);
	let scanInput: HTMLInputElement | undefined = $state();
	let scanTimeout: ReturnType<typeof setTimeout> | undefined;

	// Keranjang tersimpan di cartStore (persisten antar menu & muat ulang halaman)
	let taxSettings = $state<TaxSettings>({
		enabled: true,
		rate: 11,
		name: 'PPN'
	});

	// Pengaturan metode pembayaran non-tunai (dikendalikan admin pusat)
	let paymentSettings = $state<PaymentSettings | null>(null);
	let qrisEnabled = $derived(paymentSettings?.qris?.enabled === true);
	let transferEnabled = $derived(paymentSettings?.transfer?.enabled === true);

	let taxRate = $derived(taxSettings.enabled ? taxSettings.rate / 100 : 0);
	let taxLabel = $derived(
		taxSettings.enabled && taxSettings.rate > 0
			? `${taxSettings.name} (${taxSettings.rate}%)`
			: 'Bebas Pajak (0%)'
	);

	// Modal Pembayaran
	let isPaymentModalOpen = $state<boolean>(false);
	let paymentMethod = $state<PaymentMethod>('cash');
	let amountPaid = $state<number>(0);
	let customerName = $state<string>('');
	let paymentError = $state<string | null>(null);

	// Modal Struk Setelah Transaksi Sukses
	let completedTransaction = $state<Transaction | null>(null);

	// Shift kasir aktif (transaksi hanya bisa diproses saat shift terbuka)
	let openShift = $state<Shift | null>(null);

	onMount(async () => {
		cartStore.init(authState.branch?.id || authState.user?.branch_id || 'all');
		await loadProductsAndCategories();
		await loadTaxSettings();
		await loadPaymentSettings();
		await loadOpenShift();
		scanInput?.focus();
	});

	// Muat ulang pengaturan pajak & pembayaran setiap kali sinkronisasi selesai,
	// agar perubahan dari sisi admin ikut diterapkan di perangkat kasir.
	$effect(() => {
		if (syncEngine.lastSyncedAt) {
			loadTaxSettings();
			loadPaymentSettings();
		}
	});

	async function loadOpenShift() {
		// Shift terikat perangkat/toko; identitas operator diambil dari shift itu.
		openShift = (await getOpenShiftForDevice(authState.device?.id || '')) || null;
	}

	async function loadTaxSettings() {
		try {
			const setting = await db.app_settings.get('tax_settings');
			if (setting && setting.value) {
				taxSettings = setting.value as TaxSettings;
			}
		} catch (e) {
			console.warn('Gagal memuat pengaturan pajak di kasir:', e);
		}
	}

	async function loadPaymentSettings() {
		try {
			const setting = await db.app_settings.get('payment_settings');
			if (setting && setting.value) {
				paymentSettings = setting.value as PaymentSettings;
				// Metode yang dinonaktifkan admin tidak boleh terpilih saat modal dibuka
				if (!qrisEnabled && paymentMethod === 'qris') paymentMethod = 'cash';
				if (!transferEnabled && paymentMethod === 'transfer') paymentMethod = 'cash';
			}
		} catch (e) {
			console.warn('Gagal memuat pengaturan pembayaran di kasir:', e);
		}
	}

	async function loadProductsAndCategories() {
		categories = await db.categories.toArray();
		const allProducts = await db.products.toArray();
		// Kasir hanya melihat produk aktif yang berlaku untuk semua cabang atau cabang aktifnya
		const branchId = authState.branch?.id || authState.user?.branch_id || 'all';
		products = allProducts.filter(
			p => p.is_active && p.branch_id === branchId
		);
	}

	let filteredProducts = $derived(
		products.filter(p => {
			const matchCategory = selectedCategory === 'all' || p.category === selectedCategory;
			const matchSearch =
				searchQuery.trim() === '' ||
				p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
				p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
				(p.barcode && p.barcode.includes(searchQuery));
			return matchCategory && matchSearch;
		})
	);

	let subtotal = $derived(cartStore.items.reduce((sum, item) => sum + item.subtotal, 0));
	let taxAmount = $derived(Math.round(Math.max(0, subtotal - cartStore.discount) * taxRate));
	let totalAmount = $derived(Math.max(0, subtotal - cartStore.discount + taxAmount));
	let changeAmount = $derived(Math.max(0, amountPaid - totalAmount));

	function showScanFeedback(type: 'success' | 'error' | 'warning', message: string) {
		scanFeedback = { type, message };
		clearTimeout(scanTimeout);
		scanTimeout = setTimeout(() => (scanFeedback = null), 2500);
	}

	function addScannedProduct(product: Product) {
		if (product.stock <= 0) {
			scanSuggestions = [];
			activeSuggestion = -1;
			searchQuery = '';
			showScanFeedback('error', `Stok "${product.name}" habis`);
			return;
		}
		addToCart(product);
		searchQuery = '';
		scanSuggestions = [];
		activeSuggestion = -1;
		showScanFeedback('success', `${product.name} masuk keranjang`);
		scanInput?.focus();
	}

	function pickSuggestion(product: Product) {
		addScannedProduct(product);
	}

	function handleScan(event: KeyboardEvent) {
		// Navigasi keyboard pada daftar saran: panah untuk memilih, Enter untuk mengambil
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			if (scanSuggestions.length === 0) return;
			event.preventDefault();
			const dir = event.key === 'ArrowDown' ? 1 : -1;
			activeSuggestion = (activeSuggestion + dir + scanSuggestions.length) % scanSuggestions.length;
			return;
		}
		if (event.key === 'Escape') {
			scanSuggestions = [];
			activeSuggestion = -1;
			searchQuery = '';
			return;
		}
		if (event.key !== 'Enter') return;
		const query = searchQuery.trim();
		if (!query) return;

		// Jika daftar saran terbuka, Enter mengambil saran yang aktif
		if (scanSuggestions.length > 0) {
			const pick = scanSuggestions[activeSuggestion >= 0 ? activeSuggestion : 0];
			if (pick) addScannedProduct(pick);
			return;
		}

		const lower = query.toLowerCase();
		// Prioritas pencocokan: barcode persis, lalu SKU persis
		let match = products.find(p => p.barcode && p.barcode === query);
		if (!match) match = products.find(p => p.sku.toLowerCase() === lower);

		if (match) {
			addScannedProduct(match);
			return;
		}

		// Fallback: cocokkan nama produk yang mengandung query
		const nameMatches = products.filter(p => p.name.toLowerCase().includes(lower));
		if (nameMatches.length === 1) {
			addScannedProduct(nameMatches[0]);
			return;
		}
		if (nameMatches.length > 1) {
			scanSuggestions = nameMatches.slice(0, 6);
			activeSuggestion = -1;
			showScanFeedback('warning', `${nameMatches.length} produk cocok — pilih salah satu di bawah`);
			return;
		}

		scanSuggestions = [];
		activeSuggestion = -1;
		showScanFeedback('error', `Produk dengan kode "${query}" tidak ditemukan`);
	}

	function addToCart(product: Product) {
		cartStore.add(product);
	}

	function updateQuantity(productId: string, delta: number) {
		cartStore.updateQuantity(productId, delta);
	}

	function clearCart() {
		cartStore.clear();
	}

	function openPayment() {
		if (cartStore.items.length === 0) return;
		if (!openShift) {
			paymentError = 'Belum ada shift aktif. Buka shift terlebih dahulu di menu Shift Kasir.';
			return;
		}
		if ((paymentMethod === 'qris' && !qrisEnabled) || (paymentMethod === 'transfer' && !transferEnabled)) {
			paymentMethod = 'cash';
		}
		amountPaid = totalAmount; // Default uang pas
		paymentError = null;
		isPaymentModalOpen = true;
	}

	let invoiceZone = $state<string | null | undefined>(authState.branch?.timezone);
	$effect(() => {
		const id = authState.branch?.id;
		if (!id) return;
		const subscription = liveQuery(() => db.branches.get(id)).subscribe(branch => {
			if (branch) invoiceZone = branch.timezone;
		});
		return () => subscription.unsubscribe();
	});

	let processing = $state(false);

	async function processTransaction() {
		if (processing || !isPaymentModalOpen || !cartStore.items.length) return;
		paymentError = null;

		if (paymentMethod === 'cash' && amountPaid < totalAmount) {
			paymentError = `Nominal uang tunai kurang dari total belanja (${formatRupiah(totalAmount)})`;
			return;
		}

		// QRIS statis: kasir wajib memastikan dana sudah masuk sebelum konfirmasi,
		// dan QR statis harus sudah diatur oleh admin
		if (paymentMethod === 'qris') {
			if (!paymentSettings?.qris?.image) {
				paymentError = 'QRIS statis belum diatur oleh Admin. Gunakan metode lain atau hubungi Admin.';
				return;
			}
		}

		const now = new Date();
		const invoiceNo = invoiceNumber(now, authState.branch?.code || '-', invoiceZone);

		const txId = 'tx-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7);

		const items: TransactionItem[] = cartStore.items.map((item, index) => ({
			id: `txi-${txId}-${index}`,
			transaction_id: txId,
			product_id: item.product.id,
			product_name: item.product.name,
			price: item.product.price,
			cost_price: item.product.cost_price,
			quantity: item.quantity,
			subtotal: item.subtotal,
			notes: item.notes || ''
		}));

		const transaction: Transaction = {
			id: txId,
			invoice_no: invoiceNo,
			branch_id: authState.branch?.id || authState.user?.branch_id || 'all',
			branch_name: authState.branch?.name || '-',
			cashier_id: authState.user?.id || '-',
			cashier_name: authState.user?.name || 'Kasir',
			customer_name: customerName.trim() || undefined,
			subtotal,
			discount: cartStore.discount,
			tax: taxAmount,
			total: totalAmount,
			payment_method: paymentMethod,
			amount_paid: paymentMethod === 'cash' ? amountPaid : totalAmount,
			change: paymentMethod === 'cash' ? changeAmount : 0,
			status: 'completed',
			items,
			created_at: now.toISOString(),
			updated_at: now.toISOString(),
			synced: false
		};

		processing = true;
		try {
			await db.transaction('rw', [
				db.transactions, db.transaction_items, db.products, db.stock_movements, db.activity_logs
			], async () => {
				// 1. Simpan Transaksi & Detail ke IndexedDB
				await db.transactions.add(transaction);
				await db.transaction_items.bulkAdd(items);

				// 2. Kurangi stok produk secara lokal + catat ledger stok (audit)
				for (const item of items) {
					const prod = await db.products.get(item.product_id);
					if (!prod || !Number.isFinite(prod.stock) || !Number.isFinite(item.quantity) ||
						item.quantity <= 0 || prod.stock < item.quantity) {
						paymentError = `Stok ${item.product_name} tidak mencukupi (tersedia ${prod?.stock ?? 0}). Periksa keranjang.`;
						throw new Error(paymentError);
					}
					const newStock = prod.stock - item.quantity;
					await db.products.update(prod.id, {
						stock: newStock,
						updated_at: now.toISOString()
					});

					await db.stock_movements.put({
						id: `mv-sale-${item.id}`,
						branch_id: transaction.branch_id,
						product_id: item.product_id,
						quantity: -item.quantity,
						type: 'sale',
						reference_id: txId,
						user_id: transaction.cashier_id,
						user_name: transaction.cashier_name,
						created_at: now.toISOString(),
						synced: false
					});
				}

				// 3. Tambahkan ke Log Aktivitas
				await db.activity_logs.add({
					id: 'act-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
					branch_id: transaction.branch_id,
					branch_name: transaction.branch_name,
					user_id: transaction.cashier_id,
					user_name: transaction.cashier_name,
					role: 'cashier',
					action: 'create_transaction',
					details: `Transaksi ${invoiceNo} berhasil (${items.length} item, total ${formatRupiah(transaction.total)}).`,
					timestamp: now.toISOString(),
					synced: false
				});

				// Jejak audit diskon: tercatat terpisah agar bisa dievaluasi admin pusat
				if (transaction.discount > 0) {
					await db.activity_logs.add({
						id: 'act-' + Date.now() + '-d' + Math.random().toString(36).substring(2, 7),
						branch_id: transaction.branch_id,
						branch_name: transaction.branch_name,
						user_id: transaction.cashier_id,
						user_name: transaction.cashier_name,
						role: 'cashier',
						action: 'discount_applied',
						details: `Diskon ${formatRupiah(transaction.discount)} diberikan pada transaksi ${invoiceNo} (subtotal ${formatRupiah(transaction.subtotal)}).`,
						timestamp: now.toISOString(),
						synced: false
					});
				}
			});
		} catch (error) {
			console.error('Pembayaran dibatalkan', error);
			paymentError ??= 'Transaksi gagal disimpan. Keranjang tetap tersedia.';
			return;
		} finally {
			processing = false;
		}

		// Reset keranjang & tutup modal bayar
		cartStore.clear();
		customerName = '';
		isPaymentModalOpen = false;

		// Buka modal cetak struk
		completedTransaction = transaction;

		void Promise.all([syncEngine.updatePendingCount(), loadProductsAndCategories()])
			.catch(error => console.error('Gagal memperbarui tampilan kasir', error));

		// Jalankan auto-sync background jika online
		if (syncEngine.isOnline) {
			syncEngine.triggerSync();
		}
	}

	function formatRupiah(num: number): string {
		return new Intl.NumberFormat('id-ID', {
			style: 'currency',
			currency: 'IDR',
			minimumFractionDigits: 0
		}).format(num);
	}
</script>

{#if !openShift}
	<div class="mb-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
		<Clock class="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
		<div>
			<p class="text-sm font-bold text-amber-800">Belum ada shift aktif</p>
			<p class="text-xs text-amber-700 mt-0.5">Buka shift di menu <strong>Shift Kasir</strong> dengan setoran awal sebelum memproses transaksi.</p>
		</div>
	</div>
{/if}

<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-5rem)]">
	<!-- Kolom Kiri: Katalog Produk (7 Kolom pada Desktop) -->
	<div class="lg:col-span-7 xl:col-span-8 flex flex-col h-full bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
		<!-- Search & Filter Bar -->
		<div class="p-4 border-b border-gray-100 space-y-3">
			<!-- Pencarian + Scan Barcode (satu kotak: filter live, Enter untuk masukkan ke keranjang) -->
			<div class="relative">
				<Barcode class="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-600" />
				<input
					type="text"
					bind:this={scanInput}
					bind:value={searchQuery}
					onkeydown={handleScan}
					placeholder="Pindai kode batang / cari nama atau SKU, lalu tekan Enter..."
					class="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 text-sm transition outline-hidden"
				/>
				{#if scanFeedback}
					<div class="absolute left-0 right-0 top-full mt-1.5 z-20 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold shadow-lg {scanFeedback.type === 'success' ? 'bg-emerald-600 border-emerald-600 text-white' : scanFeedback.type === 'error' ? 'bg-rose-600 border-rose-600 text-white' : 'bg-amber-500 border-amber-500 text-white'}">
						{#if scanFeedback.type === 'success'}
							<CheckCircle class="h-4 w-4 shrink-0" />
						{:else}
							<AlertCircle class="h-4 w-4 shrink-0" />
						{/if}
						{scanFeedback.message}
					</div>
				{/if}
				{#if scanSuggestions.length > 0}
					<div class="absolute left-0 right-0 top-full mt-1.5 z-20 rounded-xl border border-gray-200 bg-white shadow-lg overflow-hidden">
						<p class="px-3 py-2 text-[11px] font-semibold text-gray-500 bg-gray-50">Beberapa produk cocok — gunakan panah ↑↓ untuk memilih, lalu tekan Enter:</p>
						{#each scanSuggestions as sugg, i (sugg.id)}
							<button
								onclick={() => pickSuggestion(sugg)}
								class="w-full flex items-center justify-between px-3 py-2.5 text-sm transition text-left {i === activeSuggestion ? 'bg-emerald-100 font-semibold' : 'hover:bg-emerald-50'}"
							>
								<span class="font-semibold text-gray-800">{sugg.name}</span>
								<span class="text-xs text-gray-400 font-mono">{sugg.sku}</span>
							</button>
						{/each}
					</div>
				{/if}
			</div>


			<!-- Filter Kategori Tabs -->
			<div class="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
				<button
					onclick={() => selectedCategory = 'all'}
					class="px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition {selectedCategory === 'all' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}"
				>
					Semua Kategori
				</button>
				{#each categories as cat}
					<button
						onclick={() => selectedCategory = cat.name}
						class="px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition {selectedCategory === cat.name ? 'bg-emerald-600 text-white shadow-xs' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}"
					>
						{cat.name}
					</button>
				{/each}
			</div>
		</div>

		<!-- Grid Produk -->
		<div class="flex-1 overflow-y-auto p-4">
			{#if filteredProducts.length === 0}
				<div class="flex flex-col items-center justify-center h-64 text-gray-400">
					<ShoppingBag class="h-12 w-12 mb-2 stroke-1" />
					<p class="text-sm font-medium">Tidak ada produk ditemukan</p>
					<p class="text-xs text-gray-400 mt-1">Coba cari dengan kata kunci lain atau pilih kategori berbeda.</p>
				</div>
			{:else}
				<div class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
					{#each filteredProducts as product}
						<button
							onclick={() => addToCart(product)}
							disabled={product.stock <= 0}
							class="group relative flex flex-col justify-between rounded-xl border border-gray-200/90 bg-white p-3.5 text-left transition hover:border-emerald-500 hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer active:scale-98"
						>
							<div>
								<div class="flex items-start justify-between gap-1 mb-1.5">
									<span class="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
										{product.category}
									</span>
									<span class="text-[11px] font-semibold {product.stock <= 5 ? 'text-rose-600 bg-rose-50' : 'text-gray-500 bg-gray-100'} px-2 py-0.5 rounded-md">
										Stok: {product.stock}
									</span>
								</div>
								<h3 class="font-bold text-gray-800 text-sm line-clamp-2 group-hover:text-emerald-600 transition">
									{product.name}
								</h3>
								<p class="text-[11px] text-gray-500 mt-0.5">{product.sku}</p>
							</div>

							<div class="mt-3 flex items-center justify-between border-t border-gray-100 pt-2">
								<span class="text-sm font-bold text-emerald-600">
									{formatRupiah(product.price)}
								</span>
								<div class="h-7 w-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition">
									<Plus class="h-4 w-4" />
								</div>
							</div>
						</button>
					{/each}
				</div>
			{/if}
		</div>
	</div>

	<!-- Kolom Kanan: Keranjang Kasir (5 Kolom pada Desktop) -->
	<div class="lg:col-span-5 xl:col-span-4 flex flex-col h-full bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
		<!-- Header Keranjang -->
		<div class="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50/70">
			<div class="flex items-center gap-2">
				<h2 class="font-bold text-gray-900 text-base">Pesanan Baru</h2>
				<span class="flex h-5 items-center justify-center rounded-full bg-emerald-100 px-2 text-xs font-bold text-emerald-800">
					{cartStore.items.length} item
				</span>
			</div>
			{#if cartStore.items.length > 0}
				<button
					onclick={clearCart}
					class="text-xs font-medium text-rose-600 hover:text-rose-700 flex items-center gap-1 transition cursor-pointer"
				>
					<Trash2 class="h-3.5 w-3.5" />
					<span>Kosongkan</span>
				</button>
			{/if}
		</div>

		<!-- Daftar Item Keranjang -->
		<div class="flex-1 overflow-y-auto p-4 divide-y divide-gray-100">
			{#if cartStore.items.length === 0}
				<div class="flex flex-col items-center justify-center h-full text-gray-400 py-12">
					<ShoppingBag class="h-12 w-12 mb-3 stroke-1 text-gray-300" />
					<p class="text-sm font-semibold text-gray-600">Keranjang masih kosong</p>
					<p class="text-xs text-gray-400 mt-1 text-center max-w-[200px]">Pilih produk di samping untuk menambahkan ke pesanan.</p>
				</div>
			{:else}
				{#each cartStore.items as item (item.product.id)}
					<div class="py-3 first:pt-0 last:pb-0">
						<div class="flex items-start justify-between gap-2">
							<div class="min-w-0 flex-1">
								<h4 class="text-sm font-semibold text-gray-800 truncate">{item.product.name}</h4>
								<p class="text-[11px] text-gray-500">{formatRupiah(item.product.price)} / {item.product.unit}</p>
							</div>
							<button
								onclick={() => cartStore.removeItem(item.product.id)}
								title="Hapus item dari keranjang"
								class="h-6 w-6 shrink-0 flex items-center justify-center rounded-lg text-gray-300 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
							>
								<Trash2 class="h-3.5 w-3.5" />
							</button>
						</div>
						<div class="mt-2 flex items-center justify-between gap-2">
							<div class="flex items-center gap-1.5 bg-gray-100 p-0.5 rounded-lg border border-gray-200">
								<button
									onclick={() => updateQuantity(item.product.id, -1)}
									class="h-6 w-6 rounded bg-white text-gray-600 flex items-center justify-center shadow-2xs hover:bg-gray-200 transition"
								>
									<Minus class="h-3 w-3" />
								</button>
								<span class="w-6 text-center text-xs font-bold text-gray-800">{item.quantity}</span>
								<button
									onclick={() => updateQuantity(item.product.id, 1)}
									class="h-6 w-6 rounded bg-white text-gray-600 flex items-center justify-center shadow-2xs hover:bg-gray-200 transition"
								>
									<Plus class="h-3 w-3" />
								</button>
							</div>
							<span class="text-sm font-bold text-gray-800">{formatRupiah(item.subtotal)}</span>
						</div>
						<input
							type="text"
							bind:value={item.notes}
							placeholder="Catatan (opsional)..."
							class="mt-1.5 w-full text-[11px] px-2 py-0.5 rounded border border-gray-200 text-gray-600 placeholder-gray-400 focus:outline-hidden focus:border-emerald-500"
						/>
					</div>
				{/each}
			{/if}
		</div>

		<!-- Kalkulasi Subtotal, Diskon, Pajak & Tombol Bayar -->
		{#if cartStore.items.length > 0}
			<div class="border-t border-gray-200 bg-gray-50/80 p-4 space-y-2.5">
				<div class="flex justify-between text-xs text-gray-600">
					<span>Subtotal</span>
					<span class="font-medium text-gray-800">{formatRupiah(subtotal)}</span>
				</div>

				<div class="flex items-center justify-between text-xs text-gray-600">
					<span>Diskon (Rp)</span>
					<input
						type="number"
						bind:value={cartStore.discount}
						min="0"
						class="w-24 text-right px-2 py-1 rounded border border-gray-200 text-xs font-semibold text-rose-600 focus:outline-hidden focus:border-emerald-500"
					/>
				</div>

				<div class="flex justify-between text-xs text-gray-600">
					<span>{taxLabel}</span>
					<span class="font-medium text-gray-800">{formatRupiah(taxAmount)}</span>
				</div>

				<div class="border-t border-gray-200 pt-2 flex justify-between items-center">
					<div>
						<p class="text-xs text-gray-500">Total Tagihan</p>
						<p class="text-xl font-black text-emerald-700">{formatRupiah(totalAmount)}</p>
					</div>
					<button
						onclick={openPayment}
						class="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-600/30 active:scale-95 transition cursor-pointer"
					>
						<span>Bayar</span>
						<ArrowRight class="h-4 w-4" />
					</button>
				</div>
			</div>
		{/if}
	</div>
</div>

<!-- Modal Pembayaran -->
{#if isPaymentModalOpen}
	<div inert={processing} class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
		<div class="relative w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
			<div class="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
				<h3 class="text-lg font-bold text-gray-900">Pembayaran Transaksi</h3>
				<span class="text-sm font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
					{formatRupiah(totalAmount)}
				</span>
			</div>

			<!-- Input Nama Pelanggan -->
			<div class="mb-4">
				<label for="customerName" class="block text-xs font-semibold text-gray-700 mb-1">Nama Pelanggan (Opsional)</label>
				<input
					id="customerName"
					type="text"
					bind:value={customerName}
					placeholder="Contoh: Pak Anton / Meja 05"
					class="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm focus:outline-hidden focus:border-emerald-500"
				/>
			</div>

			<!-- Pilihan Metode Pembayaran -->
			<div class="mb-5">
				<span class="block text-xs font-semibold text-gray-700 mb-2">Metode Pembayaran</span>
				<div class="grid grid-cols-3 gap-3">
					<button
						onclick={() => paymentMethod = 'cash'}
						class="flex flex-col items-center justify-center p-3 rounded-xl border transition {paymentMethod === 'cash' ? 'border-emerald-600 bg-emerald-50 text-emerald-700 font-bold' : 'border-gray-200 hover:bg-gray-50 text-gray-700'}"
					>
						<Banknote class="h-5 w-5 mb-1" />
						<span class="text-xs">Tunai (Cash)</span>
					</button>
					{#if qrisEnabled}
					<button
						onclick={() => paymentMethod = 'qris'}
						class="flex flex-col items-center justify-center p-3 rounded-xl border transition {paymentMethod === 'qris' ? 'border-emerald-600 bg-emerald-50 text-emerald-700 font-bold' : 'border-gray-200 hover:bg-gray-50 text-gray-700'}"
					>
						<QrCode class="h-5 w-5 mb-1" />
						<span class="text-xs">QRIS</span>
					</button>
					{/if}
					{#if transferEnabled}
					<button
						onclick={() => paymentMethod = 'transfer'}
						class="flex flex-col items-center justify-center p-3 rounded-xl border transition {paymentMethod === 'transfer' ? 'border-emerald-600 bg-emerald-50 text-emerald-700 font-bold' : 'border-gray-200 hover:bg-gray-50 text-gray-700'}"
					>
						<CreditCard class="h-5 w-5 mb-1" />
						<span class="text-xs">Transfer Bank</span>
					</button>
					{/if}
				</div>
			</div>

			<!-- Rincian Tunai -->
			{#if paymentMethod === 'cash'}
				<div class="space-y-3 bg-gray-50 p-4 rounded-xl border border-gray-200 mb-4">
					<div>
						<label for="amountPaid" class="block text-xs font-semibold text-gray-700 mb-1">Nominal Uang Diterima</label>
						<input
							id="amountPaid"
							type="number"
							bind:value={amountPaid}
							class="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-lg font-bold text-gray-900 focus:outline-hidden focus:border-emerald-500"
						/>
					</div>

					<!-- Tombol Cepat Pecahan Uang -->
					<div class="flex flex-wrap gap-1.5">
						<button
							onclick={() => amountPaid = totalAmount}
							class="px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 transition"
						>
							Uang Pas
						</button>
						<button
							onclick={() => amountPaid = 50000}
							class="px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 transition"
						>
							Rp 50.000
						</button>
						<button
							onclick={() => amountPaid = 100000}
							class="px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 transition"
						>
							Rp 100.000
						</button>
						<button
							onclick={() => amountPaid = 200000}
							class="px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 transition"
						>
							Rp 200.000
						</button>
					</div>

					<div class="flex justify-between items-center pt-2 border-t border-gray-200 text-sm font-semibold">
						<span class="text-gray-600">Kembalian:</span>
						<span class="{changeAmount < 0 ? 'text-rose-600' : 'text-emerald-700'} text-base font-bold">
							{formatRupiah(changeAmount)}
						</span>
					</div>
				</div>
			{:else if paymentMethod === 'qris'}
				{#if paymentSettings?.qris?.image}
					<div class="flex flex-col items-center justify-center p-6 bg-gray-50 rounded-xl border border-gray-200 mb-4 text-center">
						<img
							src={paymentSettings.qris.image}
							alt="QRIS Merchant"
							class="h-44 w-44 bg-white p-2 rounded-xl border border-gray-300 object-contain shadow-xs mb-2"
						/>
						{#if paymentSettings.qris.merchant_name}
							<p class="text-xs font-bold text-gray-900">{paymentSettings.qris.merchant_name}</p>
						{/if}
						<p class="text-xs font-semibold text-gray-800 mt-1">Minta pelanggan memindai QRIS dan membayar sesuai nominal</p>
						<p class="text-[11px] text-gray-500 mt-1">Total: <span class="font-bold text-emerald-700">{formatRupiah(totalAmount)}</span></p>
						<p class="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2">Pastikan notifikasi dana masuk terlihat sebelum menekan konfirmasi.</p>
					</div>
				{:else}
					<div class="flex flex-col items-center justify-center p-6 bg-amber-50 rounded-xl border border-amber-200 mb-4 text-center">
						<QrCode class="h-10 w-10 text-amber-500 mb-2" />
						<p class="text-xs font-semibold text-amber-800">QRIS statis belum diatur oleh Admin</p>
						<p class="text-[11px] text-amber-700 mt-1">Atur gambar QR di menu Metode Pembayaran (Admin) atau gunakan metode lain.</p>
					</div>
				{/if}
			{:else if paymentMethod === 'transfer'}
				<div class="p-4 bg-gray-50 rounded-xl border border-gray-200 mb-4 text-xs space-y-2 text-gray-700">
					<div class="font-semibold text-gray-900">Rekening Tujuan Toko:</div>
					{#if paymentSettings?.transfer?.bank_name || paymentSettings?.transfer?.account_number}
						<div class="flex justify-between">
							<span>{paymentSettings?.transfer?.bank_name || 'Bank'}:</span>
							<span class="font-bold">{paymentSettings?.transfer?.account_number}</span>
						</div>
						{#if paymentSettings?.transfer?.account_name}
							<div class="flex justify-between">
								<span>Atas Nama:</span>
								<span class="font-bold">{paymentSettings.transfer.account_name}</span>
							</div>
						{/if}
					{:else}
						<p class="text-amber-700">Rekening transfer belum diatur oleh Admin.</p>
					{/if}
				</div>
			{/if}

			{#if paymentError}
				<div class="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200 mb-4">
					<AlertCircle class="h-4 w-4 shrink-0" />
					<span>{paymentError}</span>
				</div>
			{/if}

			<div class="flex items-center justify-end gap-3 pt-2">
				<button
					onclick={() => isPaymentModalOpen = false}
					class="px-4 py-2.5 rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-50 text-sm font-semibold transition"
				>
					Batal
				</button>
				<button
					disabled={processing}
					onclick={processTransaction}
					class="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-md shadow-emerald-600/30 transition cursor-pointer"
				>
					<CheckCircle class="h-4 w-4" />
					<span>{processing ? 'Menyimpan…' : 'Konfirmasi Pembayaran'}</span>
				</button>
			</div>
		</div>
	</div>
{/if}

<!-- Modal Struk Transaksi Sukses -->
<ReceiptModal
	transaction={completedTransaction}
	onClose={() => completedTransaction = null}
/>

