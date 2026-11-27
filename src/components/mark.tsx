export function Mark({ size }: { size: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        background: "#1f6b4a",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "#f5f4ef",
        fontSize: size * 0.46,
        fontWeight: 700,
        letterSpacing: -size * 0.02,
      }}
    >
      Rp
    </div>
  );
}
