import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Download, Eye, MoreHorizontal, RefreshCw, RotateCcw, XCircle } from "lucide-react";
import type { Order, OrderStatus } from "@/types";
import { orderService } from "@/services/orderService";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { OrderDetailSheet } from "@/components/admin/OrderDetailSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatINR } from "@/lib/format";
import { errorMessage, formatTime, todayISO } from "@/lib/helpers";

const STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  { value: "paid", label: "New" },
  { value: "preparing", label: "Preparing" },
  { value: "ready", label: "Ready" },
  { value: "collected", label: "Collected" },
  { value: "pending_payment", label: "Awaiting payment" },
  { value: "cancelled", label: "Cancelled" },
  { value: "refunded", label: "Refunded" },
];

type StatusFilter = OrderStatus | "all";
type ConfirmKind = "cancel" | "refund";

/** Counts toward sales (a paid order that was not cancelled or refunded). */
const SALE_STATUSES: OrderStatus[] = ["paid", "preparing", "ready", "collected"];

/** Orders page (section 7.4): filters, table, detail sheet, cancel / refund and CSV export. */
export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [date, setDate] = useState(todayISO());
  const [status, setStatus] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");

  const [selected, setSelected] = useState<Order | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirm, setConfirm] = useState<{ kind: ConfirmKind; order: Order } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await orderService.listOrders({
        date: date || undefined,
        status,
      });
      setOrders(rows);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [date, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return orders;
    return orders.filter(
      (order) =>
        order.customerPhone.includes(term) ||
        String(order.tokenNumber).includes(term) ||
        order.id.toLowerCase().includes(term),
    );
  }, [orders, search]);

  const totals = useMemo(() => {
    const sales = visible
      .filter((order) => SALE_STATUSES.includes(order.status))
      .reduce((sum, order) => sum + order.totalPaise, 0);
    const refunds = visible
      .filter((order) => order.status === "refunded")
      .reduce((sum, order) => sum + order.totalPaise, 0);
    return { sales, refunds };
  }, [visible]);

  const openDetail = (order: Order) => {
    setSelected(order);
    setSheetOpen(true);
  };

  const runConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      const updated =
        confirm.kind === "cancel"
          ? await orderService.cancelOrder(confirm.order.id)
          : await orderService.refundOrder(confirm.order.id);
      setOrders((prev) => prev.map((order) => (order.id === updated.id ? updated : order)));
      setSelected((prev) => (prev && prev.id === updated.id ? updated : prev));
      toast.success(
        confirm.kind === "cancel"
          ? `Order #${updated.tokenNumber} cancelled`
          : `Order #${updated.tokenNumber} marked refunded`,
      );
      setConfirm(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    if (!visible.length) {
      toast.error("There is nothing to export.");
      return;
    }
    const header = ["Token", "Date", "Time", "Customer", "Phone", "Items", "Total (INR)", "Status"];
    const rows = visible.map((order) => [
      order.tokenNumber,
      order.orderDate,
      formatTime(order.paidAt ?? order.createdAt),
      order.customerName,
      order.customerPhone,
      order.items.map((item) => `${item.quantity}x ${item.nameSnapshot}`).join("; "),
      (order.totalPaise / 100).toFixed(2),
      order.status,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `orders-${date || "all"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Orders exported to CSV");
  };

  const columns: DataTableColumn<Order>[] = [
    {
      key: "token",
      header: "Token",
      cell: (order) => <span className="font-semibold tabular-nums">#{order.tokenNumber}</span>,
      sortValue: (order) => order.tokenNumber,
    },
    {
      key: "time",
      header: "Time",
      cell: (order) => formatTime(order.paidAt ?? order.createdAt),
      sortValue: (order) => new Date(order.paidAt ?? order.createdAt).getTime(),
    },
    {
      key: "phone",
      header: "Phone",
      cell: (order) => <span className="tabular-nums text-muted-foreground">{order.customerPhone}</span>,
      className: "hidden sm:table-cell",
    },
    {
      key: "items",
      header: "Items",
      cell: (order) => {
        const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
        return (
          <span className="line-clamp-1 max-w-[16rem] text-muted-foreground">
            {units} item{units === 1 ? "" : "s"} ·{" "}
            {order.items.map((item) => item.nameSnapshot).join(", ")}
          </span>
        );
      },
      className: "hidden md:table-cell",
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      cell: (order) => <span className="tabular-nums">{formatINR(order.totalPaise)}</span>,
      sortValue: (order) => order.totalPaise,
    },
    {
      key: "status",
      header: "Status",
      cell: (order) => <StatusBadge kind="order" status={order.status} />,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Orders"
        subtitle="Every order from this outlet"
        help="Search by phone or token, filter by date and status, then open an order for its full detail."
      />

      <DataTable
        columns={columns}
        data={visible}
        getRowId={(order) => order.id}
        loading={loading}
        error={error}
        onRetry={() => void load()}
        searchable
        searchPlaceholder="Search phone, token or order id"
        searchValue={search}
        onSearchChange={setSearch}
        onRowClick={openDetail}
        emptyTitle="No orders found"
        emptyDescription="Try a different date or status, or clear the filters."
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={date}
              max={todayISO()}
              onChange={(event) => setDate(event.target.value)}
              className="h-10 w-40"
              aria-label="Filter by date"
            />
            <Select value={status} onValueChange={(value) => setStatus(value as StatusFilter)}>
              <SelectTrigger className="h-10 w-44" aria-label="Filter by status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {STATUS_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {date ? (
              <Button variant="ghost" size="sm" onClick={() => setDate("")}>
                Show all dates
              </Button>
            ) : null}
          </div>
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </>
        }
        rowActions={(order) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Order actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => openDetail(order)}>
                <Eye className="h-4 w-4" />
                View details
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={["cancelled", "refunded", "collected"].includes(order.status)}
                onSelect={() => setConfirm({ kind: "cancel", order })}
              >
                <XCircle className="h-4 w-4" />
                Cancel order
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={order.status === "refunded" || order.status === "pending_payment"}
                onSelect={() => setConfirm({ kind: "refund", order })}
              >
                <RotateCcw className="h-4 w-4" />
                Mark refunded
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        footer={
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
            <span>
              <span className="text-muted-foreground">Orders:</span>{" "}
              <span className="font-semibold tabular-nums">{visible.length}</span>
            </span>
            <span>
              <span className="text-muted-foreground">Sales:</span>{" "}
              <span className="font-semibold tabular-nums">{formatINR(totals.sales)}</span>
            </span>
            <span>
              <span className="text-muted-foreground">Refunds:</span>{" "}
              <span className="font-semibold tabular-nums">{formatINR(totals.refunds)}</span>
            </span>
          </div>
        }
      />

      <OrderDetailSheet
        order={selected}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        busy={busy}
        onCancel={(order) => setConfirm({ kind: "cancel", order })}
        onRefund={(order) => setConfirm({ kind: "refund", order })}
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={confirm?.kind === "cancel" ? "Cancel this order?" : "Mark this order as refunded?"}
        description={
          confirm ? (
            <span>
              Order <span className="font-semibold">#{confirm.order.tokenNumber}</span> for{" "}
              {confirm.order.customerName} ({formatINR(confirm.order.totalPaise)}).{" "}
              {confirm.kind === "cancel"
                ? "The customer will see it as cancelled."
                : "This records a refund for the order."}
            </span>
          ) : null
        }
        confirmLabel={confirm?.kind === "cancel" ? "Cancel order" : "Mark refunded"}
        destructive
        loading={busy}
        onConfirm={() => void runConfirm()}
      />
    </div>
  );
}
