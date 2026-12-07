import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Ban, CheckCircle2, Eye, MoreHorizontal, Plus, RefreshCw, Trash2 } from "lucide-react";
import type { BusinessStatus, Plan } from "@/types";
import { superService, type BusinessRow } from "@/services/superService";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { BusinessDialog } from "@/components/super/BusinessDialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatINR } from "@/lib/format";
import { errorMessage, formatDate } from "@/lib/helpers";

type StatusFilter = BusinessStatus | "all";

/** Businesses list (section 8.2): every tenant with search, filters and actions. */
export default function BusinessesPage() {
  const navigate = useNavigate();

  const [rows, setRows] = useState<BusinessRow[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<BusinessRow | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "suspend" | "delete"; business: BusinessRow } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [businesses, planRows] = await Promise.all([superService.listBusinesses(), superService.listPlans()]);
      setRows(businesses);
      setPlans(planRows);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = rows.filter((row) => {
    if (status !== "all" && row.status !== status) return false;
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      row.name.toLowerCase().includes(term) ||
      row.ownerName.toLowerCase().includes(term) ||
      row.slug.toLowerCase().includes(term)
    );
  });

  const setStatusFor = async (business: BusinessRow, next: BusinessStatus, message: string) => {
    setBusy(true);
    try {
      const updated = await superService.setBusinessStatus(business.id, next);
      setRows((prev) => prev.map((row) => (row.id === updated.id ? { ...row, ...updated } : row)));
      toast.success(message);
      setConfirm(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      await superService.deleteBusiness(confirm.business.id);
      toast.success(`${confirm.business.name} deleted`);
      setConfirm(null);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const columns: DataTableColumn<BusinessRow>[] = [
    {
      key: "name",
      header: "Business",
      cell: (row) => (
        <div className="flex items-center gap-2.5">
          <img src={row.logoUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
          <div className="min-w-0">
            <p className="truncate font-medium">{row.name}</p>
            <p className="truncate text-xs text-muted-foreground">/m/{row.slug}</p>
          </div>
        </div>
      ),
      sortValue: (row) => row.name.toLowerCase(),
    },
    {
      key: "owner",
      header: "Owner",
      cell: (row) => <span className="text-muted-foreground">{row.ownerName}</span>,
      className: "hidden sm:table-cell",
      sortValue: (row) => row.ownerName.toLowerCase(),
    },
    { key: "plan", header: "Plan", cell: (row) => row.planName, sortValue: (row) => row.planName },
    {
      key: "status",
      header: "Status",
      cell: (row) => <StatusBadge kind="business" status={row.status} />,
      sortValue: (row) => row.status,
    },
    {
      key: "outlets",
      header: "Outlets",
      align: "right",
      cell: (row) => <span className="tabular-nums text-muted-foreground">{row.outletCount}</span>,
      sortValue: (row) => row.outletCount,
      className: "hidden md:table-cell",
    },
    {
      key: "sales",
      header: "Sales this month",
      align: "right",
      cell: (row) => <span className="tabular-nums">{formatINR(row.salesThisMonthPaise)}</span>,
      sortValue: (row) => row.salesThisMonthPaise,
    },
    {
      key: "orders",
      header: "Orders",
      align: "right",
      cell: (row) => <span className="tabular-nums text-muted-foreground">{row.ordersThisMonth}</span>,
      sortValue: (row) => row.ordersThisMonth,
      className: "hidden lg:table-cell",
    },
    {
      key: "created",
      header: "Created",
      cell: (row) => <span className="text-muted-foreground">{formatDate(row.createdAt)}</span>,
      sortValue: (row) => new Date(row.createdAt).getTime(),
      className: "hidden xl:table-cell",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Businesses"
        subtitle="Every business on the platform"
        help="Approve new signups, suspend accounts and review monthly performance."
        actions={
          <>
            <Button variant="outline" onClick={() => void load()}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add business
            </Button>
          </>
        }
      />

      <DataTable
        columns={columns}
        data={filtered}
        getRowId={(row) => row.id}
        loading={loading}
        error={error}
        onRetry={() => void load()}
        searchable
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search name, owner or slug"
        filters={
          <Select value={status} onValueChange={(value) => setStatus(value as StatusFilter)}>
            <SelectTrigger className="w-full sm:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
            </SelectContent>
          </Select>
        }
        emptyTitle="No businesses found"
        emptyDescription="Try a different filter, or add a new business."
        onRowClick={(row) => navigate(`/super/businesses/${row.id}`)}
        rowActions={(row) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Business actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => navigate(`/super/businesses/${row.id}`)}>
                <Eye className="h-4 w-4" />
                View details
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => toast.info("Owner view is a demo stub — sign in as the owner to use /admin.")}
              >
                <Eye className="h-4 w-4" />
                View as owner
              </DropdownMenuItem>
              {row.status !== "active" ? (
                <DropdownMenuItem onSelect={() => void setStatusFor(row, "active", `${row.name} approved`)}>
                  <CheckCircle2 className="h-4 w-4" />
                  Approve
                </DropdownMenuItem>
              ) : null}
              {row.status !== "suspended" ? (
                <DropdownMenuItem onSelect={() => setConfirm({ kind: "suspend", business: row })}>
                  <Ban className="h-4 w-4" />
                  Suspend
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                onSelect={() => setConfirm({ kind: "delete", business: row })}
                className="text-destructive"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      />

      <BusinessDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        business={editing}
        plans={plans}
        onSaved={() => void load()}
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={confirm?.kind === "delete" ? "Delete this business?" : "Suspend this business?"}
        description={
          confirm ? (
            confirm.kind === "delete" ? (
              <span>
                <span className="font-semibold">{confirm.business.name}</span> and its data will be removed. This
                cannot be undone.
              </span>
            ) : (
              <span>
                <span className="font-semibold">{confirm.business.name}</span> will not be able to take orders until
                you approve it again.
              </span>
            )
          ) : null
        }
        confirmLabel={confirm?.kind === "delete" ? "Delete" : "Suspend"}
        destructive
        loading={busy}
        onConfirm={() => (confirm?.kind === "delete" ? void remove() : confirm && void setStatusFor(confirm.business, "suspended", `${confirm.business.name} suspended`))}
      />
    </div>
  );
}
