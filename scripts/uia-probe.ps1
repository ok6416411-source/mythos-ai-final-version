$ErrorActionPreference = 'Continue'
"PS $($PSVersionTable.PSVersion) CLR $($PSVersionTable.CLRVersion)"
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms
$n = Start-Process notepad -PassThru; Start-Sleep 3
$A = [Windows.Automation.AutomationElement]
$cs = @'
using System; using System.Text; using System.Windows.Automation;
public static class P { public static string Go(IntPtr h) { var b = new StringBuilder(); foreach (AutomationElement e in AutomationElement.FromHandle(h).FindAll(TreeScope.Descendants, Condition.TrueCondition)) { var c = e.Current; b.Append(c.ControlType.ProgrammaticName + "[" + c.ClassName + "," + c.FrameworkId + "]" + c.Name + " | "); if (b.Length > 900) break; } return b.ToString(); } }
'@
$h = (Get-Process -Id $n.Id -ErrorAction SilentlyContinue).MainWindowHandle; if (-not $h) { $h = (Get-Process notepad | Where-Object MainWindowHandle | Select-Object -First 1).MainWindowHandle }
"Fenster $h"
function T { @($A::FromHandle($h).FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition) | Select-Object -First 14 | ForEach-Object { $_.Current.ControlType.ProgrammaticName + '[' + $_.Current.ClassName + ']' + $_.Current.Name }) -join ' | ' }
"0 roh: $(T)"
try { $p = [Reflection.Assembly]::Load('UIAutomationClientsideProviders, Version=4.0.0.0, Culture=neutral, PublicKeyToken=31bf3856ad364e35'); "geladen $($p.Location)"; [Windows.Automation.ClientSettings]::RegisterClientSideProviderAssembly($p.GetName()); "registriert" } catch { "Registrierung: $_ $($_.Exception.InnerException)" }
"1 registriert: $(T)"
try { $t = $p.GetType('UIAutomationClientsideProviders.UIAutomationClientSideProviders'); $tab = $t.GetField('ClientSideProviderDescriptionTable').GetValue($null); "Tabelle $($tab.Count)"; [Windows.Automation.ClientSettings]::RegisterClientSideProviders($tab); "Tabelle registriert" } catch { "Tabelle: $_" }
"2 Tabelle: $(T)"
Add-Type -TypeDefinition $cs -ReferencedAssemblies UIAutomationClient, UIAutomationTypes, WindowsBase
"3 aus C#: $([P]::Go($h))"
# Weg 4: die Windows-eigene Schnittstelle (COM) ohne .NET-Hülle
$c = [Activator]::CreateInstance([Type]::GetTypeFromCLSID('ff48dba4-60ef-4201-aa87-54103eef594e')); "COM $($c.GetType().FullName)"
Get-ChildItem "$env:SystemRoot\System32\UIAutomationCore.dll", "$env:SystemRoot\Microsoft.NET\assembly\GAC_MSIL\UIAutomationClientsideProviders" -ErrorAction SilentlyContinue | ForEach-Object FullName
Stop-Process -Name notepad -ErrorAction SilentlyContinue
