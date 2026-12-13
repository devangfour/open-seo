import sansLatin from "./fonts/instrument-sans-latin.woff2?inline";
import serifItalicLatin from "./fonts/instrument-serif-italic-latin.woff2?inline";
import serifLatin from "./fonts/instrument-serif-latin.woff2?inline";

// Gotenberg's Chromium may not fetch anything (its deny list allows only
// data: and the document itself), so the report's fonts travel inside the
// HTML as data URIs. Instrument Sans and Instrument Serif are SIL OFL 1.1.
export const reportFontFaceCss = [
  `@font-face{font-family:"Instrument Sans";src:url(${sansLatin}) format("woff2");font-weight:400 700;font-style:normal}`,
  `@font-face{font-family:"Instrument Serif";src:url(${serifLatin}) format("woff2");font-weight:400;font-style:normal}`,
  `@font-face{font-family:"Instrument Serif";src:url(${serifItalicLatin}) format("woff2");font-weight:400;font-style:italic}`,
].join("\n");
