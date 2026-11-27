import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BudgetInc",
    short_name: "BudgetInc",
    description: "Catatan keuangan pribadi dengan AI",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f4ef",
    theme_color: "#1f6b4a",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
