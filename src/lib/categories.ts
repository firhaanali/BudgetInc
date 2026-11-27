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
  "Lainnya",
] as const;

export const INCOME_CATEGORIES = ["Gaji", "Pemasukan Lain"] as const;

export type TxType = "expense" | "income";

export function normalizeCategory(type: TxType, category: unknown): string {
  const list: readonly string[] = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  return typeof category === "string" && list.includes(category)
    ? category
    : type === "income"
      ? "Pemasukan Lain"
      : "Lainnya";
}
