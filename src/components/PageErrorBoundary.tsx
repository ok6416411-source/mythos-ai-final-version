import { Component, type ErrorInfo, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { reportError } from "@/lib/errorReport";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

type Props = { children: ReactNode; resetKey: string };
type State = { error: Error | null };

/** Fängt Abstürze einer Seite ab: statt weißer Seite eine Meldung mit Neu-laden. Setzt sich beim Seitenwechsel zurück. */
class Boundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State { return { error }; }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Seite abgestürzt:", error, info.componentStack);
    void reportError(error, info.componentStack || "");
  }

  componentDidUpdate(prev: Props) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div role="alert" className="min-h-[100dvh] flex items-center justify-center bg-background px-6 text-foreground">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-destructive/10 text-destructive">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="font-sans text-2xl font-semibold tracking-tight">Hier ist etwas schiefgelaufen</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Diese Seite konnte nicht angezeigt werden. Deine Chats und Einstellungen sind nicht betroffen.
          </p>
          <pre className="mt-4 max-h-24 overflow-auto rounded-lg bg-muted px-3 py-2 text-left font-mono text-[11px] text-muted-foreground">{String(error.message || error).slice(0, 300)}</pre>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90">
              <RotateCcw className="h-4 w-4" /> Neu laden
            </button>
            <a href="/" className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm font-medium hover:bg-secondary">
              <Home className="h-4 w-4" /> Zur Startseite
            </a>
          </div>
        </div>
      </div>
    );
  }
}

export default function PageErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <Boundary resetKey={pathname}>{children}</Boundary>;
}
