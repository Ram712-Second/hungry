import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Loader2, LogIn, Mail, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useAuth } from "@/context/AuthContext";
import { BRAND, DEMO_CREDENTIALS, ROLE_HOME } from "@/lib/constants";
import { useTheme } from "@/components/shared/ThemeProvider";

const loginSchema = z.object({
  email: z.string().min(1, "Enter your email").email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const { session, initializing, login } = useAuth();
  const { mode, toggleMode } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  if (initializing) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (session) {
    const redirectTo =
      (location.state as { from?: string } | null)?.from ?? ROLE_HOME[session.role] ?? "/";
    return <Navigate to={redirectTo} replace />;
  }

  const onSubmit = async (values: LoginValues) => {
    try {
      const next = await login(values.email, values.password);
      toast.success(`Welcome back, ${next.name.split(" ")[0]}!`);
      navigate(ROLE_HOME[next.role] ?? "/", { replace: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Sign in failed. Please try again.";
      form.setError("root", { message });
      toast.error(message);
    }
  };

  return (
    <div className="relative grid min-h-screen lg:grid-cols-2">
      <Button
        variant="ghost"
        size="icon"
        onClick={toggleMode}
        className="absolute right-3 top-3 z-10"
        aria-label={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      >
        {mode === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      </Button>

      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between bg-brown p-10 text-cream lg:flex">
        <div className="flex items-center gap-3">
          <img src="/logo.jpg" alt="" className="h-12 w-12 rounded-xl" />
          <div>
            <p className="font-heading text-lg font-semibold text-cream">{BRAND.name}</p>
            <p className="text-sm text-cream/70">{BRAND.tagline}</p>
          </div>
        </div>
        <div className="max-w-sm space-y-4">
          <h2 className="font-heading text-3xl font-semibold text-cream">
            Run your food truck from one screen.
          </h2>
          <p className="text-sm text-cream/70">
            Scan-to-order QR menus, live kitchen tickets, loyalty cards and daily sales — all in one
            place. This is a frontend demo running on dummy data.
          </p>
          <ul className="space-y-1.5 text-sm text-cream/80">
            <li>• Customer menu with no login, just a phone number</li>
            <li>• Kitchen board with New, Preparing and Ready columns</li>
            <li>• Loyalty that follows your business rules</li>
          </ul>
        </div>
        <p className="text-xs text-cream/50">
          Demo build · no real payments · dummy logins only
        </p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-background px-5 py-10">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex items-center gap-3 lg:hidden">
            <img src="/logo.jpg" alt="" className="h-10 w-10 rounded-lg" />
            <div>
              <p className="font-heading text-base font-semibold">{BRAND.name}</p>
              <p className="text-xs text-muted-foreground">{BRAND.tagline}</p>
            </div>
          </div>

          <div className="space-y-1">
            <h1 className="font-heading text-2xl font-semibold">Sign in</h1>
            <p className="text-sm text-muted-foreground">
              Owners, kitchen staff and superadmins sign in here.
            </p>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Input
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          placeholder="Your password"
                          className="pr-10"
                          {...field}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {form.formState.errors.root ? (
                <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                  {form.formState.errors.root.message}
                </p>
              ) : null}

              <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                Sign in
              </Button>

              <button
                type="button"
                className="w-full text-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                onClick={() => {
                  setForgotEmail(form.getValues("email"));
                  setForgotOpen(true);
                }}
              >
                Forgot password?
              </button>
            </form>
          </Form>

          {/* DEMO ONLY — remove this box when real auth is connected. */}
          <Card className="border-dashed">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Demo logins</CardTitle>
              <CardDescription className="text-xs">
                Tap to fill. For the demo only — remove before launch.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {DEMO_CREDENTIALS.map((cred) => (
                <button
                  key={cred.email}
                  type="button"
                  onClick={() => {
                    form.setValue("email", cred.email, { shouldValidate: true });
                    form.setValue("password", cred.password, { shouldValidate: true });
                    form.clearErrors("root");
                  }}
                  className="flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-xs transition-colors hover:border-brand hover:bg-brand/5"
                >
                  <span className="font-medium">{cred.role}</span>
                  <span className="truncate text-muted-foreground">{cred.email}</span>
                </button>
              ))}
            </CardContent>
          </Card>

          <p className="text-center text-xs text-muted-foreground">
            By signing in you agree to our{" "}
            <a href="/terms" className="underline underline-offset-2">
              Terms
            </a>{" "}
            and{" "}
            <a href="/privacy" className="underline underline-offset-2">
              Privacy Policy
            </a>
            .
          </p>
        </div>
      </div>

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Reset your password</DialogTitle>
            <DialogDescription>
              Enter your email and we'll send a reset link. This is a demo, so no email is actually
              sent.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Input
              type="email"
              placeholder="you@example.com"
              value={forgotEmail}
              onChange={(event) => setForgotEmail(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                const email = forgotEmail.trim();
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                  toast.error("Enter a valid email address first.");
                  return;
                }
                setForgotOpen(false);
                toast.success(`Link sent to ${email}`, {
                  description: "Demo only — no email is actually sent.",
                });
              }}
            >
              <Mail className="h-4 w-4" />
              Send reset link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
