import { describe, expect, it } from "vitest";
import { renderTemplate } from "./renderTemplate";

describe("renderTemplate", () => {
  it("escapes {{x}} but not {{{x}}}", () => {
    const html = renderTemplate("<p>{{a}}</p><i>{{{b}}}</i>", {
      a: `<script>"x" & 'y'</script>`,
      b: "data:image/png;base64,AAA=",
    });
    expect(html).toBe(
      "<p>&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;</p><i>data:image/png;base64,AAA=</i>",
    );
  });

  it("renders missing values as empty and never reads prototype keys", () => {
    expect(renderTemplate("[{{nope}}][{{a.b}}][{{constructor}}]", {})).toBe(
      "[][][]",
    );
  });

  it("omits falsy and empty sections, renders truthy ones once, inverts with ^", () => {
    const html = renderTemplate(
      "{{#on}}A{{/on}}{{#off}}B{{/off}}{{#none}}C{{/none}}{{^none}}D{{/none}}{{#obj}}{{x}}{{/obj}}",
      { on: true, off: false, none: [], obj: { x: "1" } },
    );
    expect(html).toBe("AD1");
  });

  it("repeats nested arrays and falls back to the outer context", () => {
    const html = renderTemplate(
      "{{#rows}}{{title}}:{{#cells}}[{{.}}{{unit}}]{{/cells}};{{/rows}}",
      {
        unit: "px",
        rows: [
          { title: "a", cells: [1, 2] },
          { title: "b", cells: [] },
        ],
      },
    );
    expect(html).toBe("a:[1px][2px];b:;");
  });

  it("rejects unbalanced blocks", () => {
    expect(() => renderTemplate("{{#a}}x", {})).toThrow("unclosed");
    expect(() => renderTemplate("x{{/a}}", {})).toThrow("unexpected");
  });
});
