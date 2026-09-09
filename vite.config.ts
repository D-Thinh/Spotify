import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

const repoBase = "/Spotify/";

export default defineConfig({
    plugins: [tailwindcss()],
    base: process.env.GITHUB_PAGES === "true" ? repoBase : "/",
    server: {
        port: 5173,
        open: true,
    },
});
