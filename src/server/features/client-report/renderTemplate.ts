/**
 * A tiny, safe HTML template renderer for the Client Report. A designer's
 * replacement HTML only has to keep this placeholder syntax:
 *
 *   {{name}}                 HTML-escaped value (dotted paths: {{kpi.clicks}})
 *   {{{name}}}               raw value, ONLY for fragments we build (data: URIs)
 *   {{#name}}...{{/name}}    array: repeat per item (item is the context,
 *                            {{.}} is a scalar item); object or truthy value:
 *                            render once; missing, false or empty: omit
 *   {{^name}}...{{/name}}    the opposite: render only when missing or empty
 *
 * Names resolve in the innermost context first, then outward. A missing value
 * renders as an empty string. There is no code execution, no partials and no
 * helpers, so a template cannot do anything but place data.
 */

type Node =
  | { type: "text"; text: string }
  | { type: "value"; path: string; raw: boolean }
  | { type: "block"; path: string; inverted: boolean; children: Node[] };

const TAG = /\{\{\{\s*([^{}]+?)\s*\}\}\}|\{\{\s*([#^/]?)\s*([^{}]+?)\s*\}\}/g;

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

function parse(template: string): Node[] {
  const root: Node[] = [];
  const stack: { path: string; children: Node[] }[] = [
    { path: "", children: root },
  ];
  let last = 0;
  for (const match of template.matchAll(TAG)) {
    const top = stack[stack.length - 1];
    if (match.index > last)
      top.children.push({
        type: "text",
        text: template.slice(last, match.index),
      });
    last = match.index + match[0].length;
    const [, rawPath, sigil, path] = match;
    if (rawPath) {
      top.children.push({ type: "value", path: rawPath, raw: true });
    } else if (sigil === "#" || sigil === "^") {
      const block: Node = {
        type: "block",
        path,
        inverted: sigil === "^",
        children: [],
      };
      top.children.push(block);
      stack.push({ path, children: block.children });
    } else if (sigil === "/") {
      if (stack.length === 1 || top.path !== path)
        throw new Error(`Template: unexpected {{/${path}}}`);
      stack.pop();
    } else {
      top.children.push({ type: "value", path, raw: false });
    }
  }
  if (stack.length > 1)
    throw new Error(`Template: unclosed {{#${stack[stack.length - 1].path}}}`);
  if (last < template.length)
    root.push({ type: "text", text: template.slice(last) });
  return root;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function lookup(contexts: unknown[], path: string): unknown {
  if (path === ".") return contexts[contexts.length - 1];
  const [head, ...rest] = path.split(".");
  for (let i = contexts.length - 1; i >= 0; i--) {
    const context = contexts[i];
    if (!isRecord(context) || !Object.hasOwn(context, head)) continue;
    let value: unknown = context[head];
    for (const key of rest) {
      value =
        isRecord(value) && Object.hasOwn(value, key) ? value[key] : undefined;
    }
    return value;
  }
  return undefined;
}

function isTruthy(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  return (
    value !== undefined && value !== null && value !== false && value !== ""
  );
}

function renderNodes(nodes: Node[], contexts: unknown[]): string {
  let out = "";
  for (const node of nodes) {
    if (node.type === "text") {
      out += node.text;
    } else if (node.type === "value") {
      const value = lookup(contexts, node.path);
      if (
        typeof value !== "string" &&
        typeof value !== "number" &&
        typeof value !== "boolean"
      )
        continue;
      const text = String(value);
      out += node.raw ? text : escapeHtml(text);
    } else {
      const value = lookup(contexts, node.path);
      if (node.inverted) {
        if (!isTruthy(value)) out += renderNodes(node.children, contexts);
      } else if (Array.isArray(value)) {
        for (const item of value)
          out += renderNodes(node.children, [...contexts, item]);
      } else if (isTruthy(value)) {
        out += renderNodes(node.children, [...contexts, value]);
      }
    }
  }
  return out;
}

export function renderTemplate(
  template: string,
  data: Record<string, unknown>,
): string {
  return renderNodes(parse(template), [data]);
}
