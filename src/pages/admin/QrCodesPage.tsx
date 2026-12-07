import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, QrCode, RefreshCw } from "lucide-react";
import type { Outlet } from "@/types";
import { businessService } from "@/services/businessService";
import { loyaltyService } from "@/services/loyaltyService";
import { activeBusinessId, businessName } from "@/services/context";
import { PageHeader } from "@/components/shared/PageHeader";
import { FormField } from "@/components/shared/FormField";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { QRCodeCard } from "@/components/admin/QRCodeCard";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errorMessage, randomId } from "@/lib/helpers";

function ordinal(n: number): string {
  const suffixes = ["th", "st", "nd", "rd"];
  const value = n % 100;
  return `${n}${suffixes[(value - 20) % 10] ?? suffixes[value] ?? suffixes[0]}`;
}

const SLUG_PATTERN = /^[a-z0-9-]+$/;

/** QR codes page (section 7.11): a printable QR card per outlet and outlet management. */
export default function QrCodesPage() {
  const businessId = activeBusinessId();
  const name = businessName(businessId);

  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [offerText, setOfferText] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Outlet | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [slugDraft, setSlugDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [outletRows, loyalty] = await Promise.all([
        businessService.listOutlets(businessId),
        loyaltyService.getSettings(),
      ]);
      setOutlets(outletRows);
      setOfferText(
        loyalty.enabled
          ? `Scan & order · buy ${loyalty.target} items, get the ${ordinal(loyalty.target + 1)} free.`
          : null,
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  const nameError = nameDraft.trim().length >= 2 ? undefined : "Enter a name (at least 2 characters)";
  const slugError = SLUG_PATTERN.test(slugDraft) ? undefined : "Use lowercase letters, numbers and dashes only";

  const openAdd = () => {
    setEditing(null);
    setNameDraft("");
    setSlugDraft("");
    setDialogOpen(true);
  };

  const openEdit = (outlet: Outlet) => {
    setEditing(outlet);
    setNameDraft(outlet.name);
    setSlugDraft(outlet.slug);
    setDialogOpen(true);
  };

  const onNameChange = (value: string) => {
    setNameDraft(value);
    if (!editing) {
      setSlugDraft(
        value
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, ""),
      );
    }
  };

  const saveOutlet = async () => {
    if (nameError || slugError) return;
    setSaving(true);
    try {
      const payload: Outlet = {
        id: editing?.id ?? `o_${randomId()}`,
        businessId,
        name: nameDraft.trim(),
        slug: slugDraft.trim(),
        address: editing?.address ?? "",
        isOpen: editing?.isOpen ?? true,
      };
      await businessService.saveOutlet(payload);
      toast.success(editing ? "Outlet updated" : "Outlet added");
      setDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const header = (
    <PageHeader
      title="QR codes"
      subtitle="Print a code for each outlet"
      help="Customers scan a code to open that outlet's menu. Download the image or print a card."
      actions={
        <>
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button onClick={openAdd}>
            <Plus className="h-4 w-4" />
            Add outlet
          </Button>
        </>
      }
    />
  );

  return (
    <div className="space-y-6">
      {header}

      {loading ? (
        <LoadingSkeleton variant="cards" count={4} />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : outlets.length === 0 ? (
        <EmptyState
          icon={<QrCode className="h-6 w-6" />}
          title="No outlets yet"
          description="Add an outlet to generate its QR code."
          action={
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" />
              Add outlet
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {outlets.map((outlet) => (
            <QRCodeCard
              key={outlet.id}
              outlet={outlet}
              businessName={name}
              offerText={offerText}
              onEdit={openEdit}
            />
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit outlet" : "Add outlet"}</DialogTitle>
            <DialogDescription>
              The slug is the last part of the customer menu link, e.g. /m/{slugDraft || "truck1"}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <FormField label="Outlet name" htmlFor="outlet-name" required error={nameDraft ? nameError : undefined}>
              <Input
                id="outlet-name"
                value={nameDraft}
                onChange={(event) => onNameChange(event.target.value)}
                placeholder="Truck 3"
              />
            </FormField>
            <FormField label="Slug" htmlFor="outlet-slug" required error={slugDraft ? slugError : undefined} hint="Lowercase letters, numbers and dashes.">
              <Input
                id="outlet-slug"
                value={slugDraft}
                onChange={(event) => setSlugDraft(event.target.value.toLowerCase())}
                placeholder="truck3"
                className="font-mono"
              />
            </FormField>
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void saveOutlet()} disabled={saving || Boolean(nameError) || Boolean(slugError)}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {editing ? "Save outlet" : "Add outlet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
