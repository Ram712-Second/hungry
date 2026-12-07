import { Construction } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/PageHeader";

interface PlaceholderPageProps {
  title: string;
  description: string;
  step: string;
}

/**
 * Interim screen for routes that are implemented in a later build step.
 * Every route in section 4 is wired up so navigation can be reviewed.
 */
export default function PlaceholderPage({ title, description, step }: PlaceholderPageProps) {
  return (
    <div className="space-y-4">
      <PageHeader title={title} subtitle={description} />
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <div className="grid h-12 w-12 place-items-center rounded-full bg-yellow-accent/20 text-brown">
            <Construction className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <p className="font-heading font-semibold">Coming in {step}</p>
            <p className="mx-auto max-w-sm text-sm text-muted-foreground">
              The route and its role protection are already in place. This screen is built in{" "}
              {step} of the build order.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
