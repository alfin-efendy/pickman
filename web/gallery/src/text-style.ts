/** One of the ten text styles, for the attribute `style`. The name is the one in CSS. */
export function textStyle(name: string): string {
  const part = (what: string) => `var(--pm-text-${name}-${what})`
  return [
    `font: ${part("weight")} ${part("size")} / ${part("line")} ${part("family")}`,
    `letter-spacing: calc(${part("tracking")} * 1em)`,
  ].join("; ")
}
