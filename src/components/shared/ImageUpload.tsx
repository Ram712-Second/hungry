import { useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ImageUploadProps {
  value?: string;
  onChange: (dataUrl: string) => void;
  disabled?: boolean;
  className?: string;
  /** Aspect ratio of the preview box. */
  aspect?: "square" | "wide";
}

/** DEMO upload — reads the chosen file into a data URL and previews it. */
export function ImageUpload({
  value,
  onChange,
  disabled,
  className,
  aspect = "square",
}: ImageUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  const handleFile = (file?: File | null) => {
    if (!file) return;
    setBusy(true);
    const reader = new FileReader();
    reader.onload = () => {
      onChange(String(reader.result));
      setBusy(false);
    };
    reader.onerror = () => setBusy(false);
    reader.readAsDataURL(file);
  };

  return (
    <div className={cn("space-y-2", className)}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        disabled={disabled}
        onChange={(event) => handleFile(event.target.files?.[0])}
      />
      {value ? (
        <div className="relative w-fit">
          <img
            src={value}
            alt="Selected preview"
            className={cn(
              "rounded-lg border object-cover",
              aspect === "square" ? "h-28 w-28" : "h-24 w-40",
            )}
          />
          <Button
            type="button"
            variant="secondary"
            size="icon"
            disabled={disabled}
            onClick={() => onChange("")}
            className="absolute -right-2 -top-2 h-7 w-7 rounded-full"
            aria-label="Remove image"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => inputRef.current?.click()}
          className={cn(
            "flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-muted-foreground transition-colors hover:border-brand hover:text-brand disabled:opacity-60",
            aspect === "square" ? "h-28 w-28" : "h-24 w-40",
          )}
        >
          <ImagePlus className="h-5 w-5" />
          <span className="text-xs">{busy ? "Reading…" : "Upload"}</span>
        </button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className="h-8 px-2 text-xs"
      >
        Choose image
      </Button>
    </div>
  );
}
