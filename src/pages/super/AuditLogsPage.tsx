import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import type { AuditLog, Business } from "@/types";
import { superService } from "@/services/superService";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { errorMessage, formatDate, formatTime, titleCase } from "@/lib/helpers";

/** Audit logs (section 8.6): who did what and when, with filters and details. */
export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [businessId, setBusinessId] = useState("all");
  const [actor, setActor] = useState("all");
  const [actionType, setActionType] = useState("all");
  const [selected, setSelected] = useState<AuditLog | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [logRows, businessRows] = await Promise.all([
        superService.listAuditLogs(),
        superService.listBusinesses(),
      ]);
      setLogs(logRows);
      setBusinesses(businessRows);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const businessName = useCallback(
    (id: string | null) => businesses.find((b) => b.id === id)?.name ?? "—",
    [businesses],
  );

  const actors = useMemo(() => [...new Set(logs.map((log) => log.actor))].sort(), [logs]);
  const actionTypes = useMemo(
    () => [...new Set(logs.map((log) => log.actionType).filter(Boolean) as string[])].sort(),
    [logs],
  );

  const filtered = logs.filter((log) => {
    if (businessId !== "all" && log.businessId !== businessId) return false;
    if (actor !== "all" && log.actor !== actor) return false;
    if (actionType !== "all" && log.actionType !== actionType) return false;
    return true;
  });

  const columns: DataTableColumn<AuditLog>[] = [
    {
      key: "when",
      header: "When",
      cell: (row) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {formatDate(row.at)} · {formatTime(row.at)}
        </span>
      ),
      sortValue: (row) => new Date(row.at).getTime(),
    },
    { key: "actor", header: "Who", cell: (row) => row.actor, sortValue: (row) => row.actor.toLowerCase() },
    {
      key: "action",
      header: "Action",
      cell: (row) => <span className="font-medium">{row.action}</span>,
      sortValue: (row) => row.action.toLowerCase(),
    },
    {
      key: "business",
      header: "Business",
      className: "hidden sm:table-cell",
      cell: (row) => <span className="text-muted-foreground">{businessName(row.businessId)}</span>,
      sortValue: (row) => businessName(row.businessId),
    },
    {
      key: "type",
      header: "Type",
      className: "hidden md:table-cell",
      cell: (row) => (
        <span className="text-muted-foreground">{row.actionType ? titleCase(row.actionType) : "—"}</span>
      ),
      sortValue: (row) => row.actionType ?? "",
    },
    {
      key: "details",
      header: "Details",
      className: "hidden lg:table-cell",
      cell: (row) => <span className="text-muted-foreground">{row.details}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit logs"
        subtitle="Who changed what and when"
        help="A running record of important actions across the platform. Click a row for details."
        actions={
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={filtered}
        getRowId={(row) => row.id}
        loading={loading}
        error={error}
        onRetry={() => void load()}
        filters={
          <>
            <Select value={businessId} onValueChange={setBusinessId}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All businesses</SelectItem>
                {businesses.map((business) => (
                  <SelectItem key={business.id} value={business.id}>
                    {business.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={actor} onValueChange={setActor}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All users</SelectItem>
                {actors.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={actionType} onValueChange={setActionType}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {actionTypes.map((type) => (
                  <SelectItem key={type} value={type}>
                    {titleCase(type)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
        emptyTitle="No audit entries found"
        emptyDescription="Try a different filter."
        onRowClick={(row) => setSelected(row)}
        pageSize={12}
      />

      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{selected?.action}</DialogTitle>
            <DialogDescription>Audit entry details</DialogDescription>
          </DialogHeader>
          {selected ? (
            <dl className="grid gap-3 text-sm">
              <div className="rounded-lg border p-3">
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">When</dt>
                <dd className="mt-1 font-medium">
                  {formatDate(selected.at)} · {formatTime(selected.at)}
                </dd>
              </div>
              <div className="rounded-lg border p-3">
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">Who</dt>
                <dd className="mt-1 font-medium">{selected.actor}</dd>
              </div>
              <div className="rounded-lg border p-3">
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">Business</dt>
                <dd className="mt-1 font-medium">{businessName(selected.businessId)}</dd>
              </div>
              <div className="rounded-lg border p-3">
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">Type</dt>
                <dd className="mt-1 font-medium">{selected.actionType ? titleCase(selected.actionType) : "—"}</dd>
              </div>
              <div className="rounded-lg border p-3">
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">Details</dt>
                <dd className="mt-1">{selected.details}</dd>
              </div>
            </dl>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
