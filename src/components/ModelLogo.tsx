import { kit } from "@/lib/mythosKit";

/** Eigenes Logo je Modellfamilie (Abwandlung des Mythos-Logos), in der Textfarbe. */
export default function ModelLogo({ id, size = 18, color, className = "" }: { id: string; size?: number; color?: string; className?: string }) {
  // Fester, eigener SVG-Text aus agentkit.js – kein fremder Inhalt.
  return <span aria-hidden className={`inline-flex shrink-0 [&>svg]:!h-full [&>svg]:!w-full ${className}`} style={{ width: size, height: size, color }} dangerouslySetInnerHTML={{ __html: kit.modelLogo(id, size) }} />;
}
