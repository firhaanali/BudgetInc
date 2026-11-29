// App icon: the payday progress bar with a "today" marker, drawn on a 1024 grid and scaled.
export function Mark({ size }: { size: number }) {
  const u = size / 1024;
  const box = (x: number, y: number, w: number, h: number, color: string) => ({
    position: "absolute" as const,
    left: x * u,
    top: y * u,
    width: w * u,
    height: h * u,
    borderRadius: (Math.min(w, h) / 2) * u,
    background: color,
  });
  return (
    <div style={{ width: size, height: size, background: "#1D4332", display: "flex", position: "relative" }}>
      <div style={box(192, 472, 640, 136, "rgba(245, 244, 239, 0.25)")} />
      <div style={box(192, 472, 384, 136, "#F5F4EF")} />
      <div style={box(548, 396, 56, 288, "#9BE3BF")} />
    </div>
  );
}
