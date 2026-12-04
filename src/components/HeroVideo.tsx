// Ruhiger, warmer Hintergrund (Terrakotta/Bernstein) statt Video – folgt Hell-/Dunkelmodus.
export function useForceDark() { /* Theme folgt jetzt der Nutzerwahl */ }

export default function HeroVideo({ className = "absolute inset-0" }: { className?: string }) {
  return (
    <div aria-hidden className={`${className} overflow-hidden pointer-events-none bg-background`}>
      <div className="absolute -top-40 left-1/2 -translate-x-1/2 h-[520px] w-[820px] rounded-full bg-primary/20 blur-[120px]" />
      <div className="absolute bottom-[-200px] right-[-120px] h-[420px] w-[520px] rounded-full bg-accent/20 blur-[120px]" />
    </div>
  );
}
