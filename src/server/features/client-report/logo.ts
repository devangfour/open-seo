import { AppError } from "@/server/lib/errors";
import { CLIENT_REPORT_MAX_LOGO_BYTES } from "@/types/schemas/client-report";

// Never allowed in an uploaded SVG, wherever they appear.
const FORBIDDEN_SVG = [
  /<script/i,
  /<foreignObject/i,
  /<!ENTITY/i,
  /<iframe|<embed|<object/i,
  // Event handlers: onload=, onclick=, ...
  /\son[a-z]+\s*=/i,
  /javascript:/i,
  /@import/i,
];
// href / src attributes and CSS url() may only point inside the file ("#id").
const REFERENCES = [
  /(?:href|src)\s*=\s*["']?\s*([^"'\s>]*)/gi,
  /url\(\s*["']?\s*([^"')\s]*)/gi,
];

function hasExternalReference(svg: string) {
  return (
    FORBIDDEN_SVG.some((pattern) => pattern.test(svg)) ||
    REFERENCES.some((pattern) =>
      [...svg.matchAll(pattern)].some((match) => !match[1].startsWith("#")),
    )
  );
}

function startsWith(bytes: Uint8Array, signature: number[], offset = 0) {
  return signature.every((byte, i) => bytes[offset + i] === byte);
}

function sniffImageType(bytes: Uint8Array): string | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  )
    return "image/webp";
  const head = new TextDecoder().decode(bytes.slice(0, 2048));
  if (/<svg[\s>]/i.test(head)) return "image/svg+xml";
  return null;
}

function invalid(message: string): never {
  throw new AppError("VALIDATION_ERROR", message);
}

/**
 * Turns an uploaded logo into a `data:` URI the PDF renderer can embed, so the
 * renderer never fetches a remote URL. The file type comes from the bytes, not
 * from anything the client says. An SVG is accepted only when it has no
 * script, event handler or reference to anything outside the file.
 */
export function logoToDataUri(base64: string): string {
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  } catch {
    return invalid("The logo is not a valid image file.");
  }
  if (bytes.length === 0 || bytes.length > CLIENT_REPORT_MAX_LOGO_BYTES)
    return invalid("The logo must be smaller than 500 KB.");
  const mime = sniffImageType(bytes);
  if (!mime) return invalid("The logo must be a PNG, JPG, SVG or WebP image.");
  if (mime === "image/svg+xml") {
    const text = new TextDecoder().decode(bytes);
    if (hasExternalReference(text))
      return invalid(
        "This SVG has scripts or links to other files. Export a plain SVG, or use a PNG.",
      );
  }
  return `data:${mime};base64,${base64}`;
}
