export const EXPENSE_CATEGORIES = [
  "Makan & Minum",
  "Transportasi",
  "Belanja",
  "Tempat Tinggal",
  "Tagihan",
  "Cicilan",
  "Langganan",
  "Hiburan",
  "Kesehatan",
  "Pendidikan",
  "Transfer Keluar",
  "Investasi",
  "Lainnya",
] as const;

export const INCOME_CATEGORIES = ["Gaji", "Pencairan Investasi", "Pemasukan Lain"] as const;

// Mutual funds and stocks are not spending but are no longer free to spend
export const INVESTMENT = "Investasi";
export const INVESTMENT_RETURN = "Pencairan Investasi";
export const TRANSFER = "Pindah Dana";

export type TxType = "expense" | "income" | "transfer";

export function normalizeCategory(type: TxType, category: unknown): string {
  if (type === "transfer") return TRANSFER;
  const list: readonly string[] = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  return typeof category === "string" && list.includes(category)
    ? category
    : type === "income"
      ? "Pemasukan Lain"
      : "Lainnya";
}
