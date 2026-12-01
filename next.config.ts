import type { NextConfig } from "next";

// App interna 100 % dinámica (todas las páginas leen la sesión), así que
// no usamos Cache Components: cada request se renderiza en el servidor.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
