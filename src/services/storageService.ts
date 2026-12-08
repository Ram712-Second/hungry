import { supabase } from "@/lib/supabase";

/**
 * Supabase Storage image uploads (backend spec §17).
 *
 * Files live in the public-read `assets` bucket under a folder named with the
 * business id (`<business_id>/logo.png`, `<business_id>/items/<file>.jpg`).
 * Storage RLS only lets an owner write inside their own business folder, so the
 * browser uploads with the signed-in owner's JWT — never the service role key.
 *
 * Images are resized and re-encoded in the browser before upload, targeting
 * under 300 KB so the customer menu stays light on weak mobile networks.
 */

const BUCKET = "assets";
const MAX_UPLOAD_BYTES = 300 * 1024;
const MAX_DIMENSION = 1200;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface UploadOptions {
  /** Business id — must be a real UUID; it becomes the storage folder. */
  businessId: string;
  /** Folder inside the business, e.g. "items" or "brand". */
  folder: string;
  /** Preferred file name without extension (a uuid is used when omitted). */
  fileName?: string;
}

function extensionFor(type: string): string {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  return "jpg";
}

interface EncodedImage {
  blob: Blob;
  contentType: string;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("We couldn't process that image."))),
      type,
      quality,
    );
  });
}

/**
 * Draws the image into a canvas at or below MAX_DIMENSION and tries progressively
 * smaller sizes / qualities until the blob is under 300 KB. PNGs that are still
 * too large are re-encoded as JPEG (with a white background).
 */
type LoadedImage = ImageBitmap | HTMLImageElement;

/** Decodes an image, falling back to an `<img>` where createImageBitmap is missing. */
async function loadImage(file: File): Promise<LoadedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      /* fall through to the <img> decoder */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("We couldn't read that image."));
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function compressImage(file: File): Promise<EncodedImage> {
  const bitmap = await loadImage(file);
  const release = () => {
    if ("close" in bitmap && typeof bitmap.close === "function") bitmap.close();
  };
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  let width = Math.max(1, Math.round(bitmap.width * scale));
  let height = Math.max(1, Math.round(bitmap.height * scale));
  let type = file.type === "image/png" || file.type === "image/webp" ? file.type : "image/jpeg";

  let last: EncodedImage | null = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("We couldn't process that image.");
    if (type === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(bitmap, 0, 0, width, height);

    const blob = await canvasToBlob(canvas, type, type === "image/png" ? undefined : 0.85);
    last = { blob, contentType: type };
    if (blob.size <= MAX_UPLOAD_BYTES) {
      release();
      return last;
    }

    // PNG cannot be tuned by quality; move to JPEG once it is too large.
    if (type === "image/png") type = "image/jpeg";
    else if (type === "image/webp") type = "image/jpeg";
    width = Math.max(1, Math.round(width * 0.8));
    height = Math.max(1, Math.round(height * 0.8));
  }

  release();
  if (!last) throw new Error("We couldn't process that image.");
  return last;
}

/** Uploads an image and returns its public URL. */
export async function uploadAsset(file: File, options: UploadOptions): Promise<string> {
  if (!UUID_RE.test(options.businessId)) {
    throw new Error("Save the business before uploading images.");
  }
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }

  const { blob, contentType } = await compressImage(file);
  const ext = extensionFor(contentType);
  const name = options.fileName ?? crypto.randomUUID();
  const folder = options.folder.replace(/^\/+|\/+$/g, "");
  const path = folder
    ? `${options.businessId}/${folder}/${name}.${ext}`
    : `${options.businessId}/${name}.${ext}`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType,
    cacheControl: "31536000",
    upsert: true,
  });
  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  // `upsert` keeps the path stable; the version query busts the CDN cache when
  // an owner replaces a logo or item photo.
  return `${data.publicUrl}?v=${Date.now()}`;
}
