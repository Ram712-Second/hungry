import { Download, Pencil, Printer } from "lucide-react";
import { toast } from "sonner";
import type { Outlet } from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { errorMessage } from "@/lib/helpers";

interface QRCodeCardProps {
  outlet: Outlet;
  businessName: string;
  offerText: string | null;
  onEdit: (outlet: Outlet) => void;
}

/** QR image endpoint — encodes the customer menu URL for one outlet. */
function qrSrc(menuUrl: string): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=${encodeURIComponent(menuUrl)}`;
}

/** One printable QR card per outlet (section 7.11). */
export function QRCodeCard({ outlet, businessName, offerText, onEdit }: QRCodeCardProps) {
  const menuUrl = `${window.location.origin}/m/${outlet.slug}`;
  const src = qrSrc(menuUrl);

  const download = async () => {
    try {
      const response = await fetch(src);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `qr-${outlet.slug}.png`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't download the QR image."));
      window.open(src, "_blank");
    }
  };

  const print = () => {
    const win = window.open("", "_blank", "width=480,height=680");
    if (!win) {
      toast.error("Allow pop-ups to print the QR card.");
      return;
    }
    win.document.write(`<!doctype html><html><head><title>QR · ${outlet.name}</title>
      <style>
        * { box-sizing: border-box; }
        body { margin: 0; font-family: system-ui, sans-serif; color: #1f1a17; text-align: center; padding: 32px 24px; }
        h1 { font-size: 22px; margin: 0 0 4px; }
        .lead { font-size: 14px; letter-spacing: .12em; text-transform: uppercase; color: #6b6b6b; margin: 0 0 20px; }
        img { width: 260px; height: 260px; }
        .slug { font-size: 13px; color: #6b6b6b; margin: 12px 0 0; word-break: break-all; }
        .offer { margin-top: 18px; font-size: 15px; font-weight: 600; }
        @media print { body { padding: 16px; } }
      </style></head><body>
      <h1>${businessName}</h1>
      <p class="lead">Scan to order</p>
      <img src="${src}" alt="Order QR code" />
      <p class="slug">${outlet.name} · /m/${outlet.slug}</p>
      ${offerText ? `<p class="offer">${offerText}</p>` : ""}
      </body></html>`);
    win.document.close();
    win.focus();
    win.onload = () => win.print();
    window.setTimeout(() => win.print(), 500);
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{outlet.name}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex justify-center rounded-lg border bg-white p-3">
          <img src={src} alt={`QR code for ${outlet.name}`} width={176} height={176} className="h-44 w-44" />
        </div>
        <p className="break-all text-center text-xs text-muted-foreground">{menuUrl}</p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void download()}>
            <Download className="h-4 w-4" />
            Download
          </Button>
          <Button variant="outline" size="sm" onClick={print}>
            <Printer className="h-4 w-4" />
            Print
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onEdit(outlet)}>
            <Pencil className="h-4 w-4" />
            Edit
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
