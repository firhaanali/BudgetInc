# BudgetInc

Aplikasi keuangan pribadi untuk HP (PWA) yang menghitung anggaran **dari gajian ke gajian**, bukan per tanggal 1. Pengeluaran cukup ditulis seperti chat ("makan 25rb pakai ovo"), difoto dari struk, atau ditangkap otomatis dari email notifikasi bank. AI yang mengubahnya jadi transaksi.

Satu deployment dipakai satu orang. Data Anda ada di database Anda sendiri.

## Fitur

- Periode gajian ke gajian. Tanggal gajian bisa diatur, dan otomatis maju atau mundur kalau jatuh di akhir pekan atau hari libur nasional.
- Catat pakai bahasa sehari-hari, foto struk, atau email bank (lewat iOS Shortcuts). Catatan yang diketik tanpa sinyal dikirim otomatis begitu online.
- Saldo per rekening, PayLater atau kartu kredit dengan tanggal tutup tagihan dan jatuh tempo, serta cicilan dan langganan bulanan.
- Utang dan piutang dengan teman, termasuk patungan.
- Rencana: berapa yang aman dibelanjakan sampai gajian, perkiraan sisa gaji berikutnya, dan wishlist.
- Analisis per kategori dan per tempat, batas pengeluaran, notifikasi push, widget iPhone, ekspor CSV, dan backup mingguan.

## Yang dibutuhkan

| Layanan | Untuk | Biaya |
|---|---|---|
| [Vercel](https://vercel.com) | Hosting dan cron | Gratis (Hobby) |
| [Neon](https://neon.tech) Postgres, lewat Vercel Marketplace | Database | Gratis |
| [OpenRouter](https://openrouter.ai) | AI pembaca catatan, struk, dan email | Bayar per pemakaian, biasanya beberapa ribu rupiah per bulan |
| Vercel Blob (opsional) | Backup mingguan | Gratis |

## Pasang sendiri

1. Fork repo ini, lalu import ke Vercel (**Add New → Project**). Region `sin1` (Singapura) sudah diatur di `vercel.json`.
2. Di project Vercel, buka **Storage**, tambahkan **Neon** (otomatis mengisi `DATABASE_URL`). Opsional: tambahkan **Blob** untuk backup.
3. Isi environment variables. Daftarnya ada di [.env.example](.env.example). Token acak bisa dibuat dengan `openssl rand -hex 24`, dan kunci push dengan `npx web-push generate-vapid-keys`.
4. Buat tabel database:
   ```bash
   vercel env pull .env.local
   npm install
   npm run db:init
   ```
5. Deploy, lalu buka `https://<domain-anda>/open#k=<ACCESS_KEY>` di Safari HP. Pilih **Share → Add to Home Screen**.
6. Ikuti kartu **Mulai di sini** di beranda: isi gaji, tanggal gajian, dan rekening beserta saldonya.

Catatan email bank dan widget bisa diatur di **Atur → iPhone & email bank**.

## Pengembangan lokal

```bash
cp .env.example .env.local   # isi DATABASE_URL ke Postgres lokal dan token lainnya
npm install
npm run db:init
npm run dev
npm test
```

Semua perhitungan tanggal memakai WIB (UTC+7) dan kalender libur Indonesia.

## Lisensi

[MIT](LICENSE). Bebas dipakai, diubah, dan di-fork, asalkan menyertakan file lisensi.
