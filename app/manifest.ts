import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Clean Campus — Campus Cleanliness & Dispatch",
    short_name: "Clean Campus",
    description:
      "Campus waste reporting, cleaning staff dispatch, and cleanliness tracking platform.",
    start_url: "/",
    display: "standalone",
    background_color: "#F6F4EE",
    theme_color: "#14532D",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
