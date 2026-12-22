// Arbeitsschritte auf der Website: dieselben Symbole, Sätze und dasselbe einfarbige Logo wie in Mythos Code (mythos-code-shared/steps.js).
import "@/lib/mythos-code-shared/steps.js";

export type StepInfo = { icon: string; tone: string; title: string; detail: string; server?: string; tool?: string };
type Steps = { describe(text: string): StepInfo; connector(server: string, tool: string): StepInfo; iconSvg(name: string): string; summarize(texts: string[]): { title: string; detail: string }; LOGO: string };

const S = (globalThis as unknown as { MythosSteps: Steps }).MythosSteps;
export const describeStep = S.describe;
export const connectorStep = S.connector;
export const stepIconSvg = S.iconSvg;
export const summarizeSteps = S.summarize;
export const LOGO_SVG = S.LOGO;
