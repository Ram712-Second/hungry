import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { KeyRound, MoreHorizontal, Pencil, Plus, RefreshCw, UserX } from "lucide-react";
import type { StaffUser } from "@/types";
import { businessService } from "@/services/businessService";
import { activeBusinessId } from "@/services/context";
import { authService } from "@/services/authService";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { StaffDialog } from "@/components/admin/StaffDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { errorMessage } from "@/lib/helpers";
import { cn } from "@/lib/utils";

/** Staff page (section 7.9): team members, roles, deactivate and reset password. */
export default function StaffPage() {
  const businessId = activeBusinessId();
  const currentUserId = authService.currentUser()?.userId ?? "";

  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<StaffUser | null>(null);
  const [confirm, setConfirm] = useState<StaffUser | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await businessService.listStaff(businessId);
      setStaff(rows);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (member: StaffUser) => {
    setEditing(member);
    setDialogOpen(true);
  };

  const deactivate = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      const updated = await businessService.deactivateStaff(confirm.id);
      setStaff((prev) => prev.map((row) => (row.id === updated.id ? { ...row, ...updated } : row)));
      toast.success(`${updated.name} deactivated`);
      setConfirm(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (member: StaffUser) => {
    try {
      const result = await businessService.resetStaffPassword(member.id);
      toast.success(`Password reset link sent to ${result.sentTo}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const columns: DataTableColumn<StaffUser>[] = [
    {
      key: "name",
      header: "Name",
      cell: (member) => (
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-semibold text-brand">
            {member.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="font-medium">{member.name}</span>
        </div>
      ),
      sortValue: (member) => member.name.toLowerCase(),
    },
    {
      key: "email",
      header: "Email",
      cell: (member) => <span className="text-muted-foreground">{member.email}</span>,
      className: "hidden sm:table-cell",
      sortValue: (member) => member.email.toLowerCase(),
    },
    {
      key: "role",
      header: "Role",
      cell: (member) => (
        <Badge variant={member.role === "owner" ? "default" : "secondary"} className="capitalize">
          {member.role}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (member) => (
        <span className={cn("inline-flex items-center gap-1.5 text-sm", member.active ? "text-status-ready" : "text-muted-foreground")}>
          <span className={cn("h-2 w-2 rounded-full", member.active ? "bg-status-ready" : "bg-muted-foreground")} />
          {member.active ? "Active" : "Inactive"}
        </span>
      ),
    },
    {
      key: "orders",
      header: "Orders today",
      align: "right",
      cell: (member) => <span className="tabular-nums text-muted-foreground">{member.ordersToday ?? 0}</span>,
      sortValue: (member) => member.ordersToday ?? 0,
      className: "hidden md:table-cell",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff"
        subtitle="Your team and their access"
        help="Add team members, change roles, reset passwords or deactivate access."
        actions={
          <>
            <Button variant="outline" onClick={() => void load()}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" />
              Add staff
            </Button>
          </>
        }
      />

      <DataTable
        columns={columns}
        data={staff}
        getRowId={(member) => member.id}
        loading={loading}
        error={error}
        onRetry={() => void load()}
        searchable
        searchPlaceholder="Search name or email"
        emptyTitle="No staff yet"
        emptyDescription="Add your first team member to give them kitchen access."
        emptyAction={
          <Button onClick={openAdd}>
            <Plus className="h-4 w-4" />
            Add staff
          </Button>
        }
        rowActions={(member) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Staff actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                disabled={member.role === "owner" && member.id !== currentUserId}
                onSelect={() => openEdit(member)}
              >
                <Pencil className="h-4 w-4" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={member.role === "owner" && member.id !== currentUserId}
                onSelect={() => void resetPassword(member)}
              >
                <KeyRound className="h-4 w-4" />
                Reset password
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!member.active || member.id === currentUserId || member.role === "owner"}
                onSelect={() => setConfirm(member)}
                className="text-destructive"
              >
                <UserX className="h-4 w-4" />
                Deactivate
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      />

      <StaffDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        staff={editing}
        businessId={businessId}
        onSaved={() => void load()}
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title="Deactivate this staff member?"
        description={
          confirm ? (
            <span>
              <span className="font-semibold">{confirm.name}</span> will no longer be able to sign in. You can add
              them again later.
            </span>
          ) : null
        }
        confirmLabel="Deactivate"
        destructive
        loading={busy}
        onConfirm={() => void deactivate()}
      />
    </div>
  );
}
