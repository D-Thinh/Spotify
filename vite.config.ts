import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ command }) => ({
    plugins: [tailwindcss()],
    // Relative base so CSS/JS work under https://<user>.github.io/Spotify/
    base: command === "build" ? "./" : "/",
    server: {
        port: 5173,
        open: true,
    },
}));
