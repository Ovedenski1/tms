export const LANGS = [
  { code: "en", label: "English", flag: "🇬🇧" },
  { code: "bg", label: "Bulgarian", flag: "🇧🇬" },
  { code: "de", label: "German", flag: "🇩🇪" },
  { code: "fr", label: "French", flag: "🇫🇷" },
  { code: "es", label: "Spanish", flag: "🇪🇸" },
  { code: "it", label: "Italian", flag: "🇮🇹" },
  { code: "tr", label: "Turkish", flag: "🇹🇷" },
  { code: "ru", label: "Russian", flag: "🇷🇺" },
] as const;

export function pairLabel(source: string, target: string) {
  return `${source.toUpperCase()} → ${target.toUpperCase()}`;
}

export function pairKey(source: string, target: string) {
  return `${source.toLowerCase()}-${target.toLowerCase()}`;
}
