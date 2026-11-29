import { ImageResponse } from "next/og";
import { SPLASH_SIZES } from "@/lib/splash";

// Launch screen: the app mark (payday bar with today marker) on the card green, with the name below.
// Built once per size at deploy time and served as a static PNG, so iOS gets it instantly.
export function generateStaticParams() {
  return SPLASH_SIZES.map((s) => ({ file: `${s.w}x${s.h}.png` }));
}

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const size = SPLASH_SIZES.find((s) => file === `${s.w}x${s.h}.png`);
  if (!size) return new Response("Not found", { status: 404 });

  const { w, h } = size;
  const bar = w * 0.42;
  const thick = bar * 0.2125;
  const pill = (width: number, height: number, color: string, extra: object = {}) => ({
    width,
    height,
    borderRadius: Math.min(width, height) / 2,
    background: color,
    ...extra,
  });

  return new ImageResponse(
    (
      <div
        style={{
          width: w,
          height: h,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundImage: "linear-gradient(160deg, #1D4332, #163527)",
        }}
      >
        <div style={{ display: "flex", position: "relative", width: bar, height: thick * 2.12, alignItems: "center" }}>
          <div style={pill(bar, thick, "rgba(245, 244, 239, 0.25)", { position: "absolute", left: 0 })} />
          <div style={pill(bar * 0.6, thick, "#F5F4EF", { position: "absolute", left: 0 })} />
          <div style={pill(thick * 0.41, thick * 2.12, "#9BE3BF", { position: "absolute", left: bar * 0.6 - thick * 0.2 })} />
        </div>
        <div style={{ marginTop: w * 0.09, fontSize: w * 0.075, fontWeight: 600, color: "#F5F4EF", letterSpacing: -w * 0.002 }}>BudgetInc</div>
        <div style={{ marginTop: w * 0.015, fontSize: w * 0.034, color: "rgba(245, 244, 239, 0.6)" }}>Dari gajian ke gajian</div>
      </div>
    ),
    { width: w, height: h },
  );
}
