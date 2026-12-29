// PC-Steuerung (Windows): Mythos liest Fenster als Text und bedient sie über die Windows-Bedienhilfen (UI Automation).
// Knöpfe und Felder werden direkt angesprochen – die Maus des Nutzers bleibt, wo sie ist. Nur wenn ein Programm das nicht kann,
// klickt Mythos kurz wirklich und setzt den Zeiger danach zurück. Der Hauptprozess zeichnet dazu einen eigenen Mythos-Zeiger (onPoint).
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { spawn } = require("child_process");

// Bleibt laufen und beantwortet je Zeile einen JSON-Auftrag. Nur ASCII, damit Windows PowerShell 5.1 die Datei sicher liest.
const HELPER = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
# Ohne diese Bausteine sind klassische Win32-Knoepfe und -Felder nur namenlose Flaechen.
try { $prov = [Reflection.Assembly]::Load('UIAutomationClientsideProviders, Version=4.0.0.0, Culture=neutral, PublicKeyToken=31bf3856ad364e35'); [Windows.Automation.ClientSettings]::RegisterClientSideProviderAssembly($prov.GetName()) } catch {}
Add-Type -TypeDefinition @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class MyWin {
  [StructLayout(LayoutKind.Sequential)] public struct PT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct KI { public ushort vk, scan; public uint flags, time; public IntPtr extra; public int p1, p2; }
  [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public KI ki; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out PT p);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, int d, UIntPtr e);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte sc, uint f, UIntPtr e);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint n, INPUT[] i, int size);
  static INPUT K(ushort scan, uint flags) { INPUT i = new INPUT(); i.type = 1; i.ki.scan = scan; i.ki.flags = flags; return i; }
  static INPUT V(ushort vk, uint flags) { INPUT i = new INPUT(); i.type = 1; i.ki.vk = vk; i.ki.flags = flags; return i; }
  public static uint Text(string s) {
    uint n = 0;
    foreach (char c in s) {
      INPUT[] a = c == '\n' ? new[] { V(13, 0), V(13, 2) } : new[] { K(c, 4), K(c, 6) };
      if (c == '\r') continue;
      n += SendInput(2, a, Marshal.SizeOf(typeof(INPUT))); System.Threading.Thread.Sleep(4);
    }
    return n;
  }
  public static void Front(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9);
    if (GetForegroundWindow() == h) return;
    keybd_event(18, 0, 0, UIntPtr.Zero); keybd_event(18, 0, 2, UIntPtr.Zero);
    SetForegroundWindow(h); System.Threading.Thread.Sleep(120);
  }
}
'@
[void][MyWin]::SetProcessDPIAware()
$utf = New-Object Text.UTF8Encoding($false)
$in = New-Object IO.StreamReader([Console]::OpenStandardInput(), $utf)
$out = New-Object IO.StreamWriter([Console]::OpenStandardOutput(), $utf); $out.AutoFlush = $true
$A = [Windows.Automation.AutomationElement]
$CT = [Windows.Automation.ControlType]
$script:els = @(); $script:win = [IntPtr]::Zero
$own = [int]$env:MYTHOS_PC_OWN

function Wins {
  $c = New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty, $CT::Window)
  $p = New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty, $CT::Pane)
  $l = @()
  foreach ($w in $A::RootElement.FindAll('Children', (New-Object Windows.Automation.OrCondition($c, $p)))) {
    try {
      $i = $w.Current; if (-not $i.Name -or $i.NativeWindowHandle -eq 0 -or $i.Name -eq 'Program Manager' -or $i.ClassName -eq 'Shell_TrayWnd') { continue }
      $n = ''; try { $n = (Get-Process -Id $i.ProcessId).ProcessName } catch {}
      $r = $i.BoundingRectangle
      $l += [pscustomobject]@{ title = $i.Name; app = $n; pid = $i.ProcessId; h = [int64]$i.NativeWindowHandle; min = [MyWin]::IsIconic([IntPtr]$i.NativeWindowHandle); front = ([MyWin]::GetForegroundWindow() -eq [IntPtr]$i.NativeWindowHandle); w = [int]$(if ($r.IsEmpty) { 0 } else { $r.Width }) }
    } catch {}
  }
  , $l
}
function Pick($app) {
  $l = Wins
  if ($app) {
    $m = @($l | Where-Object { $_.pid -ne $own -and ($_.title.ToLower().Contains($app.ToLower()) -or $_.app.ToLower().Contains($app.ToLower())) } | Sort-Object { -not $_.front }, { $_.min })
    if ($m.Count) { return [IntPtr]$m[0].h }
    return [IntPtr]::Zero
  }
  $f = [MyWin]::GetForegroundWindow(); $p = 0; [void][MyWin]::GetWindowThreadProcessId($f, [ref]$p)
  if ($f -ne [IntPtr]::Zero -and $p -ne $own -and @($l | Where-Object { [IntPtr]$_.h -eq $f }).Count) { return $f }
  if ($script:win -ne [IntPtr]::Zero -and [MyWin]::IsWindow($script:win)) { return $script:win }
  $m = @($l | Where-Object { $_.pid -ne $own -and -not $_.min }); if ($m.Count) { return [IntPtr]$m[0].h }
  [IntPtr]::Zero
}
$useful = 'Button,Edit,CheckBox,RadioButton,ComboBox,ListItem,MenuItem,TabItem,Hyperlink,TreeItem,Document,Slider,Spinner,SplitButton,DataItem,HeaderItem,Text'.Split(',')
function See($h) {
  $script:win = $h; $script:els = @()
  $root = $A::FromHandle($h)
  $q = New-Object Windows.Automation.CacheRequest
  foreach ($x in $A::NameProperty, $A::ControlTypeProperty, $A::BoundingRectangleProperty, $A::IsEnabledProperty, $A::IsOffscreenProperty, $A::IsPasswordProperty, $A::HasKeyboardFocusProperty, $A::AutomationIdProperty) { $q.Add($x) }
  foreach ($x in [Windows.Automation.ValuePattern]::Pattern, [Windows.Automation.TogglePattern]::Pattern, [Windows.Automation.SelectionItemPattern]::Pattern) { $q.Add($x) }
  foreach ($x in [Windows.Automation.ValuePattern]::ValueProperty, [Windows.Automation.TogglePattern]::ToggleStateProperty, [Windows.Automation.SelectionItemPattern]::IsSelectedProperty) { $q.Add($x) }
  $act = $q.Activate()
  try { $all = $root.FindAll('Descendants', [Windows.Automation.Automation]::ControlViewCondition) } finally { $act.Dispose() }
  $items = New-Object Collections.ArrayList; $n = 0; $more = 0
  foreach ($e in $all) {
    $c = $e.Cached; $t = $c.ControlType.ProgrammaticName.Substring(12)
    if ($useful -notcontains $t -or $c.IsOffscreen) { continue }
    $r = $c.BoundingRectangle; if ($r.IsEmpty -or $r.Width -lt 3 -or $r.Height -lt 3) { continue }
    $name = $c.Name; if (-not $name) { $name = '' }
    $val = ''; $state = ''; $o = $null
    if ($c.IsPassword) { $val = '***' } elseif ($e.TryGetCachedPattern([Windows.Automation.ValuePattern]::Pattern, [ref]$o)) { try { $val = [string]$o.Cached.Value } catch {} }
    if ($e.TryGetCachedPattern([Windows.Automation.TogglePattern]::Pattern, [ref]$o)) { try { $state = [string]$o.Cached.ToggleState } catch {} }
    if ($e.TryGetCachedPattern([Windows.Automation.SelectionItemPattern]::Pattern, [ref]$o)) { try { if ($o.Cached.IsSelected) { $state = 'Selected' } } catch {} }
    if ($t -eq 'Text' -and -not $name) { continue }
    if ($t -eq 'Document' -and -not $val) { try { $tp = $e.GetCurrentPattern([Windows.Automation.TextPattern]::Pattern); $val = $tp.DocumentRange.GetText(1500) } catch {} }
    if (-not $name -and -not $val -and $t -ne 'Edit' -and $t -ne 'Document') { if ($c.AutomationId) { $name = $c.AutomationId } else { continue } }
    if ($n -ge 220) { $more++; continue }
    $n++; $script:els += $e
    if ($val.Length -gt 1500) { $val = $val.Substring(0, 1500) }
    if ($name.Length -gt 300) { $name = $name.Substring(0, 300) }
    [void]$items.Add([pscustomobject]@{ id = $n; type = $t; name = $name; value = $val; state = $state; on = $c.IsEnabled; pw = $c.IsPassword; focus = $c.HasKeyboardFocus; x = [int]($r.X + $r.Width / 2); y = [int]($r.Y + $r.Height / 2) })
  }
  $w = $root.Current; $b = $w.BoundingRectangle; $pn = ''; try { $pn = (Get-Process -Id $w.ProcessId).ProcessName } catch {}
  @{ title = $w.Name; app = $pn; items = $items; more = $more; rect = @([int]$b.X, [int]$b.Y, [int]$b.Width, [int]$b.Height) }
}
function Get-El($id) { if ($id -lt 1 -or $id -gt $script:els.Count) { throw "NOEL" }; $script:els[$id - 1] }
function Pat($e, $p) { $o = $null; if ($e.TryGetCurrentPattern($p, [ref]$o)) { $o } else { $null } }
function RealClick($x, $y, $right, $times) {
  $o = New-Object MyWin+PT; [void][MyWin]::GetCursorPos([ref]$o)
  [void][MyWin]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 40
  $d = 2; $u = 4; if ($right) { $d = 8; $u = 16 }
  for ($i = 0; $i -lt $times; $i++) { [MyWin]::mouse_event($d, 0, 0, 0, [UIntPtr]::Zero); [MyWin]::mouse_event($u, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 50 }
  [void][MyWin]::SetCursorPos($o.X, $o.Y)
}
$VK = @{ ctrl = 17; shift = 16; alt = 18; win = 91; enter = 13; tab = 9; esc = 27; space = 32; back = 8; del = 46; ins = 45; home = 36; end = 35; pgup = 33; pgdn = 34; left = 37; up = 38; right = 39; down = 40; plus = 187; minus = 189; comma = 188; dot = 190 }
function Keys($list) {
  $codes = @(); foreach ($k in $list) {
    if ($VK.ContainsKey($k)) { $codes += $VK[$k] } elseif ($k -match '^f(\d{1,2})$') { $codes += 111 + [int]$Matches[1] } elseif ($k -match '^[a-z0-9]$') { $codes += [int][char]$k.ToUpper() } else { throw "NOKEY $k" }
  }
  $ext = 33, 34, 35, 36, 37, 38, 39, 40, 45, 46, 91
  foreach ($c in $codes) { [MyWin]::keybd_event($c, 0, $(if ($ext -contains $c) { 1 } else { 0 }), [UIntPtr]::Zero); Start-Sleep -Milliseconds 15 }
  [array]::Reverse($codes)
  foreach ($c in $codes) { [MyWin]::keybd_event($c, 0, $(if ($ext -contains $c) { 3 } else { 2 }), [UIntPtr]::Zero) }
}
function Do-It($m) {
  switch ($m.do) {
    'ping' { return @{ ok = $true } }
    'diag' {
      $h = Pick $m.app; $root = $A::FromHandle($h); $o = @()
      foreach ($v in 'Raw', 'Control', 'Content') { $cond = [Windows.Automation.Automation]::"$($v)ViewCondition"; try { $f = $root.FindAll('Descendants', $cond); $o += "$v $($f.Count): " + ((@($f) | Select-Object -First 12 | ForEach-Object { $_.Current.ControlType.ProgrammaticName + '=' + $_.Current.Name + ' off=' + $_.Current.IsOffscreen + ' ' + $_.Current.BoundingRectangle }) -join ' | ') } catch { $o += "$v Fehler " + $_ } }
      return @{ text = ($o -join [Environment]::NewLine); apt = [string][Threading.Thread]::CurrentThread.GetApartmentState() }
    }
    'windows' { return @{ windows = (Wins) } }
    'see' { $h = Pick $m.app; if ($h -eq [IntPtr]::Zero) { return @{ error = 'NOWIN'; windows = (Wins) } }; return (See $h) }
    'front' { $h = Pick $m.app; if ($h -eq [IntPtr]::Zero) { return @{ error = 'NOWIN'; windows = (Wins) } }; [MyWin]::Front($h); return (See $h) }
    'click' {
      if (-not $m.id) { [MyWin]::Front($script:win); RealClick $m.x $m.y ($m.button -eq 'right') $(if ($m.double) { 2 } else { 1 }); return @{ how = 'mouse' } }
      $e = Get-El $m.id
      if (-not $m.double -and $m.button -ne 'right' -and -not $m.mouse) {
        $p = Pat $e ([Windows.Automation.InvokePattern]::Pattern); if ($p) { $p.Invoke(); return @{ how = 'invoke' } }
        $p = Pat $e ([Windows.Automation.TogglePattern]::Pattern); if ($p) { $p.Toggle(); return @{ how = 'toggle' } }
        $p = Pat $e ([Windows.Automation.SelectionItemPattern]::Pattern); if ($p) { $p.Select(); return @{ how = 'select' } }
        $p = Pat $e ([Windows.Automation.ExpandCollapsePattern]::Pattern); if ($p) { if ($p.Current.ExpandCollapseState -eq 'Collapsed') { $p.Expand() } else { $p.Collapse() }; return @{ how = 'expand' } }
      }
      [MyWin]::Front($script:win); $r = $e.Current.BoundingRectangle; if ($r.IsEmpty) { throw 'NOEL' }
      RealClick ([int]($r.X + $r.Width / 2)) ([int]($r.Y + $r.Height / 2)) ($m.button -eq 'right') $(if ($m.double) { 2 } else { 1 }); return @{ how = 'mouse' }
    }
    'type' {
      if ($m.id) {
        $e = Get-El $m.id; if ($e.Current.IsPassword) { return @{ error = 'PASSWORD' } }
        $p = Pat $e ([Windows.Automation.ValuePattern]::Pattern)
        if ($p -and -not $p.Current.IsReadOnly -and -not $m.real -and -not $m.text.Contains([string][char]10)) {
          $t = $m.text; if ($m.add) { $t = $p.Current.Value + $t }
          $p.SetValue($t); Start-Sleep -Milliseconds 60
          if ($p.Current.Value -eq $t) { if ($m.enter) { [MyWin]::Front($script:win); $e.SetFocus(); Keys @('enter') }; return @{ how = 'value' } }
        }
        [MyWin]::Front($script:win); $e.SetFocus(); Start-Sleep -Milliseconds 60
        if (-not $m.add) { Keys @('ctrl', 'a') }
      } else {
        [MyWin]::Front($script:win)
        try { if ($A::FocusedElement.Current.IsPassword) { return @{ error = 'PASSWORD' } } } catch {}
      }
      $n = [MyWin]::Text($m.text); if ($m.enter) { Keys @('enter') }
      return @{ how = 'keys'; sent = $n }
    }
    'key' { [MyWin]::Front($script:win); if ($m.id) { (Get-El $m.id).SetFocus() }; for ($i = 0; $i -lt [Math]::Max(1, [Math]::Min(50, [int]$m.times)); $i++) { Keys @($m.keys); Start-Sleep -Milliseconds 25 }; return @{ how = 'keys' } }
    'scroll' {
      [MyWin]::Front($script:win); $r = $A::FromHandle($script:win).Current.BoundingRectangle; $x = [int]($r.X + $r.Width / 2); $y = [int]($r.Y + $r.Height / 2)
      if ($m.id) { $b = (Get-El $m.id).Current.BoundingRectangle; $x = [int]($b.X + $b.Width / 2); $y = [int]($b.Y + $b.Height / 2) }
      $o = New-Object MyWin+PT; [void][MyWin]::GetCursorPos([ref]$o); [void][MyWin]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 40
      [MyWin]::mouse_event(2048, 0, 0, [int]$m.by, [UIntPtr]::Zero); Start-Sleep -Milliseconds 80; [void][MyWin]::SetCursorPos($o.X, $o.Y); return @{ how = 'wheel' }
    }
    'drag' {
      [MyWin]::Front($script:win); $o = New-Object MyWin+PT; [void][MyWin]::GetCursorPos([ref]$o)
      [void][MyWin]::SetCursorPos($m.x, $m.y); Start-Sleep -Milliseconds 60; [MyWin]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero)
      for ($i = 1; $i -le 20; $i++) { [void][MyWin]::SetCursorPos([int]($m.x + ($m.tox - $m.x) * $i / 20), [int]($m.y + ($m.toy - $m.y) * $i / 20)); Start-Sleep -Milliseconds 12 }
      [MyWin]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [void][MyWin]::SetCursorPos($o.X, $o.Y); return @{ how = 'mouse' }
    }
    'open' {
      $a = @(Get-StartApps | Where-Object { $_.Name.ToLower().Contains($m.app.ToLower()) } | Sort-Object { $_.Name.Length })
      if ($a.Count) { Start-Process ('shell:AppsFolder\' + $a[0].AppID); return @{ how = 'app'; app = $a[0].Name } }
      $c = Get-Command $m.app -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($c) { Start-Process $c.Source; return @{ how = 'exe'; app = $m.app } }
      return @{ error = 'NOAPP' }
    }
    'shot' {
      $r = [Windows.Forms.SystemInformation]::VirtualScreen; $x = $r.X; $y = $r.Y; $w = $r.Width; $h = $r.Height
      if ($m.app -or $m.window) { $hw = Pick $m.app; if ($hw -ne [IntPtr]::Zero) { [MyWin]::Front($hw); $script:win = $hw; $b = $A::FromHandle($hw).Current.BoundingRectangle; if (-not $b.IsEmpty) { $x = [int]$b.X; $y = [int]$b.Y; $w = [int]$b.Width; $h = [int]$b.Height } } }
      $bmp = New-Object Drawing.Bitmap($w, $h); $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($x, $y, 0, 0, $bmp.Size); $g.Dispose()
      $k = [Math]::Min(1, 1280 / [Math]::Max($w, $h)); $s = New-Object Drawing.Bitmap($bmp, [int]($w * $k), [int]($h * $k)); $ms = New-Object IO.MemoryStream
      $s.Save($ms, [Drawing.Imaging.ImageFormat]::Jpeg); $bmp.Dispose(); $s.Dispose()
      return @{ image = [Convert]::ToBase64String($ms.ToArray()); x = $x; y = $y; k = $k; w = [int]($w * $k); h = [int]($h * $k) }
    }
  }
  @{ error = 'NODO' }
}
$out.WriteLine('{"ready":true}')
while ($null -ne ($line = $in.ReadLine())) {
  if (-not $line) { continue }
  $id = 0
  try { $m = $line | ConvertFrom-Json; $id = $m.n; $r = Do-It $m } catch { $r = @{ error = [string]$_.Exception.Message } }
  $r.n = $id
  $out.WriteLine((ConvertTo-Json $r -Depth 5 -Compress))
}
`;

const KEY = { strg: "ctrl", control: "ctrl", ctrl: "ctrl", umschalt: "shift", shift: "shift", alt: "alt", win: "win", windows: "win", enter: "enter", eingabe: "enter", return: "enter", tab: "tab", esc: "esc", escape: "esc", leertaste: "space", space: "space", rücktaste: "back", backspace: "back", entf: "del", delete: "del", del: "del", einfg: "ins", insert: "ins", pos1: "home", home: "home", ende: "end", end: "end", bildauf: "pgup", pageup: "pgup", bildab: "pgdn", pagedown: "pgdn", links: "left", left: "left", arrowleft: "left", hoch: "up", oben: "up", up: "up", arrowup: "up", rechts: "right", right: "right", arrowright: "right", runter: "down", unten: "down", down: "down", arrowdown: "down", "-": "minus", minus: "minus", plus: "plus", ",": "comma", ".": "dot" };
/** „Strg+Umschalt+S“ → ["ctrl","shift","s"] */
function keyList(text) {
  const s = String(text || "").trim(); if (!s) return [];
  const parts = (/\+\+$/.test(s) ? s.slice(0, -1) + "plus" : s).split(/\s*\+\s*/).filter(Boolean);
  return parts.map((p) => { const k = p.toLowerCase(); return KEY[k] || k; });
}
const TYPE = { Button: "Knopf", SplitButton: "Knopf", Edit: "Feld", CheckBox: "Haken", RadioButton: "Auswahl", ComboBox: "Liste", ListItem: "Eintrag", MenuItem: "Menü", TabItem: "Reiter", Hyperlink: "Link", TreeItem: "Zweig", Document: "Text", Slider: "Regler", Spinner: "Zahl", DataItem: "Zeile", HeaderItem: "Spalte", Text: "" };
const STATE = { On: "an", Off: "aus", Selected: "gewählt", Indeterminate: "halb" };
/** Fenster als kurze Liste, die auch schwache Modelle sicher lesen: „12 Knopf „Speichern““ */
function describe(v) {
  const seen = new Set(), rows = [];
  for (const e of v.items || []) {
    const name = String(e.name || "").replace(/\s+/g, " ").trim(), val = String(e.value || "").trim();
    if (e.type === "Text") { if (seen.has(name)) continue; seen.add(name); rows.push("   " + name); continue; }
    seen.add(name);
    rows.push(e.id + " " + (TYPE[e.type] || e.type) + (name ? " „" + name + "“" : "") + (e.pw ? " (Passwort, füllt der Nutzer aus)" : val && val !== name ? " = " + (val.length > 400 ? val.slice(0, 400) + " …" : val) : e.type === "Edit" ? " (leer)" : "") + (STATE[e.state] ? " [" + STATE[e.state] + "]" : "") + (e.on === false ? " [gesperrt]" : "") + (e.focus ? " ←" : ""));
  }
  let text = rows.join("\n"); if (text.length > 9000) text = text.slice(0, 9000) + "\n… (gekürzt)";
  return "Fenster „" + v.title + "“ (" + v.app + ")\n" + (text || "Dieses Programm gibt keine Bedienelemente preis. Nimm do:\"shot\" für ein Bild und klicke dann mit x und y.") + (v.more ? "\n… und " + v.more + " weitere Elemente. Scrolle oder öffne den passenden Bereich." : "");
}
// Das entscheidet immer der Nutzer, auch wenn Mythos sonst ohne Nachfrage arbeitet.
const RISKY = /(?<!\p{L})(?:jetzt (?:kaufen|bezahlen)|kostenpflichtig|zahlungspflichtig|bezahlen|überweis\p{L}*|(?:bestellung|kauf|zahlung) (?:abschließen|bestätigen)|place order|buy now|pay(?: now)?|purchase|checkout|transfer|konto löschen|delete account|endgültig löschen|permanently delete|formatieren|format|zurücksetzen|factory reset|deinstallieren|uninstall)(?!\p{L})/iu;

/** opts: onPoint({ x, y, label, click }) bewegt den eigenen Zeiger, own = Prozessnummer von Mythos selbst (nie bedienen). */
function createPc(opts = {}) {
  let p = null, buf = "", seq = 0, last = null, shot = null; const wait = new Map();
  const file = () => {
    const f = path.join(os.homedir(), ".mythos", "pc", "helfer.ps1");
    fs.mkdirSync(path.dirname(f), { recursive: true }); if (!fs.existsSync(f) || fs.readFileSync(f, "utf8") !== HELPER) fs.writeFileSync(f, HELPER); return f;
  };
  const stop = () => { const q = p; p = null; buf = ""; for (const w of wait.values()) w({ error: "GONE" }); wait.clear(); if (q) try { q.kill(); } catch { /* schon zu Ende */ } };
  const start = () => new Promise((ok) => {
    if (p) return ok("");
    let err = "", up = false; const q = spawn(opts.shell || "powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", file()], { windowsHide: true, env: { ...process.env, MYTHOS_PC_OWN: String(opts.own || process.pid) } });
    p = q; const to = setTimeout(() => { if (!up) { stop(); ok("Die Windows-Bedienhilfe startet nicht."); } }, 30000);
    q.on("error", (e) => { clearTimeout(to); if (p === q) stop(); ok(e.message); });
    q.on("close", () => { clearTimeout(to); if (p === q) stop(); if (!up) ok("Die Windows-Bedienhilfe startet nicht: " + err.trim().slice(0, 400)); });
    q.stderr.on("data", (d) => { err = (err + d).slice(-2000); }); q.stdin.on("error", () => {});
    q.stdout.setEncoding("utf8"); q.stdout.on("data", (d) => {
      buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) {
        const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); let j; try { j = JSON.parse(l); } catch { continue; }
        if (j.ready) { up = true; clearTimeout(to); ok(""); } else if (wait.has(j.n)) { const w = wait.get(j.n); wait.delete(j.n); w(j); }
      }
    });
  });
  async function send(m, ms = 20000) {
    const bad = await start(); if (bad) return { error: bad };
    const n = ++seq;
    return new Promise((ok) => {
      const to = setTimeout(() => { wait.delete(n); stop(); ok({ error: "TIMEOUT" }); }, ms);
      wait.set(n, (r) => { clearTimeout(to); ok(r); }); p.stdin.write(JSON.stringify({ ...m, n }) + "\n");
    });
  }
  const rest = (ms) => new Promise((r) => setTimeout(r, ms));
  const list = (l) => (l || []).filter((w) => w.w > 0 || w.min).map((w) => "- „" + w.title + "“ (" + w.app + ")" + (w.front ? " ← vorne" : w.min ? " minimiert" : "")).join("\n") || "Keine Fenster offen.";
  const find = (t) => { const k = t.id != null ? Number(t.id) : NaN, l = (last && last.items) || []; if (k) return l.find((e) => e.id === k); const w = String(t.on || t.target || t.name_ || "").toLowerCase().trim(); return w ? l.find((e) => String(e.name).toLowerCase() === w) || l.find((e) => String(e.name).toLowerCase().includes(w)) : null; };
  const spot = (t, a, b) => (shot && t.image !== false ? { x: Math.round(shot.x + Number(a) / shot.k), y: Math.round(shot.y + Number(b) / shot.k) } : { x: Number(a), y: Number(b) });
  async function look(app, lead) {
    const v = await send({ do: "see", app: app || "" });
    if (v.error === "NOWIN") return { result: (lead ? lead + "\n\n" : "") + (app ? "FEHLER: Kein Fenster „" + app + "“. " : "") + "Offene Fenster:\n" + list(v.windows) };
    if (v.error) return { result: (lead ? lead + "\n\n" : "") + "FEHLER: Das Fenster ließ sich nicht lesen (" + v.error + "). Versuch es noch einmal oder nimm do:\"shot\"." };
    last = v; shot = null; return { result: (lead ? lead + "\n\n" : "") + describe(v) };
  }
  /** Fragt der Aufruf nach etwas, das nur der Nutzer entscheiden darf? → Klartext oder "" */
  function risky(t) { const act = String(t.do || "see"); if (act !== "click" && act !== "key") return ""; const e = find(t); return e && RISKY.test(e.name) ? "Mythos möchte auf „" + e.name + "“ klicken (Fenster „" + last.title + "“)." : ""; }
  async function tool(t) {
    if (process.platform !== "win32" && !opts.shell) return { result: "FEHLER: Die PC-Steuerung gibt es bisher nur unter Windows. Nimm run für Befehle." };
    let act = String(t.do || t.action || "see").toLowerCase(); act = { list: "windows", fenster: "windows", look: "see", lesen: "see", klick: "click", tippen: "type", write: "type", press: "key", keys: "key", taste: "key", start: "open", screenshot: "shot", focus: "front", wait: "wait" }[act] || act;
    if (act === "windows") { const r = await send({ do: "windows" }); return { result: r.error ? "FEHLER: " + r.error : "Offene Fenster:\n" + list(r.windows) }; }
    if (act === "see") return look(t.app || t.window);
    if (act === "wait") { await rest(Math.min(20, Math.max(.2, Number(t.seconds) || 2)) * 1000); return look(t.app); }
    if (act === "front") { const r = await send({ do: "front", app: String(t.app || "") }); if (r.error) return look(t.app); last = r; shot = null; return { result: describe(r) }; }
    if (act === "shot") {
      if (opts.hide) opts.hide(true); const r = await send({ do: "shot", app: String(t.app || ""), window: t.all ? 0 : 1 }); if (opts.hide) opts.hide(false);
      if (r.error) return { result: "FEHLER: Das Bild ging nicht (" + r.error + ")." };
      shot = { x: r.x, y: r.y, k: r.k }; return { result: "Bild vom Bildschirm, " + r.w + "×" + r.h + ". Klickst du mit x und y, zählen die Bildpunkte in diesem Bild.", image: { media_type: "image/jpeg", data: r.image }, shotNote: true };
    }
    if (act === "open") {
      const name = String(t.app || t.name_ || t.path || "").trim(); if (!name) return { result: "FEHLER: app fehlt." };
      const before = await send({ do: "windows" }), had = new Set((before.windows || []).map((w) => w.h)), r = await send({ do: "open", app: name }, 30000);
      if (r.error) return { result: r.error === "NOAPP" ? "FEHLER: „" + name + "“ steht nicht im Startmenü. Such es mit run (Skill computer) oder nimm einen anderen Teil des Namens." : "FEHLER: " + r.error };
      for (const end = Date.now() + 12000; Date.now() < end;) { await rest(400); const n = await send({ do: "windows" }), w = (n.windows || []).find((x) => !had.has(x.h)); if (w) { await rest(500); return look(w.title, "✓ " + (r.app || name) + " ist offen."); } }
      return look("", "„" + (r.app || name) + "“ wurde gestartet, ein neues Fenster kam noch nicht.");
    }
    // Ab hier wird bedient: Ziel suchen, eigenen Zeiger hinschicken, handeln, neuen Stand zurückgeben.
    if (!last && !shot) await look(t.app); if (t.app && last && !(last.title + " " + last.app).toLowerCase().includes(String(t.app).toLowerCase())) await look(t.app);
    const e = find(t), named = t.id != null || t.on || t.target, m = { do: act };
    if (named && !e) return look("", "FEHLER: „" + (t.id != null ? t.id : t.on || t.target) + "“ gibt es in diesem Fenster nicht. Das ist der Stand jetzt:");
    if (e && e.on === false && act === "click") return { result: "FEHLER: „" + e.name + "“ ist gerade gesperrt. Meist fehlt vorher eine Eingabe." };
    const at = e ? { x: e.x, y: e.y } : t.x != null ? spot(t, t.x, t.y) : null; if (e) m.id = e.id;
    if (act === "click" || act === "drag") { if (!at) return { result: "FEHLER: Sag mit id (Nummer aus der Liste) oder on (Beschriftung), worauf du klickst." }; if (!e) Object.assign(m, at); m.button = /recht|right/i.test(String(t.button || "")) ? "right" : "left"; m.double = !!t.double; m.mouse = !!t.mouse; }
    if (act === "drag") { const b = spot(t, t.tox != null ? t.tox : (t.to || [])[0], t.toy != null ? t.toy : (t.to || [])[1]); if (!(b.x >= -1e5)) return { result: "FEHLER: Für drag brauchst du x, y und to:[x,y]." }; Object.assign(m, at, { tox: b.x, toy: b.y }); }
    if (act === "type") { m.text = String(t.text != null ? t.text : ""); m.add = !!t.add; m.enter = !!t.enter; if (e && e.pw) return { result: "FEHLER: Das ist ein Passwortfeld. Passwörter gibt nur der Nutzer selbst ein. Bitte ihn darum und warte." }; }
    if (act === "key") { m.keys = keyList(t.keys || t.key); m.times = Number(t.times) || 1; if (!m.keys.length) return { result: "FEHLER: keys fehlt, z. B. \"Strg+S\"." }; if (m.keys.includes("win") && m.keys.includes("l")) return { result: "FEHLER: Den PC sperren darf nur der Nutzer." }; }
    if (act === "scroll") m.by = (/hoch|up|oben/i.test(String(t.dir || "")) ? 1 : -1) * 120 * Math.max(1, Math.min(30, Number(t.amount) || 5));
    if (!["click", "drag", "type", "key", "scroll"].includes(act)) return { result: "FEHLER: do kennt nur windows, open, see, click, type, key, scroll, drag, wait, shot." };
    if (at && opts.onPoint) { opts.onPoint({ x: at.x, y: at.y, click: act === "click", label: act === "type" ? "schreibt" : act === "click" && e ? e.name.slice(0, 40) : "" }); await rest(280); }
    const r = await send(m, act === "type" ? 20000 + m.text.length * 12 : 8000), what = act === "click" ? "Geklickt" + (e ? ": „" + e.name + "“" : "") : act === "type" ? "Eingegeben" : act === "key" ? "Gedrückt: " + (t.keys || t.key) : act === "scroll" ? "Gescrollt" : "Gezogen";
    if (r.error === "PASSWORD") return { result: "FEHLER: Das ist ein Passwortfeld. Passwörter gibt nur der Nutzer selbst ein." };
    if (r.error === "NOEL") return look("", "FEHLER: Das Element gibt es nicht mehr, das Fenster hat sich geändert. Stand jetzt:");
    if (/^NOKEY/.test(r.error || "")) return { result: "FEHLER: Die Taste „" + r.error.slice(6) + "“ kenne ich nicht." };
    if (r.error && r.error !== "TIMEOUT") return look("", "FEHLER: " + r.error + "\nStand jetzt:");
    if (r.sent === 0 && m.text) return { result: "FEHLER: Windows hat die Eingabe blockiert, vermutlich läuft das Programm als Administrator." };
    await rest(Number(t.pause) ? Math.min(10, t.pause) * 1000 : 450);
    return look("", "✓ " + what + (r.error === "TIMEOUT" ? " (vermutlich hat sich ein Dialog geöffnet)" : "") + ". Stand jetzt:");
  }
  return { tool, stop, risky, describe, send };
}
const PC_PROMPT = '\n\nPC-STEUERUNG: Du kannst Programme auf dem PC des Nutzers selbst bedienen, mit einem eigenen Zeiger, der ihn nicht stört. Werkzeug: <tool>{"name":"pc","do":"open","app":"Rechner"}</tool>, dann do "see" (Fenster lesen, Elemente mit Nummern), "click" (id), "type" (id, text, enter), "key" (keys "Strg+S"), "scroll", "wait", "windows", "shot" (Bild). Nach jeder Aktion bekommst du den neuen Stand. Nimm es, wenn der Nutzer ein Programm bedient haben will; Dateien und Befehle gehen mit run schneller. Mehr dazu: Skill computer.';
module.exports = { createPc, describe, keyList, RISKY, HELPER, PC_PROMPT };
