import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { highlight } from "./highlight";

const html = (code: string, lang: string) => render(<pre><code>{highlight(code, lang)}</code></pre>).container;

describe("Syntax-Highlighter", () => {
  it("färbt Schlüsselwörter, Strings, Zahlen, Kommentare und Funktionen in TS", () => {
    const c = html('// Hallo\nconst x = "a"; fib(2);', "ts");
    expect(c.querySelector(".tok-com")?.textContent).toBe("// Hallo");
    expect(c.querySelector(".tok-kw")?.textContent).toBe("const");
    expect(c.querySelector(".tok-str")?.textContent).toBe('"a"');
    expect(c.querySelector(".tok-num")?.textContent).toBe("2");
    expect(c.querySelector(".tok-fn")?.textContent).toBe("fib");
  });

  it("verliert keinen Text", () => {
    const code = 'def f(a):\n    # Kommentar\n    return a * 2  # "x"\n';
    expect(html(code, "python").textContent).toBe(code);
    const js = "const s = `a ${b} c`; /* x */ if (a) { return 'y'; }";
    expect(html(js, "js").textContent).toBe(js);
  });

  it("nutzt # als Kommentar in Python, aber nicht in JS", () => {
    expect(html("# hi", "py").querySelector(".tok-com")).toBeTruthy();
    expect(html("a # b", "js").querySelector(".tok-com")).toBeNull();
  });

  it("JSON: Schlüssel und Werte getrennt", () => {
    const c = html('{"a": "b", "n": 1, "ok": true}', "json");
    expect([...c.querySelectorAll(".tok-prop")].map(e => e.textContent)).toEqual(['"a"', '"n"', '"ok"']);
    expect(c.querySelector(".tok-str")?.textContent).toBe('"b"');
  });

  it("HTML: Tags und Attribute", () => {
    const c = html('<a href="/x">Hi</a>', "html");
    expect(c.querySelector(".tok-kw")?.textContent).toBe("a");
    expect(c.querySelector(".tok-prop")?.textContent).toBe("href");
    expect(c.textContent).toBe('<a href="/x">Hi</a>');
  });

  it("lässt Text und riesige Blöcke ungefärbt", () => {
    expect(highlight("const x", "txt")).toBe("const x");
    const big = "x".repeat(40_000);
    expect(highlight(big, "ts")).toBe(big);
  });
});
