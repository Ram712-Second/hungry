import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { uploadAsset } from "@/services/storageService";

interface ImageUploadProps {
  value?: string;
  onChange: (url: string) => void;
  disabled?: boolean;
  className?: string;
  /** Aspect ratio of the preview box. */
  aspect?: "square" | "wide";
  /**
   * Business id (a real UUID). When set, the image is compressed and uploaded to
   * the `assets` Storage bucket and the public URL is returned. Without it (for
   * example a superadmin creating a brand-new business) a local data URL is used.
   */
  businessId?: string;
  /** Folder inside the business, e.g. "items" or "brand". Defaults to "images". */
  folder?: string;
  /** Stable file name without extension, e.g. "logo". Defaults to a random uuid. */
  fileName?: string;
}

/** Uploads an image to Storage (spec §17) and previews it. */
export function ImageUpload({
  value,
  onChange,
  disabled,
  className,
  aspect = "square",
  businessId,
  folder = "images",
  fileName,
}: ImageUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const readAsDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("We couldn't read that image."));
      reader.readAsDataURL(file);
    });

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const url = businessId
        ? await uploadAsset(file, { businessId, folder, fileName })
        : await readAsDataUrl(file);
      onChange(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't upload that image.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className={cn("space-y-2", className)}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        disabled={disabled || busy}
        onChange={(event) => void handleFile(event.target.files?.[0])}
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
            disabled={disabled || busy}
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
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
          <span className="text-xs">{busy ? "Uploading…" : "Upload"}</span>
        </button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled || busy}
        onClick={() => inputRef.current?.click()}
        className="h-8 px-2 text-xs"
      >
        {busy ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
        Choose image
      </Button>
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Resized to under 300 KB automatically.</p>
      )}
    </div>
  );
}
