import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface SettingsSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
  /** Renders a Save button when provided. */
  onSave?: () => void;
  saving?: boolean;
  saveLabel?: string;
  footer?: ReactNode;
  className?: string;
}

/** Card with heading, description and a Save button (business settings). */
export function SettingsSection({
  title,
  description,
  children,
  onSave,
  saving,
  saveLabel = "Save changes",
  footer,
  className,
}: SettingsSectionProps) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {children}
        {(onSave || footer) && (
          <div className={cn("flex flex-wrap items-center justify-end gap-2 border-t pt-4")}>
            {footer}
            {onSave ? (
              <Button onClick={onSave} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {saveLabel}
              </Button>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
