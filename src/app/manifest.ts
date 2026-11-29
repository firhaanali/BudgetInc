import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BudgetInc",
    short_name: "BudgetInc",
    description: "Catatan uang dari gajian ke gajian",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f4ef",
    theme_color: "#1d4332",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
