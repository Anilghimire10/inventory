'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Ban, CheckCircle2 } from 'lucide-react';
import { AdminApi, apiError } from '@/lib/api';
import { Card, Badge, Spinner, Button } from '@/components/ui';
import { formatMoney, formatDate } from '@/lib/utils';

export default function BusinessDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['admin-business', id],
    queryFn: () => AdminApi.business(id),
  });

  const suspend = useMutation({
    mutationFn: (isSuspended: boolean) => AdminApi.setSuspended(id, isSuspended),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-business', id] });
      qc.invalidateQueries({ queryKey: ['admin-businesses'] });
      qc.invalidateQueries({ queryKey: ['admin-stats'] });
    },
    onError: (e) => alert(apiError(e)),
  });

  if (isLoading || !data) return <Spinner />;

  const money = (v: number | string) => formatMoney(v, data.currency);

  return (
    <div className="max-w-4xl">
      <button onClick={() => router.push('/businesses')}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to businesses
      </button>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{data.name}</h1>
            {data.isSuspended ? <Badge tone="destructive">Suspended</Badge> : <Badge tone="success">Active</Badge>}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.type} · {data.currency} · joined {formatDate(data.createdAt)}
          </p>
        </div>
        {data.isSuspended ? (
          <Button variant="primary" loading={suspend.isPending} onClick={() => suspend.mutate(false)}>
            <CheckCircle2 className="h-4 w-4" /> Reactivate
          </Button>
        ) : (
          <Button variant="destructive" loading={suspend.isPending}
            onClick={() => confirm(`Suspend "${data.name}"? Its users will be locked out.`) && suspend.mutate(true)}>
            <Ban className="h-4 w-4" /> Suspend
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Mini label="Sales value" value={money(data.totalSalesValue)} />
        <Mini label="Transactions" value={String(data.totalTransactions)} />
        <Mini label="Products" value={String(data._count.products)} />
        <Mini label="Customers" value={String(data._count.customers)} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <div className="border-b border-border p-5"><h2 className="font-semibold">Users ({data.users.length})</h2></div>
          <ul className="divide-y divide-border">
            {data.users.map((u) => (
              <li key={u.id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <div className="font-medium">{u.name}</div>
                  <div className="text-xs text-muted-foreground">{u.email}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="primary">{u.role}</Badge>
                  {!u.isActive && <Badge tone="muted">Inactive</Badge>}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <div className="border-b border-border p-5"><h2 className="font-semibold">Recent sales</h2></div>
          <ul className="divide-y divide-border">
            {data.recentSales.map((s) => (
              <li key={s.id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <div className="font-medium">{s.receiptNo}</div>
                  <div className="text-xs text-muted-foreground">{formatDate(s.createdAt)}</div>
                </div>
                <span className="font-medium">{money(s.total)}</span>
              </li>
            ))}
            {data.recentSales.length === 0 && (
              <li className="px-5 py-6 text-center text-sm text-muted-foreground">No sales yet.</li>
            )}
          </ul>
        </Card>
      </div>

      <Card className="mt-6">
        <div className="border-b border-border p-5"><h2 className="font-semibold">Stores ({data.stores.length})</h2></div>
        <ul className="divide-y divide-border">
          {data.stores.map((s) => (
            <li key={s.id} className="flex items-center justify-between px-5 py-3">
              <span className="font-medium">{s.name}</span>
              {s.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="muted">Inactive</Badge>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </Card>
  );
}
