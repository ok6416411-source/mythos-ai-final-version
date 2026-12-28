// Markdown -> DOM, ohne innerHTML (sicher gegen eingeschleustes HTML).
// renderMarkdown(box, text, openLink) füllt `box` mit Überschriften, Listen, Code, Tabellen, Links …
(function () {
  const mk = (tag, cls, text) => { const d = document.createElement(tag); if (cls) d.className = cls; if (text != null) d.textContent = text; return d; };

  function inline(parent, text, openLink) {
    const re = /(`+)([\s\S]*?)\1|\*\*([\s\S]+?)\*\*|~~([\s\S]+?)~~|(?<![\w*])\*([^*\s][^*]*?)\*(?![\w*])|(?<![\w])_([^_\s][^_]*?)_(?![\w])|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      last = re.lastIndex;
      if (m[1]) parent.appendChild(mk("code", "ic", m[2]));
      else if (m[3] != null) inline(parent.appendChild(mk("strong")), m[3], openLink);
      else if (m[4] != null) inline(parent.appendChild(mk("s")), m[4], openLink);
      else if (m[5] != null) inline(parent.appendChild(mk("em")), m[5], openLink);
      else if (m[6] != null) inline(parent.appendChild(mk("em")), m[6], openLink);
      else {
        const label = m[7] != null ? m[7] : m[9], url = m[8] != null ? m[8] : m[9];
        const a = mk("a", "", label); a.href = "#"; a.title = url;
        a.onclick = (e) => { e.preventDefault(); if (/^https?:\/\//i.test(url)) openLink(url); };
        parent.appendChild(a);
        // Videodatei: direkt im Chat abspielen.
        if (/^https:\/\/[^?#]+\.(mp4|m4v|webm)(?:[?#]|$)/i.test(url)) {
          const v = mk("video"); v.controls = true; v.preload = "metadata"; v.playsInline = true; v.src = url;
          const spare = window.MythosKit ? window.MythosKit.editBackup(url) : "";
          v.onerror = () => { if (spare && v.src !== spare) { v.src = spare; } else v.remove(); };
          v.style.cssText = "display:block;width:100%;max-width:640px;margin:8px 0;border-radius:14px;background:#000";
          parent.appendChild(v);
        }
        // Audiodatei (z. B. von Fish Audio): Player direkt darunter. Vorab lädt nur die Länge; ist die Datei weg, steht das da.
        if (/^https:\/\/[^?#]+\.(mp3|wav|m4a|aac|ogg|opus|flac)(?:[?#]|$)/i.test(url)) {
          const player = mk("audio"); player.controls = true; player.preload = "metadata"; player.src = url;
          player.onerror = () => player.replaceWith(mk("span", "audiofail", "Diese Aufnahme lässt sich nicht mehr laden."));
          player.style.cssText = "display:block;width:100%;max-width:420px;margin:6px 0";
          parent.appendChild(player);
        }
      }
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  function codeBlock(lang, code) {
    const wrap = mk("div", "codeblock");
    const head = mk("div", "codehead");
    head.appendChild(mk("span", "", lang || "code"));
    const copy = mk("button", "copy", "Kopieren");
    copy.onclick = () => { navigator.clipboard.writeText(code).then(() => { copy.textContent = "✓ Kopiert"; setTimeout(() => (copy.textContent = "Kopieren"), 1500); }); };
    head.appendChild(copy);
    wrap.append(head, mk("pre", "", code));
    return wrap;
  }

  // Grafik (```svg oder datei:*.svg) → Bild im Chat, speicherbar als echtes Pixelbild (PNG oder P6/.ppm).
  const isSvgCode = (lang, code) => (/^(svg|xml)?$/i.test(lang || "")) && /^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(code);
  function toBase64(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function pixelCard(code, closed, base) {
    const wrap = mk("div", "codeblock pixelcard");
    if (!closed || !/<\/svg>\s*$/i.test(code.trim())) {
      const n = (code.match(/<(path|rect|circle|ellipse|polygon|polyline|line|text|use)\b/gi) || []).length;
      wrap.appendChild(mk("div", "pxwait", "🎨 Bild wird gezeichnet … " + n + (n === 1 ? " Form" : " Formen")));
      return wrap;
    }
    const P = window.MythosPixel, sz = P ? P.size(code) : { w: 0, h: 0 };
    const head = mk("div", "codehead");
    head.appendChild(mk("span", "", "Bild · " + sz.w + " × " + sz.h + " px"));
    const acts = mk("div", "pxacts");
    const save = (label, kind) => {
      const b = mk("button", "copy", label);
      b.title = kind === "png" ? "Als PNG speichern" : "Als P6-Bild (.ppm) speichern";
      b.onclick = async () => {
        b.textContent = "…";
        try {
          const c = await P.rasterize(code);
          const bytes = kind === "png" ? new Uint8Array(await (await P.toPNG(c)).arrayBuffer()) : P.toP6(c);
          const r = await window.mythos.files.saveAs({ name: (base || "mythos-bild") + "-" + c.width + "x" + c.height + "." + kind, content: toBase64(bytes), base64: true }, window.mythosFolder && window.mythosFolder());
          b.textContent = r && r.ok ? "✓ Gespeichert" : r && r.error ? "Fehler" : label;
        } catch (e) { b.textContent = "Fehler"; }
        setTimeout(() => (b.textContent = label), 2500);
      };
      return b;
    };
    let pre = null;
    const show = mk("button", "copy", "Code");
    show.onclick = () => { if (pre) { pre.remove(); pre = null; return; } pre = mk("pre", "", code); wrap.appendChild(pre); };
    if (P) acts.append(save("PNG", "png"), save("P6", "ppm"));
    acts.appendChild(show);
    head.appendChild(acts);
    const img = mk("img", "pximg");
    img.alt = "Bild";
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(code.replace(/<script[\s\S]*?<\/script>/gi, ""));
    wrap.append(head, img);
    return wrap;
  }

  // ```datei:name.ext (oder file:…, ;base64) → Datei-Karte zum Speichern.
  const fileInfo = (info) => {
    const m = /^(?:datei|file)[:=]"?([^\s";]+\.[a-zA-Z0-9]{1,12})"?(;base64)?/i.exec(info || "");
    if (!m) return null;
    const name = m[1].split(/[\\/]/).filter((p) => p && p !== "..").join("/");
    return name ? { name: name, base64: !!m[2] } : null;
  };
  const fmtSize = (n) => (n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(1) + " MB");

  function fileCard(f, content) {
    const card = mk("div", "filecard");
    const ext = (/\.([a-zA-Z0-9]+)$/.exec(f.name) || [])[1] || "";
    const bytes = f.base64 ? Math.floor(content.replace(/\s+/g, "").length * 3 / 4) : new TextEncoder().encode(content).length;
    const icon = mk("div", "fileicon", ext.toUpperCase().slice(0, 4) || "DATEI");
    const info = mk("div", "fileinfo");
    info.append(mk("div", "filename", f.name), mk("div", "filemeta", fmtSize(bytes)));
    const acts = mk("div", "fileacts");
    const file = { name: f.name, content: content, base64: f.base64 };
    if (!f.base64) {
      const view = mk("button", "", "Ansehen");
      let pre = null;
      view.onclick = () => { if (pre) { pre.remove(); pre = null; view.textContent = "Ansehen"; return; } pre = mk("pre", "filepre", content); card.appendChild(pre); view.textContent = "Schließen"; };
      const copy = mk("button", "", "Kopieren");
      copy.onclick = () => { navigator.clipboard.writeText(content).then(() => { copy.textContent = "✓ Kopiert"; setTimeout(() => (copy.textContent = "Kopieren"), 1500); }); };
      acts.append(view, copy);
    }
    const save = mk("button", "primary", "Speichern");
    save.onclick = async () => {
      const r = window.mythos && window.mythos.files.saveAs ? await window.mythos.files.saveAs(file, window.mythosFolder && window.mythosFolder()) : { error: "nicht verfügbar" };
      if (r && r.ok) { save.textContent = "✓ Gespeichert"; setTimeout(() => (save.textContent = "Speichern"), 2000); }
      else if (r && r.error) save.textContent = "Fehler: " + r.error;
    };
    acts.appendChild(save);
    card.append(icon, info, acts);
    card._file = file;
    return card;
  }

  // Mehrere Dateien in einer Antwort → „Alle speichern“ in einen Ordner.
  function saveAllBar(box) {
    const files = [...box.querySelectorAll(":scope > .filecard")].map((c) => c._file);
    if (files.length < 2) return;
    const bar = mk("div", "filesall"), b = mk("button", "", "Alle " + files.length + " Dateien in Ordner speichern");
    b.onclick = async () => {
      const r = await window.mythos.files.saveAll(files, window.mythosFolder && window.mythosFolder());
      if (r && r.ok) b.textContent = "✓ " + r.count + " Dateien gespeichert"; else if (r && r.error) b.textContent = "Fehler: " + r.error;
    };
    bar.appendChild(b); box.appendChild(bar);
  }

  const cells = (row) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

  window.renderMarkdown = function (box, text, openLink) {
    openLink = openLink || (() => {});
    const lines = String(text).replace(/\r\n/g, "\n").split("\n");
    let i = 0, para = [];
    const flush = () => { if (!para.length) return; const p = mk("p"); inline(p, para.join("\n"), openLink); box.appendChild(p); para = []; };
    while (i < lines.length) {
      const line = lines[i];
      const fence = line.match(/^\s*(```+|~~~+)\s*(\S*)/);
      if (fence) {
        flush();
        const code = []; i++;
        while (i < lines.length && !lines[i].trim().startsWith(fence[1])) code.push(lines[i++]);
        const closed = i < lines.length;
        i++;
        // ```mythos-ui → intelligente Oberfläche (Karten, Regler, Diagramme …), siehe smartui.js.
        if (/^mythos-ui$/i.test(fence[2]) && window.MythosSmartUI) {
          box.appendChild(window.MythosSmartUI.render(code.join("\n"), { streaming: !closed, openLink: openLink, blobImages: true,
            send: (t) => window.mythosSendPrompt && window.mythosSendPrompt(t), copy: (t) => navigator.clipboard.writeText(t) }));
          continue;
        }
        const f = fileInfo(fence[2]);
        const lang = /^[\w+#.-]*/.exec(fence[2])[0], src = code.join("\n");
        if (f && /\.svg$/i.test(f.name) && !f.base64) { box.appendChild(pixelCard(src, closed, f.name.replace(/\.svg$/i, "").split("/").pop())); continue; }
        if (!f && isSvgCode(lang, src)) { box.appendChild(pixelCard(src, closed)); continue; }
        box.appendChild(f ? fileCard(f, src) : codeBlock(lang, src));
        continue;
      }
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) { flush(); const e = mk("h" + Math.min(6, h[1].length + 2)); inline(e, h[2], openLink); box.appendChild(e); i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); box.appendChild(mk("hr")); i++; continue; }
      if (/^\s*>/.test(line)) {
        flush(); const q = []; while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ""));
        const bq = mk("blockquote"); window.renderMarkdown(bq, q.join("\n"), openLink); box.appendChild(bq); continue;
      }
      if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
        flush();
        const table = mk("table"), head = mk("tr");
        cells(line).forEach((c) => inline(head.appendChild(mk("th")), c, openLink));
        table.appendChild(head); i += 2;
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
          const tr = mk("tr"); cells(lines[i++]).forEach((c) => inline(tr.appendChild(mk("td")), c, openLink)); table.appendChild(tr);
        }
        const sc = mk("div", "tablewrap"); sc.appendChild(table); box.appendChild(sc); continue;
      }
      const li = line.match(/^\s*([-*+]|\d+[.)])\s+(.*)$/);
      if (li) {
        flush();
        const ordered = /\d/.test(li[1]), list = mk(ordered ? "ol" : "ul");
        while (i < lines.length) {
          const m = lines[i].match(/^\s*([-*+]|\d+[.)])\s+(.*)$/);
          if (!m || /\d/.test(m[1]) !== ordered) break;
          const item = mk("li"); const task = m[2].match(/^\[([ xX])\]\s+(.*)$/);
          if (task) { item.appendChild(mk("span", "task", task[1] === " " ? "☐ " : "☑ ")); inline(item, task[2], openLink); } else inline(item, m[2], openLink);
          list.appendChild(item); i++;
          while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) { item.appendChild(document.createTextNode(" " + lines[i].trim())); i++; }
        }
        box.appendChild(list); continue;
      }
      if (!line.trim()) { flush(); i++; continue; }
      para.push(line); i++;
    }
    flush();
    saveAllBar(box);
  };
})();
