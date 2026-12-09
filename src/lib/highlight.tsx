// Kleiner Syntax-Highlighter für Codeblöcke im Chat – ohne Bibliothek, damit der Chat schnell lädt.
// Erkennt Kommentare, Strings, Zahlen, Schlüsselwörter und Funktionsaufrufe; Farben kommen aus dem Theme (.tok-*).
import type { ReactNode } from "react";

const KW = new Set((
  "abstract as async await break case catch class const continue debugger def default del delete do elif else enum export extends " +
  "false final finally fn for from func function go if impl implements import in instanceof interface is lambda let loop match mod " +
  "module mut new nil none not null of or and package pass private protected pub public raise readonly return self static struct " +
  "super switch this throw throws true try type typeof undefined use val var void while with yield None True False echo fi then " +
  "done esac local select insert update from where join group order by limit create table values set into"
).split(" "));

const HASH_COMMENT = new Set(["py", "python", "sh", "bash", "shell", "zsh", "yaml", "yml", "toml", "rb", "ruby", "r", "ini", "dockerfile", "makefile"]);
const SQL = new Set(["sql", "postgres", "mysql", "sqlite"]);
const PLAIN = new Set(["txt", "text", "plain", "md", "markdown", "csv", "log", "diff"]);

const LIMIT = 30_000; // sehr große Blöcke bleiben ungefärbt, damit nichts ruckelt

export function highlight(code: string, lang: string): ReactNode {
  const l = lang.toLowerCase();
  if (!code || code.length > LIMIT || PLAIN.has(l)) return code;
  if (l === "json") return tokens(code, /("(?:[^"\\\n]|\\.)*")(\s*:)?|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|\b(true|false|null)\b/g, (m) =>
    m[1] ? (m[2] ? <><span className="tok-prop">{m[1]}</span>{m[2]}</> : <span className="tok-str">{m[1]}</span>)
      : m[3] ? <span className="tok-num">{m[3]}</span> : <span className="tok-kw">{m[4]}</span>);
  if (l === "html" || l === "xml" || l === "svg" || l === "vue") return tokens(code, /(<!--[\s\S]*?-->)|(<\/?)([\w:-]+)|([\w:-]+)(=)("[^"]*"|'[^']*')|(\/?>)/g, (m) =>
    m[1] ? <span className="tok-com">{m[1]}</span>
      : m[3] ? <>{m[2]}<span className="tok-kw">{m[3]}</span></>
      : m[4] ? <><span className="tok-prop">{m[4]}</span>{m[5]}<span className="tok-str">{m[6]}</span></>
      : m[7]);
  const comment = HASH_COMMENT.has(l) ? String.raw`#[^\n]*` : SQL.has(l) ? String.raw`--[^\n]*` : String.raw`\/\/[^\n]*|\/\*[\s\S]*?\*\/`;
  const re = new RegExp(String.raw`(${comment})|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\`(?:[^\`\\]|\\.)*\`)|(\b\d+(?:\.\d+)?\b)|\b([A-Za-z_]\w*)\b(\s*\()?`, "g");
  const sqlCase = SQL.has(l);
  return tokens(code, re, (m) => {
    if (m[1]) return <span className="tok-com">{m[1]}</span>;
    if (m[2]) return <span className="tok-str">{m[2]}</span>;
    if (m[3]) return <span className="tok-num">{m[3]}</span>;
    const w = m[4];
    if (KW.has(sqlCase ? w.toLowerCase() : w)) return <>{<span className="tok-kw">{w}</span>}{m[5] ?? ""}</>;
    if (m[5]) return <><span className="tok-fn">{w}</span>{m[5]}</>;
    if (/^[A-Z][a-z]\w*$/.test(w)) return <span className="tok-type">{w}</span>;
    return m[0];
  });
}

function tokens(code: string, re: RegExp, render: (m: RegExpExecArray) => ReactNode): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0, k = 0;
  for (let m = re.exec(code); m; m = re.exec(code)) {
    if (m[0] === "") { re.lastIndex++; continue; }
    if (m.index > last) out.push(code.slice(last, m.index));
    out.push(<span key={k++}>{render(m)}</span>);
    last = m.index + m[0].length;
  }
  if (last < code.length) out.push(code.slice(last));
  return out;
}
