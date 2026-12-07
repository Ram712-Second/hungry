import { Link, useNavigate } from "react-router-dom";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/lib/constants";

export default function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <main className="grid min-h-screen place-items-center px-5">
      <div className="max-w-sm space-y-5 text-center">
        <div className="flex items-center justify-center gap-3">
          <img src="/logo.jpg" alt="" className="h-10 w-10 rounded-lg" />
          <span className="font-heading text-base font-semibold">{BRAND.name}</span>
        </div>
        <div className="grid h-14 w-14 mx-auto place-items-center rounded-full bg-muted text-muted-foreground">
          <Compass className="h-7 w-7" />
        </div>
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-semibold">Page not found</h1>
          <p className="text-sm text-muted-foreground">
            The page you're looking for doesn't exist or has moved.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => navigate(-1)} variant="outline">
            Go back
          </Button>
          <Button asChild>
            <Link to="/login">Go to sign in</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
