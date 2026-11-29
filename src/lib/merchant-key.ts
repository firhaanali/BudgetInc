/** Normalised merchant name used to recognise the same place: "BAKMI JAYA, Tebet" and "bakmi jaya tebet" match. */
export function merchantKey(name: string | null | undefined): string | null {
  if (!name) return null;
  const key = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return key.length >= 2 ? key.slice(0, 80) : null;
}

/** The same normalisation in SQL, for matching stored transactions. */
export const MERCHANT_KEY_SQL = "trim(regexp_replace(lower(merchant), '[^a-z0-9]+', ' ', 'g'))";
