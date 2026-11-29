// Source for the Scriptable home screen widget. The token is not embedded: the script asks for it
// once when run inside Scriptable and keeps it in the iOS Keychain.
export function widgetScript(origin: string) {
  return `// BudgetInc widget for Scriptable
const BASE = "${origin}";
const KEY = "budgetinc_token";

const GREEN = new Color("#1d4332");
const DEEP = new Color("#163527");
const WHITE = Color.white();
const SOFT = new Color("#ffffff", 0.65);
const MINT = new Color("#9be3bf");
const RED = new Color("#ffb4a2");

const rp = (n) => (n < 0 ? "−" : "") + "Rp " + Math.abs(Math.round(n)).toLocaleString("id-ID");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const day = (iso) => {
  const d = new Date(new Date(iso).getTime() + 7 * 3600e3);
  return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()];
};

async function token() {
  if (Keychain.contains(KEY)) return Keychain.get(KEY);
  if (config.runsInWidget) return null;
  const a = new Alert();
  a.title = "Token widget BudgetInc";
  a.message = "Salin dari BudgetInc: Atur, iPhone, Token widget";
  a.addTextField("Bearer ...");
  a.addAction("Simpan");
  await a.present();
  const value = a.textFieldValue(0).trim().replace(/^Bearer\\s+/i, "");
  if (value) Keychain.set(KEY, value);
  return value || null;
}

async function load() {
  const t = await token();
  if (!t) return { error: "Buka Scriptable sekali untuk isi token" };
  try {
    const req = new Request(BASE + "/api/summary");
    req.headers = { Authorization: "Bearer " + t };
    req.timeoutInterval = 15;
    const data = await req.loadJSON();
    if (req.response.statusCode === 401) {
      Keychain.remove(KEY);
      return { error: "Token salah, buka Scriptable lagi" };
    }
    return data;
  } catch (e) {
    return { error: "Tidak bisa terhubung" };
  }
}

function bar(progress, width) {
  const h = 6;
  const ctx = new DrawContext();
  ctx.size = new Size(width, h + 6);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const track = new Path();
  track.addRoundedRect(new Rect(0, 3, width, h), 3, 3);
  ctx.addPath(track);
  ctx.setFillColor(new Color("#ffffff", 0.18));
  ctx.fillPath();
  const x = Math.max(2, Math.min(width - 2, width * progress));
  const marker = new Path();
  marker.addRoundedRect(new Rect(x - 1, 0, 2, h + 6), 1, 1);
  ctx.addPath(marker);
  ctx.setFillColor(MINT);
  ctx.fillPath();
  return ctx.getImage();
}

function text(stack, value, size, color, weight) {
  const t = stack.addText(value);
  t.font = weight === "bold" ? Font.semiboldSystemFont(size) : Font.systemFont(size);
  t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return t;
}

async function build() {
  const data = await load();
  const family = config.widgetFamily || "medium";
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [GREEN, DEEP];
  g.locations = [0, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  w.backgroundGradient = g;
  w.setPadding(14, 16, 14, 16);
  w.url = BASE;
  w.refreshAfterDate = new Date(Date.now() + 15 * 60e3);

  if (data.error) {
    text(w, "BudgetInc", 12, SOFT);
    w.addSpacer(6);
    text(w, data.error, 13, WHITE);
    return w;
  }

  const row = w.addStack();
  row.layoutHorizontally();
  const left = row.addStack();
  left.layoutVertically();

  text(left, "Saldo", 12, SOFT);
  text(left, rp(data.balance), family === "small" ? 22 : 26, WHITE, "bold");
  left.addSpacer(2);
  text(left, "Aman " + rp(data.spendable), 12, data.spendable < 0 ? RED : MINT);

  if (family !== "small") {
    row.addSpacer();
    const right = row.addStack();
    right.layoutVertically();
    const items = data.accounts.slice(0, 3);
    for (const a of items) {
      const line = right.addStack();
      line.layoutHorizontally();
      text(line, a.name, 11, SOFT);
      line.addSpacer(6);
      text(line, rp(a.balance), 11, WHITE);
      right.addSpacer(2);
    }
    for (const b of data.bills.slice(0, 1)) {
      const line = right.addStack();
      text(line, b.account.replace(/\\s*paylater/i, " PL") + " " + rp(b.amount), 11, RED);
    }
  }

  w.addSpacer();
  const width = family === "small" ? 120 : 290;
  w.addImage(bar(data.progress, width)).imageSize = new Size(width, 12);
  w.addSpacer(4);
  const foot = w.addStack();
  foot.layoutHorizontally();
  text(foot, "gajian " + day(data.nextPayday), 11, SOFT);
  if (data.review > 0) {
    foot.addSpacer();
    text(foot, data.review + " perlu dilengkapi", 11, MINT);
  }
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
`;
}
