/**
 * Dummy image helper. Menu photos and logos are generated on the fly so the
 * demo looks real without shipping binary assets.
 */
export function menuImage(prompt: string, size: ImageSize = "square"): string {
  return `https://coresg-normal.trae.ai/api/ide/v1/text_to_image?prompt=${encodeURIComponent(
    prompt,
  )}&image_size=${size}`;
}

export type ImageSize =
  | "square_hd"
  | "square"
  | "portrait_4_3"
  | "portrait_16_9"
  | "landscape_4_3"
  | "landscape_16_9";

export const BRAND_BADGE =
  "https://coresg-normal.trae.ai/api/ide/v1/text_to_image?prompt=" +
  encodeURIComponent(
    "flat vector round logo badge for a shawarma food truck called Roll and Load, orange and cream, minimal, sticker style",
  ) +
  "&image_size=square";
