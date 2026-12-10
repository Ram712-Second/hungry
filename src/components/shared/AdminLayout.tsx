import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, Menu, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAuth } from "@/context/AuthContext";
import { BRAND } from "@/lib/constants";
import { titleCase } from "@/lib/helpers";
import type { NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { useTheme } from "./ThemeProvider";
import { SkipLink } from "./SkipLink";
import { OrderAlertButton } from "./OrderAlertButton";

function BrandMark() {
  return (
    <div className="flex items-center gap-2">
      <img src="/logo.jpg" alt="" className="h-8 w-8 rounded-md" />
      <div className="leading-tight">
        <p className="font-heading text-sm font-semibold">{BRAND.name}</p>
        <p className="text-[11px] text-muted-foreground">{BRAND.tagline}</p>
      </div>
    </div>
  );
}

function NavList({ nav, onNavigate }: { nav: NavItem[]; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="space-y-1 px-2">
      {nav.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-brand/10 text-brand"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )
          }
        >
          <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

/**
 * Sidebar + top bar + mobile slide-out menu + user menu.
 * Used by every owner and superadmin page.
 */
export function AdminLayout({ nav }: { nav: NavItem[] }) {
  const { session, logout } = useAuth();
  const { mode, toggleMode } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSignOut = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-muted/30">
      <SkipLink />

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-background lg:flex">
        <div className="flex h-16 items-center px-4">
          <BrandMark />
        </div>
        <Separator />
        <ScrollArea className="flex-1 py-4">
          <NavList nav={nav} />
        </ScrollArea>
        <Separator />
        <div className="space-y-2 p-3">
          <div className="px-1">
            <p className="truncate text-sm font-medium">{session?.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {session ? titleCase(session.role) : ""}
            </p>
          </div>
          <Button variant="outline" size="sm" className="w-full justify-start" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </div>
      </aside>

      {/* Main column */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur sm:px-4">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <div className="flex h-16 items-center px-4">
                <BrandMark />
              </div>
              <Separator />
              <ScrollArea className="h-[calc(100vh-8rem)] py-4">
                <NavList nav={nav} onNavigate={() => setMobileOpen(false)} />
              </ScrollArea>
            </SheetContent>
          </Sheet>

          <div className="lg:hidden">
            <BrandMark />
          </div>

          <div className="ml-auto flex items-center gap-1">
            <OrderAlertButton />
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleMode}
              aria-label={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {mode === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-1 px-2">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-brand/15 text-xs font-semibold text-brand">
                    {session?.name?.slice(0, 1).toUpperCase() ?? "U"}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel className="flex flex-col">
                  <span>{session?.name}</span>
                  <span className="text-xs font-normal text-muted-foreground">{session?.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate("/login")}>Switch account</DropdownMenuItem>
                <DropdownMenuItem onSelect={handleSignOut} className="text-destructive">
                  <LogOut className="h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl px-3 py-4 outline-none sm:px-4 sm:py-6"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
