import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BudgetInc",
    short_name: "BudgetInc",
    description: "Catatan uang dari gajian ke gajian",
    start_url: "/",
    display: "standalone",
    background_color: "#1d4332",
    theme_color: "#1d4332",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
