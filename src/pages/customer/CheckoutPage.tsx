import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Gift, Loader2, PartyPopper, ShoppingBag } from "lucide-react";
import type { CartLine, LoyaltyPreview } from "@/types";
import type { CustomerMenu } from "@/services/menuService";
import { menuService } from "@/services/menuService";
import { orderService } from "@/services/orderService";
import { loyaltyService } from "@/services/loyaltyService";
import { DEFAULT_OUTLET_SLUG } from "@/services/context";
import { useCart } from "@/context/CartContext";
import { CustomerShell } from "@/components/shared/CustomerShell";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { FormField } from "@/components/shared/FormField";
import { PhoneInput, isValidIndianPhone } from "@/components/shared/PhoneInput";
import { OtpInput } from "@/components/shared/OtpInput";
import { PriceText } from "@/components/shared/PriceText";
import { MockGatewayDialog } from "@/components/customer/MockGatewayDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DUMMY_OTP } from "@/lib/constants";
import { formatINR } from "@/lib/format";
import { errorMessage } from "@/lib/helpers";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name."),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10 digit mobile number."),
});

type FormValues = z.infer<typeof schema>;

/**
 * Checkout (section 6.3): order summary, customer details, loyalty preview,
 * optional free-reward redemption with OTP, then the demo payment popup.
 */
export default function CheckoutPage() {
  const { outletSlug = DEFAULT_OUTLET_SLUG } = useParams();
  const navigate = useNavigate();
  const {
    lines,
    subtotalPaise,
    phone: savedPhone,
    setPhone,
    clear,
    hydrate,
  } = useCart();

  const [menu, setMenu] = useState<CustomerMenu | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [preview, setPreview] = useState<LoyaltyPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [redeemItemId, setRedeemItemId] = useState("");
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);

  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [gatewayError, setGatewayError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", phone: savedPhone },
  });

  const phoneValue = watch("phone");

  useEffect(() => {
    hydrate(outletSlug);
  }, [hydrate, outletSlug]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setMenu(await menuService.getMenu(outletSlug));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [outletSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  // Prefill the name from the saved phone's loyalty card, if we know them.
  useEffect(() => {
    let active = true;
    if (savedPhone && isValidIndianPhone(savedPhone)) {
      loyaltyService
        .lookup(savedPhone)
        .then((res) => {
          if (active && res.found && res.customer) setValue("name", res.customer.name);
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [savedPhone, setValue]);

  const usingReward = Boolean(redeemItemId);
  const availableRewards = preview?.availableRewards ?? [];
  const rewardLines = useMemo(() => lines.filter((line) => line.countsForLoyalty), [lines]);

  // Keep the chosen free item valid when the cart changes.
  useEffect(() => {
    if (redeemItemId && !lines.some((line) => line.itemId === redeemItemId)) setRedeemItemId("");
  }, [lines, redeemItemId]);

  const discountPaise = usingReward
    ? lines.find((line) => line.itemId === redeemItemId)?.unitPricePaise ?? 0
    : 0;
  const totalPaise = Math.max(0, subtotalPaise - discountPaise);

  // Loyalty sees the reward item as free so it never earns stamps (section 14 rule).
  const previewCart = useMemo<CartLine[]>(
    () =>
      redeemItemId
        ? lines.map((line) =>
            line.itemId === redeemItemId ? { ...line, isFreeReward: true } : line,
          )
        : lines,
    [lines, redeemItemId],
  );

  useEffect(() => {
    let active = true;
    if (!isValidIndianPhone(phoneValue) || previewCart.length === 0) {
      setPreview(null);
      return;
    }
    setPreviewLoading(true);
    const timer = setTimeout(() => {
      loyaltyService
        .previewOrder(phoneValue, previewCart)
        .then((res) => {
          if (active) setPreview(res);
        })
        .catch((err) => {
          if (active) toast.error(errorMessage(err));
        })
        .finally(() => {
          if (active) setPreviewLoading(false);
        });
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [phoneValue, previewCart]);

  const onSubmit = async (values: FormValues) => {
    if (!menu) return;
    if (usingReward && otp !== DUMMY_OTP) {
      setOtpError(`That code doesn't match. Demo OTP is ${DUMMY_OTP}.`);
      return;
    }
    setOtpError(null);
    setGatewayError(null);
    setPlacing(true);
    try {
      const order = await orderService.createOrder({
        outletId: menu.outlet.id,
        cart: lines,
        customerName: values.name.trim(),
        customerPhone: values.phone,
        paymentMethod: "upi",
        redeemRewardId: usingReward ? availableRewards[0]?.id ?? null : null,
        freeItemId: usingReward ? redeemItemId : null,
      });
      setPhone(values.phone);
      setPendingOrderId(order.id);
      setGatewayOpen(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPlacing(false);
    }
  };

  const handleSuccess = async () => {
    if (!pendingOrderId) return;
    setProcessing(true);
    setGatewayError(null);
    try {
      const order = await orderService.payOrder(pendingOrderId, true);
      setGatewayOpen(false);
      clear();
      toast.success(`Order placed! Your token is ${order.tokenNumber}.`);
      navigate(`/m/${outletSlug}/order/${order.id}`);
    } catch (err) {
      setGatewayError(errorMessage(err));
    } finally {
      setProcessing(false);
    }
  };

  const handleFailure = async () => {
    if (!pendingOrderId) return;
    setProcessing(true);
    setGatewayError(null);
    try {
      await orderService.payOrder(pendingOrderId, false);
    } catch (err) {
      // The cart is intentionally kept so the customer can retry.
      setGatewayError(errorMessage(err));
    } finally {
      setProcessing(false);
    }
  };

  const target = preview?.settings.target ?? menu?.loyalty.target ?? 7;
  const dailyCap = preview?.settings.dailyCap ?? menu?.loyalty.dailyCap ?? 2;
  const cartEmpty = !loading && !error && lines.length === 0;

  return (
    <CustomerShell
      businessName={menu?.business.name ?? "Roll & Load"}
      logoUrl={menu?.business.logoUrl}
      outletName={menu?.outlet.name}
    >
      <div className="space-y-4 px-4 py-4">
        <div>
          <h1 className="font-heading text-xl font-semibold">Checkout</h1>
          <p className="text-sm text-muted-foreground">
            Confirm your order and pay to get a token number.
          </p>
        </div>

        {loading ? (
          <LoadingSkeleton variant="list" count={4} />
        ) : error ? (
          <ErrorState description={error} onRetry={() => void load()} />
        ) : cartEmpty ? (
          <EmptyState
            icon={<ShoppingBag className="h-6 w-6" />}
            title="Your cart is empty"
            description="Add a shawarma or some fries from the menu to continue."
            action={
              <Button asChild>
                <Link to={`/m/${outletSlug}`}>Back to menu</Link>
              </Button>
            }
          />
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {/* Order summary */}
            <section className="rounded-xl border bg-card p-4">
              <h2 className="font-heading text-sm font-semibold">Order summary</h2>
              <ul className="mt-3 space-y-2">
                {lines.map((line) => {
                  const isFree = line.itemId === redeemItemId;
                  return (
                    <li key={line.itemId} className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-medium">{line.quantity} ×</span> {line.name}
                      </span>
                      <PriceText
                        paise={isFree ? 0 : line.unitPricePaise * line.quantity}
                        originalPaise={line.unitPricePaise * line.quantity}
                        freeLabel
                      />
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* Customer details */}
            <section className="space-y-4 rounded-xl border bg-card p-4">
              <h2 className="font-heading text-sm font-semibold">Your details</h2>
              <FormField label="Name" htmlFor="name" required error={errors.name?.message}>
                <Input id="name" placeholder="Your name" autoComplete="name" {...register("name")} />
              </FormField>
              <FormField
                label="Mobile number"
                htmlFor="phone"
                required
                error={errors.phone?.message}
                hint="We'll use this for your loyalty card and order updates."
              >
                <Controller
                  name="phone"
                  control={control}
                  render={({ field }) => (
                    <PhoneInput
                      id="phone"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      error={Boolean(errors.phone)}
                    />
                  )}
                />
              </FormField>
            </section>

            {/* Loyalty progress */}
            <section className="rounded-xl border border-brand/20 bg-brand/5 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-brand">
                <Gift className="h-4 w-4" />
                Loyalty
              </div>
              {preview ? (
                <div className="mt-1 space-y-1">
                  {preview.earnsReward ? (
                    <p className="flex items-center gap-1.5 text-sm font-medium text-status-ready">
                      <PartyPopper className="h-4 w-4" />
                      This order earns you a free shawarma!
                    </p>
                  ) : null}
                  <p className="text-sm">
                    This order takes you to{" "}
                    <span className="font-semibold">
                      {preview.progressAfter} of {target}
                    </span>
                    .
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Only {dailyCap} shawarmas per day count toward your card.
                  </p>
                </div>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">
                  {previewLoading
                    ? "Checking your loyalty card…"
                    : "Enter your mobile number to see your loyalty progress."}
                </p>
              )}
            </section>

            {/* Free reward */}
            {availableRewards.length > 0 ? (
              <section className="space-y-3 rounded-xl border border-yellow-accent/50 bg-yellow-accent/15 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-brown">
                  <PartyPopper className="h-4 w-4" />
                  You have a free shawarma! Use it on this order.
                </div>
                {rewardLines.length > 0 ? (
                  <>
                    <Select
                      value={redeemItemId || "none"}
                      onValueChange={(value) => {
                        setRedeemItemId(value === "none" ? "" : value);
                        setOtpError(null);
                      }}
                    >
                      <SelectTrigger className="h-11 bg-background" aria-label="Pick which shawarma is free">
                        <SelectValue placeholder="Pick which shawarma is free" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Don't use it this time</SelectItem>
                        {rewardLines.map((line) => (
                          <SelectItem key={line.itemId} value={line.itemId}>
                            {line.name} · {formatINR(line.unitPricePaise)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-brown/80">
                      A free shawarma doesn't earn stamps.
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-brown/80">
                    Add a shawarma to your order to use this reward.
                  </p>
                )}
              </section>
            ) : null}

            {/* OTP only when redeeming a reward */}
            {usingReward ? (
              <section className="space-y-2 rounded-xl border bg-card p-4">
                <h2 className="font-heading text-sm font-semibold">Confirm your reward</h2>
                <p className="text-sm text-muted-foreground">
                  Enter the code sent to your phone to use your free shawarma.
                </p>
                <OtpInput
                  value={otp}
                  onChange={(value) => {
                    setOtp(value);
                    if (otpError) setOtpError(null);
                  }}
                  error={Boolean(otpError)}
                />
                {otpError ? (
                  <p className="text-sm font-medium text-destructive">{otpError}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">Demo OTP: {DUMMY_OTP}</p>
                )}
              </section>
            ) : null}

            {/* Bill */}
            <section className="space-y-2 rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="tabular-nums">{formatINR(subtotalPaise)}</span>
              </div>
              {discountPaise > 0 ? (
                <div className="flex items-center justify-between text-sm text-status-ready">
                  <span>Free shawarma</span>
                  <span className="tabular-nums">−{formatINR(discountPaise)}</span>
                </div>
              ) : null}
              <div className="flex items-center justify-between border-t pt-2 font-heading text-base font-semibold">
                <span>To pay</span>
                <PriceText paise={totalPaise} />
              </div>
              {menu?.outlet.address ? (
                <p className="pt-1 text-xs text-muted-foreground">Pickup at {menu.outlet.name} · {menu.outlet.address}</p>
              ) : null}
            </section>

            <Button type="submit" className="h-12 w-full text-base" disabled={placing}>
              {placing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Pay now · {formatINR(totalPaise)}
            </Button>

            <p className="text-center text-xs text-muted-foreground">
              By paying you agree to our{" "}
              <Link to="/terms" className="underline underline-offset-2">
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link to="/privacy" className="underline underline-offset-2">
                Privacy Policy
              </Link>
              .
            </p>
          </form>
        )}
      </div>

      <MockGatewayDialog
        open={gatewayOpen}
        onOpenChange={setGatewayOpen}
        amountPaise={totalPaise}
        businessName={menu?.business.name}
        processing={processing}
        error={gatewayError}
        onSuccess={() => void handleSuccess()}
        onFailure={() => void handleFailure()}
      />
    </CustomerShell>
  );
}
