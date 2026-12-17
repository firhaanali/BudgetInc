import { describe, expect, it } from "vitest";
import { parseWithAI, type ParsedTx } from "@/lib/ai";

// Calls the real model, so it runs only through `npm run eval`, never in `npm test`
if (!process.env.OPENROUTER_API_KEY) throw new Error("Isi OPENROUTER_API_KEY di .env.local untuk menjalankan eval");

const NOW = new Date("2026-12-17T12:00:00+07:00");
const ACCOUNTS = ["BRI", "Cash", "GoPay", "Shopee PayLater", "Piutang Sari", "Utang Budi"];
const SALARY = "BRI";

type Want = Partial<Pick<ParsedTx, "type" | "amount" | "category" | "account" | "to_account">>;

// Each case is one way the user really writes a note, with only the fields that must come out right
const CASES: [string, Want[]][] = [
  ["makan bakso 25rb pakai gopay", [{ type: "expense", amount: 25_000, category: "Makan & Minum", account: "GoPay" }]],
  ["bensin 30 ribu cash", [{ type: "expense", amount: 30_000, category: "Transportasi", account: "Cash" }]],
  ["bayar kos 1,5jt", [{ type: "expense", amount: 1_500_000, category: "Tempat Tinggal" }]],
  ["spaylater beli kaos 89rb", [{ type: "expense", amount: 89_000, category: "Belanja", account: "Shopee PayLater" }]],
  ["bayar dobel parkir 5rb pakai cash", [{ type: "expense", amount: 5_000, category: "Lainnya", account: "Cash" }]],

  // Lending, borrowing and giving
  [
    "5000 catat sebagai pengeluaran, Kak Dina pinjam uang akan tetapi kemungkinan tidak kembali pakai cash",
    [{ type: "expense", amount: 5_000, category: "Lainnya", account: "Cash" }],
  ],
  ["Sis Ega pinjam uang 50rb lewat gopay", [{ type: "transfer", amount: 50_000, account: "GoPay", to_account: "Piutang Ega" }]],
  ["minjemin Budi 100rb dari BRI", [{ type: "transfer", amount: 100_000, account: "BRI", to_account: "Piutang Budi" }]],
  ["kasih adik 20rb cash, ga usah balikin", [{ type: "expense", amount: 20_000, category: "Lainnya", account: "Cash" }]],
  ["dibayarin Budi makan 40rb", [{ type: "expense", amount: 40_000, category: "Makan & Minum", account: "Utang Budi" }]],
  ["pinjam ke Budi 200rb masuk BRI", [{ type: "transfer", amount: 200_000, account: "Utang Budi", to_account: "BRI" }]],
  ["bayar utang ke Budi 50rb pakai gopay", [{ type: "transfer", amount: 50_000, account: "GoPay", to_account: "Utang Budi" }]],
  ["Sari balikin 30rb ke BRI", [{ type: "transfer", amount: 30_000, account: "Piutang Sari", to_account: "BRI" }]],
  [
    "makan bertiga sama Budi dan Sari 90rb aku yang bayar pakai BRI",
    [
      { type: "expense", amount: 30_000, category: "Makan & Minum", account: "BRI" },
      { type: "transfer", amount: 30_000, account: "BRI", to_account: "Piutang Budi" },
      { type: "transfer", amount: 30_000, account: "BRI", to_account: "Piutang Sari" },
    ],
  ],

  // Own money moving and investments
  ["tarik tunai 500rb dari BRI", [{ type: "transfer", amount: 500_000, account: "BRI", to_account: "Cash" }]],
  ["top up gopay 100rb dari BRI", [{ type: "transfer", amount: 100_000, account: "BRI", to_account: "GoPay" }]],
  ["beli reksadana di Bibit 1jt", [{ type: "expense", amount: 1_000_000, category: "Investasi" }]],
  ["jual saham 700rb masuk BRI", [{ type: "income", amount: 700_000, category: "Pencairan Investasi", account: "BRI" }]],

  // Bank emails
  [
    "BRI: Transaksi QRIS sebesar Rp 45.000,00 di KOPI SENJA berhasil pada 17/12/2026 08:10 WIB",
    [{ type: "expense", amount: 45_000, category: "Makan & Minum", account: "BRI" }],
  ],
  ["Kode OTP Anda 123456. Jangan berikan kode ini kepada siapapun.", []],
];

const order = (t: { type?: string; to_account?: string | null }) => `${t.type}:${t.to_account ?? ""}`;
const sorted = <T extends Want>(list: T[]) => [...list].sort((a, b) => order(a).localeCompare(order(b)));

describe.concurrent("parseWithAI", () => {
  for (const [input, want] of CASES) {
    it(input, async () => {
      const got = await parseWithAI(input, NOW, ACCOUNTS, SALARY);
      expect(got).toHaveLength(want.length);
      expect(sorted(got)).toMatchObject(sorted(want));
    });
  }
});
