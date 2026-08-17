'use client';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Plus,
  Minus,
  X,
  Printer,
  Package,
  Barcode,
  Store,
  ShoppingCart,
  ClipboardPlus,
} from 'lucide-react';
import { CategoriesApi, CustomersApi, InventoryApi, ProductsApi, SalesApi } from '@/api';
import type { Product } from '@/types';
import { useAuth } from '@/auth/AuthContext';
import { printSale } from '@/lib/print';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/ui/label';
import { RxBadge } from '@/components/ui/RxBadge';
import { Card } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { apiError } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useStores } from '@/hooks/useStores';

interface CartLine {
  product: Product;
  quantity: number;
}

export default function PosPage() {
  const qc = useQueryClient();
  const { show } = useToast();
  const { user } = useAuth();
  // Master tax switch (from business settings). When off, nothing is taxed.
  const taxEnabled = user?.business?.taxEnabled ?? true;
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [held, setHeld] = useState<CartLine[] | null>(null);
  const [customerId, setCustomerId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  // Pay in full now, leave it all on credit, or pay part now (rest to credit).
  const [payMode, setPayMode] = useState<'full' | 'partial' | 'credit'>('full');
  const [amountPaid, setAmountPaid] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [prescriptionRef, setPrescriptionRef] = useState('');
  const [lastSaleId, setLastSaleId] = useState<string | null>(null);

  const { data: products } = useQuery({
    queryKey: ['pos-products', search],
    queryFn: () => ProductsApi.list({ search: search || undefined, limit: 50 }),
  });
  const { data: customers } = useQuery({
    queryKey: ['customers'],
    queryFn: () => CustomersApi.list({ limit: 100 }),
  });
  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: () => CategoriesApi.list(),
  });
  const { data: stores } = useStores();
  const { data: stock } = useQuery({
    queryKey: ['pos-stock'],
    queryFn: () => InventoryApi.stock({ limit: 500 }),
  });

  const activeStore = stores?.find((s) => s.isActive);

  // Total on-hand quantity per product (all stores) so we can flag sold-outs.
  const stockByProduct = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of stock?.data ?? []) m.set(s.productId, (m.get(s.productId) ?? 0) + s.quantity);
    return m;
  }, [stock]);

  const isOutOfStock = (p: Product) => {
    const qty = stockByProduct.get(p.id);
    return qty !== undefined && qty <= 0;
  };

  const visibleProducts = useMemo(() => {
    const list = products?.data ?? [];
    if (category === 'all') return list;
    return list.filter((p) => p.categories?.some((c) => c.id === category));
  }, [products, category]);

  const needsRx = cart.some((l) => l.product.isRxRequired);

  const { subtotal, tax, total } = useMemo(() => {
    let sub = 0, t = 0;
    for (const l of cart) {
      const net = Number(l.product.sellingPrice) * l.quantity;
      sub += net;
      // Tax applies only when the master switch is on AND the product is taxable.
      if (taxEnabled && l.product.isTaxable) t += (net * Number(l.product.taxRate)) / 100;
    }
    sub = Math.round(sub * 100) / 100;
    t = Math.round(t * 100) / 100;
    return { subtotal: sub, tax: t, total: Math.max(0, Math.round((sub + t - discount) * 100) / 100) };
  }, [cart, discount, taxEnabled]);

  const cartCount = cart.reduce((n, l) => n + l.quantity, 0);

  // How much is collected now vs. left on the customer's account.
  const paidNow =
    payMode === 'full' ? total : payMode === 'credit' ? 0 : Math.min(amountPaid, total);
  const due = Math.max(0, Math.round((total - paidNow) * 100) / 100);

  const checkout = useMutation({
    mutationFn: () =>
      SalesApi.create({
        customerId: customerId || undefined,
        // Fully on credit -> CREDIT; otherwise the chosen tender (server marks
        // a part-paid sale as MIXED). amountPaid drives the credit split.
        paymentMethod: payMode === 'credit' ? 'CREDIT' : paymentMethod,
        amountPaid: payMode === 'full' ? undefined : paidNow,
        discount: discount || undefined,
        prescriptionRef: prescriptionRef || undefined,
        items: cart.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
      }),
    onSuccess: (sale) => {
      qc.invalidateQueries({ queryKey: ['stock'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['credit'] });
      show(`Sale ${sale.receiptNo} completed`);
      setLastSaleId(sale.id);
      setCart([]);
      setDiscount(0);
      setCustomerId('');
      setPrescriptionRef('');
      setPaymentMethod('CASH');
      setPayMode('full');
      setAmountPaid(0);
    },
    onError: (e) => show(apiError(e), 'error'),
  });

  const add = (product: Product) =>
    setCart((c) => {
      const found = c.find((l) => l.product.id === product.id);
      if (found) return c.map((l) => (l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l));
      return [...c, { product, quantity: 1 }];
    });
  const setQty = (id: string, qty: number) =>
    setCart((c) =>
      qty <= 0 ? c.filter((l) => l.product.id !== id) : c.map((l) => (l.product.id === id ? { ...l, quantity: qty } : l)),
    );

  const holdSale = () => {
    if (cart.length === 0) return;
    setHeld(cart);
    setCart([]);
    show('Sale held — resume it to continue.');
  };
  const resumeHeld = () => {
    if (!held) return;
    setCart(held);
    setHeld(null);
  };

  // Barcode scan (or Enter): look up an exact barcode and add it to the cart.
  const scan = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = search.trim();
    if (!code) return;
    // Prefer an exact barcode match already in the loaded list.
    const local = products?.data.find((p) => p.barcode === code);
    if (local) { add(local); setSearch(''); return; }
    try {
      const product = await ProductsApi.byBarcode(code);
      add(product);
      setSearch('');
    } catch {
      // Not a known barcode — leave the text as a normal search filter.
    }
  };

  const printLast = async () => {
    if (!lastSaleId) return;
    try {
      const full = await SalesApi.get(lastSaleId);
      printSale(full, 'thermal');
    } catch (e) {
      show(apiError(e), 'error');
    }
  };

  return (
    <div className="flex flex-col gap-6 lg:h-[calc(100vh-7rem)] lg:flex-row lg:overflow-hidden">
      {/* Left: product picker */}
      <div className="flex w-full flex-col lg:w-[60%]">
        <div className="shrink-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Point of Sale</h1>
              <p className="text-sm text-muted-foreground">Ring up a sale.</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/40 px-3 py-1.5 text-sm text-muted-foreground">
                <Store className="h-4 w-4" />
                Register: {activeStore?.name ?? 'Main Store'}
              </span>
              {lastSaleId && (
                <Button variant="outline" size="sm" onClick={printLast} title="Print the last sale's receipt">
                  <Printer className="h-4 w-4" /> Last receipt
                </Button>
              )}
            </div>
          </div>

          {/* Search */}
          <form onSubmit={scan} className="relative mb-3">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-11 pl-9 pr-10"
              placeholder="Search products, SKUs, or scan barcode…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoFocus
            />
            <Barcode className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          </form>

          {/* Category chips */}
          <div className="mb-4 flex items-center gap-2 overflow-x-auto pb-1">
            <Chip active={category === 'all'} onClick={() => setCategory('all')}>
              All
            </Chip>
            {(categories ?? []).map((c) => (
              <Chip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)}>
                {c.name}
              </Chip>
            ))}
          </div>
        </div>

        {/* Product grid */}
        <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {visibleProducts.map((p) => {
              const out = isOutOfStock(p);
              return (
                <div
                  key={p.id}
                  onClick={() => !out && add(p)}
                  className={cn(
                    'group flex cursor-pointer flex-col rounded-lg border border-border bg-card p-3 shadow-sm transition-all hover:border-primary/50 hover:shadow-md active:scale-[0.98]',
                    out && 'cursor-not-allowed opacity-60 hover:border-border hover:shadow-sm',
                  )}
                >
                  <div className="relative mb-3 flex aspect-square items-center justify-center overflow-hidden rounded-md bg-muted">
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover transition-transform group-hover:scale-105" />
                    ) : (
                      <Package className="h-10 w-10 text-muted-foreground transition-transform group-hover:scale-110" />
                    )}
                    {out && (
                      <div className="absolute inset-0 flex items-center justify-center bg-background/50">
                        <span className="rounded border border-destructive/20 bg-card px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-destructive">
                          Out of stock
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="mb-1 flex items-start gap-1.5">
                    <h3 className="min-w-0 flex-1 line-clamp-2 text-sm font-medium leading-tight">{p.name}</h3>
                    {p.isRxRequired && (
                      <RxBadge className="mt-0.5 shrink-0" />
                    )}
                  </div>
                  <div className="mt-auto flex items-center justify-between">
                    <span className="font-semibold tabular-nums text-primary">{formatMoney(p.sellingPrice)}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!out) add(p);
                      }}
                      disabled={out}
                      className={cn(
                        'flex h-8 w-8 items-center justify-center rounded border border-border bg-muted text-primary transition-colors',
                        !out && 'group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground',
                        out && 'cursor-not-allowed text-muted-foreground',
                      )}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
            {visibleProducts.length === 0 && (
              <p className="col-span-full py-8 text-center text-sm text-muted-foreground">No products found.</p>
            )}
          </div>
        </div>
      </div>

      {/* Right: cart */}
      <div className="flex w-full flex-col lg:w-[40%]">
        <Card className="flex min-h-0 flex-col overflow-hidden p-0 lg:h-full">
          {/* Cart header */}
          <div className="flex shrink-0 items-center justify-between border-b border-border bg-muted/30 px-4 py-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-5 w-5 text-primary" />
              <h2 className="font-semibold">Current Sale</h2>
            </div>
            {cart.length > 0 && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                {cartCount} item{cartCount !== 1 ? 's' : ''}
              </span>
            )}
          </div>

          {/* Customer selector */}
          <div className="shrink-0 border-b border-border p-4">
            <Field label="Customer">
              <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">Walk-in Customer</option>
                {customers?.data.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
          </div>

          {/* Held sale banner */}
          {held && held.length > 0 && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-warning/10 px-4 py-2.5">
              <p className="text-xs text-warning">
                Held sale — {held.reduce((n, l) => n + l.quantity, 0)} item{held.length !== 1 ? 's' : ''}.
              </p>
              <button onClick={resumeHeld} className="text-xs font-semibold text-warning hover:underline">
                Resume
              </button>
            </div>
          )}

          {/* Scrollable middle: line items + payment options */}
          <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-4 py-16 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <ShoppingCart className="h-6 w-6" />
                </div>
                <p className="text-sm font-medium">Your cart is empty</p>
                <p className="text-xs text-muted-foreground">Tap a product on the left to add it.</p>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-border">
                  {cart.map((l) => (
                    <li key={l.product.id} className="flex flex-col gap-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-3">
                          {l.product.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={l.product.imageUrl} alt={l.product.name}
                              className="h-10 w-10 shrink-0 rounded-md border border-border object-cover" />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                              <Package className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <span className="flex items-center gap-1">
                              <span className="truncate text-sm font-medium">{l.product.name}</span>
                              {l.product.isRxRequired && <RxBadge />}
                            </span>
                            <span className="text-xs text-muted-foreground">{l.product.sku || l.product.unit}</span>
                          </div>
                        </div>
                        <button
                          onClick={() => setQty(l.product.id, 0)}
                          className="shrink-0 text-muted-foreground transition-colors hover:text-destructive"
                          aria-label="Remove item"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center rounded-md border border-border bg-muted/40">
                          <button
                            onClick={() => setQty(l.product.id, l.quantity - 1)}
                            className="flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:text-primary"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <input
                            className="h-8 w-10 border-none bg-transparent text-center text-sm tabular-nums focus:ring-0"
                            value={l.quantity}
                            onChange={(e) => setQty(l.product.id, parseInt(e.target.value) || 0)}
                          />
                          <button
                            onClick={() => setQty(l.product.id, l.quantity + 1)}
                            className="flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:text-primary"
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-semibold tabular-nums">
                            {formatMoney(Number(l.product.sellingPrice) * l.quantity)}
                          </div>
                          <div className="text-xs text-muted-foreground tabular-nums">
                            {l.quantity} × {formatMoney(l.product.sellingPrice)}
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="space-y-3 border-t border-border p-4">
                  {needsRx && (
                    <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                            <ClipboardPlus className="h-3.5 w-3.5" />
                          </span>
                          <span className="text-sm font-medium">Prescription required</span>
                        </div>
                        <RxBadge />
                      </div>
                      <Field label="Prescription reference">
                        <Input value={prescriptionRef} onChange={(e) => setPrescriptionRef(e.target.value)}
                          placeholder="e.g. RX-12345" />
                      </Field>
                      <p className="pt-2 text-xs text-muted-foreground">
                        Required for: {cart.filter((l) => l.product.isRxRequired).map((l) => l.product.name).join(', ')}.
                        One reference covers all prescription items on this sale.
                      </p>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Payment">
                      <Select value={payMode} onChange={(e) => setPayMode(e.target.value as typeof payMode)}>
                        <option value="full">Paid in full</option>
                        <option value="partial">Partial (rest on credit)</option>
                        <option value="credit">Full credit (on account)</option>
                      </Select>
                    </Field>
                    {payMode !== 'credit' && (
                      <Field label="Tender">
                        <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                          <option value="CASH">Cash</option>
                          <option value="CARD">Card</option>
                          <option value="MOBILE">Mobile</option>
                        </Select>
                      </Field>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {payMode === 'partial' && (
                      <Field label="Amount paid now">
                        <Input type="number" step="0.01" min="0" max={total} value={amountPaid}
                          onChange={(e) => setAmountPaid(Number(e.target.value) || 0)} />
                      </Field>
                    )}
                    <Field label="Discount">
                      <Input type="number" step="0.01" min="0" value={discount}
                        onChange={(e) => setDiscount(Number(e.target.value) || 0)} />
                    </Field>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Pinned totals + actions */}
          {cart.length > 0 && (
            <div className="shrink-0 space-y-4 border-t border-border bg-muted/30 p-4">
              <div className="space-y-1 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatMoney(subtotal)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Discount</span>
                  <span className="tabular-nums">- {formatMoney(discount)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Tax</span>
                  <span className="tabular-nums">{formatMoney(tax)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums text-primary">{formatMoney(total)}</span>
                </div>
                {due > 0 && (
                  <div className="flex justify-between font-medium text-destructive">
                    <span>On credit (due)</span>
                    <span className="tabular-nums">{formatMoney(due)}</span>
                  </div>
                )}
              </div>

              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={holdSale} disabled={cart.length === 0}>
                  Hold
                </Button>
                <Button
                  variant="outline"
                  className="flex-1 hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive"
                  onClick={() => setCart([])}
                >
                  Clear
                </Button>
              </div>

              <Button
                className="h-12 w-full text-base"
                size="lg"
                loading={checkout.isPending}
                disabled={(due > 0 && !customerId) || (needsRx && !prescriptionRef.trim())}
                onClick={() => checkout.mutate()}
              >
                Charge {formatMoney(total)}
              </Button>
              {due > 0 && !customerId && (
                <p className="text-center text-xs text-destructive">Select a customer to leave a balance on credit.</p>
              )}
              {needsRx && !prescriptionRef.trim() && (
                <p className="text-center text-xs text-destructive">Enter a prescription reference to continue.</p>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors',
        active
          ? 'bg-primary text-primary-foreground'
          : 'border border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-primary',
      )}
    >
      {children}
    </button>
  );
}