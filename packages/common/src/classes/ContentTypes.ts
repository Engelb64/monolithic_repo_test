/**
 * Mime types we support for various uploads (receipts, reports, etc).
 */
export const ContentType = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  csv: "text/csv",
  json: "application/json",
  unknown: "application/octet-stream",
} as const;

/**
 * Mapping of our supported mime types to their preferred file extension.
 */
export const ContentExtension: Record<
  Exclude<(typeof ContentType)[keyof typeof ContentType], "application/octet-stream">,
  string
> = {
  [ContentType.pdf]: "pdf",
  [ContentType.jpg]: "jpg",
  [ContentType.png]: "png",
  [ContentType.gif]: "gif",
  [ContentType.csv]: "csv",
  [ContentType.json]: "json",
} as const;

/**
 * Returns the preferred file extension for the specified content type
 */
export function getContentExtension(contentType: string | null | undefined): string | null {
  return (ContentExtension[getContentType(contentType)] as string) ?? null;
}

/**
 * Normalize a possibly-malformed content/mime type to the normalized correct value.
 */
export function getContentType(likelyType: string | null | undefined): string {
  const contentType = likelyType?.toLowerCase() ?? "";
  if (contentType.includes("jpg") || contentType.includes("jpeg")) return ContentType.jpg;
  if (contentType.includes("png")) return ContentType.png;
  if (contentType.includes("gif")) return ContentType.gif;
  if (contentType.includes("pdf")) return ContentType.pdf;
  if (contentType.includes("json")) return ContentType.json;
  if (contentType.includes("csv")) return ContentType.csv;
  return contentType;
}
