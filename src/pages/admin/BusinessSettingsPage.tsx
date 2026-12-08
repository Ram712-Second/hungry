import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Loader2, PlugZap } from "lucide-react";
import type { BusinessSettings } from "@/types";
import { businessService } from "@/services/businessService";
import { activeBusinessId } from "@/services/context";
import { useTheme } from "@/components/shared/ThemeProvider";
import { PageHeader } from "@/components/shared/PageHeader";
import { SettingsSection } from "@/components/shared/SettingsSection";
import { ToggleRow } from "@/components/shared/ToggleRow";
import { FormField } from "@/components/shared/FormField";
import { ImageUpload } from "@/components/shared/ImageUpload";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/helpers";

/** Business settings page (section 7.8): branding, ordering, payments, notifications, danger zone. */
export default function BusinessSettingsPage() {
  const businessId = activeBusinessId();
  const { setBrandColor } = useTheme();

  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [secretDraft, setSecretDraft] = useState("");
  const [webhookSecretDraft, setWebhookSecretDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [confirmPause, setConfirmPause] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const current = await businessService.getSettings(businessId);
      setSettings(current);
      setBrandColor(current.brandColor);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [businessId, setBrandColor]);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = (partial: Partial<BusinessSettings>) => {
    setSettings((prev) => (prev ? { ...prev, ...partial } : prev));
  };

  const save = async (partial?: Partial<BusinessSettings>) => {
    if (!settings) return;
    setSaving(true);
    try {
      const keyId = settings.razorpayKeyId.trim();
      const keySecret = secretDraft.trim();
      const webhookSecret = webhookSecretDraft.trim();

      // Secrets are written through the Edge Function and never stored in the
      // browser. Both secrets are required together with the key id.
      if (keySecret || webhookSecret) {
        if (!keyId || !keySecret || !webhookSecret) {
          throw new Error("Enter the key id, key secret and webhook secret together.");
        }
        await businessService.savePaymentKeys({ keyId, keySecret, webhookSecret });
        setSecretDraft("");
        setWebhookSecretDraft("");
      }

      const next: BusinessSettings = {
        ...settings,
        ...partial,
        razorpaySecretSet: settings.razorpaySecretSet || Boolean(keySecret),
      };
      const saved = await businessService.saveSettings(next);
      if (keySecret) {
        setSettings(await businessService.getSettings(settings.businessId));
      } else {
        setSettings(saved);
      }
      toast.success("Settings saved");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const testConnection = async () => {
    setTesting(true);
    try {
      const result = await businessService.testPaymentConnection();
      toast.success(result.message);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setTesting(false);
    }
  };

  const patchHour = (index: number, changes: Partial<BusinessSettings["openingHours"][number]>) => {
    setSettings((prev) =>
      prev
        ? { ...prev, openingHours: prev.openingHours.map((row, i) => (i === index ? { ...row, ...changes } : row)) }
        : prev,
    );
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Business settings" subtitle="Branding, ordering, payments and notifications" />
        <LoadingSkeleton variant="list" count={4} />
      </div>
    );
  }

  if (error || !settings) {
    return (
      <div className="space-y-6">
        <PageHeader title="Business settings" subtitle="Branding, ordering, payments and notifications" />
        <ErrorState description={error ?? "We couldn't load your business settings."} onRetry={() => void load()} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business settings"
        subtitle="Branding, ordering, payments and notifications"
        help="Each card saves on its own. Brand colour changes preview live across the app."
      />

      <SettingsSection
        title="Profile and branding"
        description="How your business looks to customers."
        onSave={() => void save()}
        saving={saving}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Business name" htmlFor="settings-name">
            <Input
              id="settings-name"
              value={settings.name}
              onChange={(event) => patch({ name: event.target.value })}
            />
          </FormField>
          <FormField label="Brand colour" htmlFor="settings-brand" hint="Used on buttons and highlights.">
            <div className="flex items-center gap-3">
              <input
                id="settings-brand"
                type="color"
                value={settings.brandColor}
                onChange={(event) => {
                  patch({ brandColor: event.target.value });
                  setBrandColor(event.target.value);
                }}
                className="h-10 w-14 cursor-pointer rounded-md border bg-background p-1"
                aria-label="Brand colour"
              />
              <Input
                value={settings.brandColor}
                onChange={(event) => {
                  const value = event.target.value;
                  patch({ brandColor: value });
                  if (/^#[0-9a-fA-F]{6}$/.test(value)) setBrandColor(value);
                }}
                className="w-32 font-mono uppercase"
                aria-label="Brand colour hex"
              />
              <span className="rounded-md px-3 py-2 text-sm font-medium text-white" style={{ backgroundColor: settings.brandColor }}>
                Preview
              </span>
            </div>
          </FormField>
        </div>

        <FormField label="Logo" hint="Square images work best.">
          <ImageUpload
            value={settings.logoUrl}
            onChange={(url) => patch({ logoUrl: url })}
            businessId={settings.businessId}
            folder=""
            fileName="logo"
          />
        </FormField>

        <FormField label="Welcome message" htmlFor="settings-welcome" hint="Shown at the top of your customer menu.">
          <Textarea
            id="settings-welcome"
            rows={2}
            value={settings.welcomeMessage}
            onChange={(event) => patch({ welcomeMessage: event.target.value })}
          />
        </FormField>
      </SettingsSection>

      <SettingsSection
        title="Ordering"
        description="When and how customers can place orders."
        onSave={() => void save()}
        saving={saving}
      >
        <ToggleRow
          label="Accepting orders"
          description="Turn off to pause new orders without taking the menu down."
          checked={settings.acceptingOrders}
          onCheckedChange={(checked) => patch({ acceptingOrders: checked })}
        />

        <div className="space-y-2">
          <p className="text-sm font-medium">Opening hours</p>
          <div className="space-y-2">
            {settings.openingHours.map((row, index) => (
              <div key={row.day} className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
                <span className="w-24 shrink-0 text-sm font-medium">{row.day}</span>
                <Input
                  type="time"
                  value={row.open}
                  disabled={row.closed}
                  onChange={(event) => patchHour(index, { open: event.target.value })}
                  className="h-9 w-32"
                  aria-label={`${row.day} opening time`}
                />
                <span className="text-muted-foreground">to</span>
                <Input
                  type="time"
                  value={row.close}
                  disabled={row.closed}
                  onChange={(event) => patchHour(index, { close: event.target.value })}
                  className="h-9 w-32"
                  aria-label={`${row.day} closing time`}
                />
                <label className="ml-auto flex items-center gap-2 text-xs font-medium">
                  <Switch
                    checked={row.closed}
                    onCheckedChange={(checked) => patchHour(index, { closed: checked })}
                    aria-label={`${row.day} closed`}
                  />
                  Closed
                </label>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Unpaid-order timeout (minutes)"
            htmlFor="settings-timeout"
            hint="Unpaid orders are released after this."
          >
            <Input
              id="settings-timeout"
              type="number"
              min={5}
              max={60}
              value={settings.unpaidOrderTimeoutMinutes}
              onChange={(event) => patch({ unpaidOrderTimeoutMinutes: Number(event.target.value) })}
            />
          </FormField>
          <FormField label="Pickup instructions" htmlFor="settings-pickup">
            <Textarea
              id="settings-pickup"
              rows={2}
              value={settings.pickupInstructions}
              onChange={(event) => patch({ pickupInstructions: event.target.value })}
            />
          </FormField>
        </div>
      </SettingsSection>

      <SettingsSection
        title="Payments"
        description="Razorpay keys used to collect online payments."
        onSave={() => void save()}
        saving={saving}
        footer={
          <div className="mr-auto flex items-center gap-2 text-sm">
            {settings.paymentConnected ? (
              <Badge className="gap-1 bg-status-ready/15 text-status-ready hover:bg-status-ready/15">
                <CheckCircle2 className="h-3 w-3" />
                Connected
              </Badge>
            ) : (
              <Badge variant="secondary">Not connected</Badge>
            )}
            {settings.lastSettlementNote ? (
              <span className="text-xs text-muted-foreground">{settings.lastSettlementNote}</span>
            ) : null}
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Razorpay key id" htmlFor="settings-keyid">
            <Input
              id="settings-keyid"
              value={settings.razorpayKeyId}
              onChange={(event) => patch({ razorpayKeyId: event.target.value })}
              placeholder="rzp_test_…"
            />
          </FormField>
          <FormField
            label="Razorpay secret"
            htmlFor="settings-secret"
            hint={settings.razorpaySecretSet ? "A secret is saved and never shown again." : "Enter the secret key once."}
          >
            <Input
              id="settings-secret"
              type="password"
              value={secretDraft}
              onChange={(event) => setSecretDraft(event.target.value)}
              placeholder={settings.razorpaySecretSet ? "•••••••••••••••• (saved)" : "Secret key"}
              autoComplete="off"
            />
          </FormField>
          <FormField
            label="Razorpay webhook secret"
            htmlFor="settings-webhook-secret"
            hint="Copy it from the Razorpay dashboard webhook settings."
          >
            <Input
              id="settings-webhook-secret"
              type="password"
              value={webhookSecretDraft}
              onChange={(event) => setWebhookSecretDraft(event.target.value)}
              placeholder="Webhook secret"
              autoComplete="off"
            />
          </FormField>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void testConnection()} disabled={testing}>
            {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />}
            Test connection
          </Button>
          <span className="text-xs text-muted-foreground">Makes a harmless read against Razorpay.</span>
        </div>
      </SettingsSection>

      <SettingsSection
        title="Notifications"
        description="How your team is alerted about new orders."
        onSave={() => void save()}
        saving={saving}
      >
        <ToggleRow
          label="Sound alert on new orders"
          description="Plays a chime on the kitchen screen when an order arrives."
          checked={settings.notificationSound}
          onCheckedChange={(checked) => patch({ notificationSound: checked })}
        />
        <ToggleRow
          label="SMS updates"
          description="Coming soon — send SMS updates to customers."
          checked={settings.notificationSms}
          disabled
          onCheckedChange={() => undefined}
        />
      </SettingsSection>

      <SettingsSection
        title="Danger zone"
        description="Pause your business temporarily."
        className="border-destructive/40"
        footer={
          <div className="mr-auto flex items-center gap-2 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4" />
            {settings.paused ? "Your business is paused." : "Pausing stops all new orders."}
          </div>
        }
      >
        <Button
          type="button"
          variant={settings.paused ? "outline" : "destructive"}
          onClick={() => setConfirmPause(true)}
        >
          {settings.paused ? "Resume business" : "Pause business"}
        </Button>
      </SettingsSection>

      <ConfirmDialog
        open={confirmPause}
        onOpenChange={setConfirmPause}
        title={settings.paused ? "Resume your business?" : "Pause your business?"}
        description={
          settings.paused ? (
            <span>Customers will be able to place orders again.</span>
          ) : (
            <span>Customers will see a closed message and cannot place new orders until you resume.</span>
          )
        }
        confirmLabel={settings.paused ? "Resume" : "Pause business"}
        destructive={!settings.paused}
        loading={saving}
        onConfirm={() => {
          const nextPaused = !settings.paused;
          setConfirmPause(false);
          void save({ paused: nextPaused, acceptingOrders: nextPaused ? false : true });
        }}
      />
    </div>
  );
}
