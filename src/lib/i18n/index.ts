import { en } from "./en";
import { id } from "./id";

export type Locale = "en" | "id";

export const DICTIONARIES = {
  en,
  id,
} as const;

export type Dictionary = (typeof DICTIONARIES)[Locale];

/** Returns the active localized copy dictionary for `en` (default) or `id`. */
export function getDictionary(locale: Locale): Dictionary {
  return locale === "id" ? DICTIONARIES.id : DICTIONARIES.en;
}
