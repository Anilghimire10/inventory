'use client';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Receipt,
  Printer,
  Undo2,
  Mail,
  FileDown,
  Search,
  Check,
  Eye,
  MoreVertical,
} from 'lucide-react';
import { SalesApi } from '@/api';
import type { Sale, SaleListItem, SaleStatus } from '@/types';
import { PageHeader, LoadingBlock, EmptyState } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogFooter } from '@/components/ui/dialog';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Pagination } from './ProductsPage';
import { useToast } from '@/components/ui/toast';
import { apiError } from '@/lib/api';
import { printSale } from '@/lib/print';
import { formatMoney, formatDateTime } from '@/lib/format';

type ViewKey = 'PAID' | 'DUE' | 'PARTIAL' | 'RETURN' | 'HELD';
type BadgeTone = 'success' | 'warning' | 'destructive' | 'muted';

const statusTone: Record<SaleStatus, BadgeTone> = {
  COMPLETED: 'success',
  HELD: 'muted',
  PARTIALLY_RETURNED: 'warning',
  RETURNED: 'destructive',
};

const paymentLabel: Record<string, string> = {
  CASH: 'Cash',
  CARD: 'Card',
  MOBILE: 'Mobile',
  CREDIT: 'Credit',
  MIXED: 'Cash + Credit',
};

/** Friendly status shown in the list (derived from payment method + status). */
function viewStatus(s: SaleListItem): { key: ViewKey; label: string; tone: BadgeTone } {
  if (s.status === 'RETURNED') return { key: 'RETURN', label: 'Return', tone: 'destructive' };
  if (s.status === 'PARTIALLY_RETURNED') return { key: 'PARTIAL', label: 'Partial', tone: 'warning' };
  if (s.status === 'HELD') return { key: 'HELD', label: 'Held', tone: 'muted' };
  if (s.paymentMethod === 'CREDIT') return { key: 'DUE', label: 'Due', tone: 'destructive' };
  if (s.paymentMethod === 'MIXED') return { key: 'PARTIAL', label: 'Partial', tone: 'warning' };
  return { key: 'PAID', label: 'Paid', tone: 'success' };
}

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
const withinDays = (iso: string, days: number) =>
  Date.now() - new Date(iso).getTime() <= days * 86_400_000;

export default function SalesPage() {
  const qc = useQueryClient();
  const { show } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [openId, setOpenId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [returnQty, setReturnQty] = useState<Record<string, number>>({});

  const { data, isLoading } = useQuery({
    queryKey: ['sales', page, search],
    queryFn: () => SalesApi.list({ page, limit: 20, search: search || undefined }),
  });
  const detail = useQuery({
    queryKey: ['sale', openId],
    queryFn: () => SalesApi.get(openId!),
    enabled: !!openId,
  });

  const doReturn = useMutation({
    mutationFn: () => {
      const items = Object.entries(returnQty)
        .filter(([, q]) => q > 0)
        .map(([saleItemId, quantity]) => ({ saleItemId, quantity }));
      return SalesApi.return(openId!, { items });
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['sales'] });
      qc.invalidateQueries({ queryKey: ['sale', openId] });
      qc.invalidateQueries({ queryKey: ['stock'] });
      show(`Returned — ${formatMoney(res.refund)} refunded`);
      setReturnQty({});
    },
    onError: (e) => show(apiError(e), 'error'),
  });

  const emailReceipt = useMutation({
    mutationFn: () => SalesApi.emailReceipt(openId!),
    onSuccess: (res) => show(res.message),
    onError: (e) => show(apiError(e), 'error'),
  });

  const sale = detail.data;

  const rows = useMemo(() => {
    let list = data?.data ?? [];
    if (statusFilter !== 'ALL')
      list = list.filter((s) => viewStatus(s).key === statusFilter);
    if (paymentFilter !== 'ALL')
      list = list.filter((s) => s.paymentMethod === paymentFilter);
    if (dateFilter === 'TODAY') list = list.filter((s) => isToday(s.createdAt));
    else if (dateFilter === '7D') list = list.filter((s) => withinDays(s.createdAt, 7));
    else if (dateFilter === '30D') list = list.filter((s) => withinDays(s.createdAt, 30));
    return list;
  }, [data, statusFilter, paymentFilter, dateFilter]);

  const emailRow = async (id: string) => {
    setMenuId(null);
    try {
      const res = await SalesApi.emailReceipt(id);
      show(res.message);
    } catch (e) {
      show(apiError(e), 'error');
    }
  };

  const printRow = async (s: SaleListItem) => {
    setMenuId(null);
    try {
      const full = await SalesApi.get(s.id);
      printSale(full, 'thermal');
    } catch (e) {
      show(apiError(e), 'error');
    }
  };

  return (
    <div>
      <PageHeader title="Sales" description="Transaction history and returns." />

      {/* Filter bar */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search invoice / customer"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
        <Select className="w-40" value={dateFilter} onChange={(e) => { setDateFilter(e.target.value); setPage(1); }}>
          <option value="ALL">All dates</option>
          <option value="TODAY">Today</option>
          <option value="7D">Last 7 days</option>
          <option value="30D">Last 30 days</option>
        </Select>
        <Select className="w-40" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
          <option value="ALL">All status</option>
          <option value="PAID">Paid</option>
          <option value="DUE">Due</option>
          <option value="PARTIAL">Partial</option>
          <option value="RETURN">Return</option>
          <option value="HELD">Held</option>
        </Select>
        <Select className="w-44" value={paymentFilter} onChange={(e) => { setPaymentFilter(e.target.value); setPage(1); }}>
          <option value="ALL">All payments</option>
          <option value="CASH">Cash</option>
          <option value="CARD">Card</option>
          <option value="MOBILE">Mobile</option>
          <option value="CREDIT">Credit</option>
          <option value="MIXED">Cash + Credit</option>
        </Select>
      </div>

      {isLoading ? <LoadingBlock /> :
        !data || data.data.length === 0 ? (
          <EmptyState title="No sales yet" description="Completed sales will show up here." icon={Receipt} />
        ) : (
          <>
            <Table>
              <THead>
                <TR>
                  <TH>Invoice</TH>
                  <TH>Date &amp; time</TH>
                  <TH>Customer</TH>
                  <TH>Payment</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Total</TH>
                  <TH className="text-right">Action</TH>
                </TR>
              </THead>
              <TBody>
                {rows.map((s) => {
                  const st = viewStatus(s);
                  return (
                    <TR key={s.id} className="cursor-pointer" onClick={() => { setOpenId(s.id); setReturnQty({}); }}>
                      <TD className="font-medium">{s.receiptNo}</TD>
                      <TD className="whitespace-nowrap text-muted-foreground">{formatDateTime(s.createdAt)}</TD>
                      <TD>{s.customer?.name ?? 'Walk-in'}</TD>
                      <TD className="text-muted-foreground">{paymentLabel[s.paymentMethod ?? ''] ?? s.paymentMethod ?? '—'}</TD>
                      <TD>
                        <Badge tone={st.tone} className="gap-1">
                          {st.key === 'PAID' && <Check className="h-3 w-3" />}
                          {st.label}
                        </Badge>
                      </TD>
                      <TD className="text-right font-medium tabular-nums">{formatMoney(s.total)}</TD>
                      <TD className="text-right">
                        <div className="relative inline-block">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            aria-label="Sale actions"
                            onClick={(e) => { e.stopPropagation(); setMenuId(menuId === s.id ? null : s.id); }}
                          >
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                          {menuId === s.id && (
                            <>
                              <div className="fixed inset-0 z-10" onClick={(e) => { e.stopPropagation(); setMenuId(null); }} />
                              <div className="absolute right-0 top-9 z-20 w-44 rounded-md border border-border bg-popover p-1 shadow-lg animate-fade-in">
                                <button
                                  onClick={(e) => { e.stopPropagation(); setMenuId(null); setOpenId(s.id); setReturnQty({}); }}
                                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-accent"
                                >
                                  <Eye className="h-4 w-4 text-muted-foreground" /> View details
                                </button>
                                <button
                                  onClick={(e) => { e.stopPropagation(); printRow(s); }}
                                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-accent"
                                >
                                  <Printer className="h-4 w-4 text-muted-foreground" /> Print receipt
                                </button>
                                <button
                                  onClick={(e) => { e.stopPropagation(); emailRow(s.id); }}
                                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-accent"
                                >
                                  <Mail className="h-4 w-4 text-muted-foreground" /> Email receipt
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            {rows.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">No sales match your filters.</p>
            )}
            <Pagination page={data.meta.page} pages={data.meta.pages} onPage={setPage} />
          </>
        )}

      <Dialog open={!!openId} onClose={() => setOpenId(null)} title={sale?.receiptNo ?? 'Sale'} className="max-w-2xl">
        {!sale ? <LoadingBlock /> : (() => {
          const due = Math.max(0, Number(sale.total) - Number(sale.amountPaid));
          const showPan = !!(sale.business?.showTaxIdOnBill && sale.business?.taxId);
          return (
          <div id="receipt" className="space-y-4">
            {/* Invoice header — business + bill-to */}
            <div className="flex items-start justify-between gap-4 rounded-md border border-border p-4">
              <div className="text-sm">
                <div className="text-base font-semibold">{sale.business?.name ?? sale.store?.name ?? 'Invoice'}</div>
                {sale.store?.address && <div className="text-muted-foreground">{sale.store.address}</div>}
                {sale.store?.phone && <div className="text-muted-foreground">{sale.store.phone}</div>}
                {showPan && <div className="text-muted-foreground">PAN/VAT: {sale.business?.taxId}</div>}
              </div>
              <div className="text-right text-sm">
                <div className="font-semibold">{sale.receiptNo}</div>
                <div className="text-muted-foreground">{formatDateTime(sale.createdAt)}</div>
                <div className="text-muted-foreground">Payment: {sale.paymentMethod}</div>
                {sale.prescriptionRef && <div className="text-muted-foreground">Rx: {sale.prescriptionRef}</div>}
              </div>
            </div>

            <div className="text-sm">
              <div className="text-xs uppercase text-muted-foreground">Bill to</div>
              <div className="font-medium">{sale.customer?.name ?? 'Walk-in customer'}</div>
              {sale.customer?.phone && <div className="text-muted-foreground">{sale.customer.phone}</div>}
              {sale.customer?.address && <div className="text-muted-foreground">{sale.customer.address}</div>}
            </div>

            <Table>
              <THead><TR><TH>Item</TH><TH className="text-right">Qty</TH><TH className="text-right">Price</TH><TH className="text-right">Disc</TH><TH className="text-right">Tax</TH><TH className="text-right">Total</TH></TR></THead>
              <TBody>
                {sale.items.map((it) => (
                  <TR key={it.id}>
                    <TD>
                      {it.name}
                      {it.returnedQty > 0 && <Badge tone="warning" className="ml-2">{it.returnedQty} returned</Badge>}
                    </TD>
                    <TD className="text-right">{it.quantity}</TD>
                    <TD className="text-right">{formatMoney(it.unitPrice)}</TD>
                    <TD className="text-right">{Number(it.discount) > 0 ? `- ${formatMoney(it.discount)}` : '—'}</TD>
                    <TD className="text-right">{Number(it.taxRate) || 0}%</TD>
                    <TD className="text-right">{formatMoney(it.lineTotal)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>

            <div className="flex justify-end">
              <div className="w-full max-w-xs space-y-1 text-sm">
                <div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span>{formatMoney(sale.subtotal)}</span></div>
                {Number(sale.discount) > 0 && <div className="flex justify-between text-muted-foreground"><span>Discount</span><span>- {formatMoney(sale.discount)}</span></div>}
                <div className="flex justify-between text-muted-foreground"><span>Tax</span><span>{formatMoney(sale.tax)}</span></div>
                <div className="flex justify-between border-t border-border pt-1 text-base font-semibold"><span>Total</span><span>{formatMoney(sale.total)}</span></div>
                <div className="flex justify-between text-muted-foreground"><span>Paid</span><span>{formatMoney(sale.amountPaid)}</span></div>
                {due > 0 && <div className="flex justify-between font-medium text-destructive"><span>Balance due</span><span>{formatMoney(due)}</span></div>}
              </div>
            </div>

            {sale.status !== 'RETURNED' && (
              <ReturnSection sale={sale} returnQty={returnQty} setReturnQty={setReturnQty} />
            )}
          </div>
          );
        })()}
        <DialogFooter>
          {sale && (
            <>
              <Button variant="outline" onClick={() => printSale(sale, 'thermal')}>
                <Printer className="h-4 w-4" /> Receipt
              </Button>
              <Button variant="outline" onClick={() => printSale(sale, 'a4')}>
                <FileDown className="h-4 w-4" /> Export PDF
              </Button>
              <Button variant="outline" loading={emailReceipt.isPending} onClick={() => emailReceipt.mutate()}>
                <Mail className="h-4 w-4" /> Email
              </Button>
            </>
          )}
          {sale && sale.status !== 'RETURNED' && (
            <Button
              variant="destructive"
              disabled={Object.values(returnQty).every((q) => !q)}
              loading={doReturn.isPending}
              onClick={() => doReturn.mutate()}
            >
              <Undo2 className="h-4 w-4" /> Process return
            </Button>
          )}
        </DialogFooter>
      </Dialog>
    </div>
  );
}

function ReturnSection({
  sale,
  returnQty,
  setReturnQty,
}: {
  sale: Sale;
  returnQty: Record<string, number>;
  setReturnQty: (v: Record<string, number>) => void;
}) {
  const returnable = sale.items.filter((it) => it.quantity - it.returnedQty > 0);
  if (returnable.length === 0) return null;
  return (
    <details className="rounded-md border border-border p-3">
      <summary className="cursor-pointer text-sm font-medium">Return items</summary>
      <div className="mt-3 space-y-2">
        {returnable.map((it) => {
          const max = it.quantity - it.returnedQty;
          return (
            <div key={it.id} className="flex items-center gap-2 text-sm">
              <span className="flex-1 truncate">{it.name}</span>
              <span className="text-xs text-muted-foreground">max {max}</span>
              <Input type="number" min="0" max={max} className="h-8 w-20"
                value={returnQty[it.id] ?? 0}
                onChange={(e) =>
                  setReturnQty({ ...returnQty, [it.id]: Math.min(max, Math.max(0, Number(e.target.value))) })
                } />
            </div>
          );
        })}
      </div>
    </details>
  );
}