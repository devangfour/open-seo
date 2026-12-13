import { describe, expect, it } from "vitest";
import { logoToDataUri } from "./logo";

const b64 = (text: string) => btoa(text);
const PNG = btoa(
  String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0),
);

describe("logoToDataUri", () => {
  it("detects the type from the bytes, not the caller", () => {
    expect(logoToDataUri(PNG)).toBe(`data:image/png;base64,${PNG}`);
  });

  it("accepts a plain SVG with an internal reference", () => {
    const svg = b64(
      '<svg xmlns="http://www.w3.org/2000/svg"><defs><path id="a"/></defs><use href="#a"/></svg>',
    );
    expect(logoToDataUri(svg)).toBe(`data:image/svg+xml;base64,${svg}`);
  });

  it.each([
    ["script", "<svg><script>alert(1)</script></svg>"],
    ["event handler", '<svg onload="x()"></svg>'],
    ["remote image", '<svg><image href="https://example.com/x.png"/></svg>'],
    ["protocol-relative", '<svg><image xlink:href="//example.com/x"/></svg>'],
    ["css url", '<svg><rect style="fill:url(https://e.com/a)"/></svg>'],
  ])("rejects an SVG with %s", (_name, svg) => {
    expect(() => logoToDataUri(b64(svg))).toThrow();
  });

  it("rejects other file types", () => {
    expect(() => logoToDataUri(b64("GIF89a not allowed"))).toThrow(
      "PNG, JPG, SVG or WebP",
    );
  });

  it("rejects a file over 500 KB", () => {
    const big = Buffer.alloc(600 * 1024);
    Buffer.from(atob(PNG), "binary").copy(big);
    expect(() => logoToDataUri(big.toString("base64"))).toThrow("500 KB");
  });
});
