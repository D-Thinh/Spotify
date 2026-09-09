export function $(selector, root = document) {
    return root.querySelector(selector);
}

export function $$(selector, root = document) {
    return [...root.querySelectorAll(selector)];
}

export function debounce(fn, wait = 350) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), wait);
    };
}

export function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

export function mediaUrl(url) {
    if (!url) return "";
    let next = String(url);
    if (next.startsWith("http://")) next = `https://${next.slice(7)}`;
    if (next.startsWith("/")) return `https://spotify.f8team.dev${next}`;
    return next;
}

export function pickList(data, keys = []) {
    if (Array.isArray(data)) return data;
    for (const key of keys) {
        if (Array.isArray(data?.[key])) return data[key];
    }
    if (Array.isArray(data?.items)) return data.items;
    if (Array.isArray(data?.data)) return data.data;
    return [];
}

export function pickUser(data) {
    return data?.user || data?.data?.user || data?.data || data;
}

export function extractError(data, fallback = "Something went wrong") {
    if (!data) return fallback;
    if (typeof data === "string") return data;
    return (
        data.error?.message ||
        data.message ||
        data.error ||
        data.errors?.[0]?.message ||
        fallback
    );
}

export function formatDuration(seconds = 0) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const hours = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    if (hours > 0) {
        return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function formatTotalDuration(seconds = 0) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const hours = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    if (hours > 0) return `${hours} hr ${mins} min`;
    return `${mins} min`;
}

export function formatNumber(value = 0) {
    const n = Number(value) || 0;
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
    return n.toLocaleString("en-US");
}

export function initials(name = "") {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "U";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

export function slugify(value) {
    return String(value || "user")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "")
        .slice(0, 16) || "user";
}

export function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
}

export function passwordErrors(password) {
    const errors = [];
    if (password.length < 6) errors.push("Password must be at least 6 characters.");
    if (!/[A-Z]/.test(password)) errors.push("Password must include an uppercase letter.");
    if (!/[a-z]/.test(password)) errors.push("Password must include a lowercase letter.");
    if (!/[0-9]/.test(password)) errors.push("Password must include a number.");
    return errors;
}

export function placeholderCover(type = "playlist") {
    const rounded = type === "artist" ? "50%" : "4px";
    const icon =
        type === "artist"
            ? `<path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm0 2c-4 0-8 2-8 5v1h16v-1c0-3-4-5-8-5z"/>`
            : `<path d="M9 18V6.3l10-1.8v11.7a3.2 3.2 0 1 1-2-3V8.2L11 9.7V18a3.2 3.2 0 1 1-2-3z"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#b3b3b3"><rect width="24" height="24" rx="${type === "artist" ? 12 : 2}" fill="#282828"/>${icon}</svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function coverOf(item, type) {
    const url =
        item?.image_url ||
        item?.cover_image_url ||
        item?.album_cover_image_url ||
        item?.album_cover ||
        item?.artist_image_url ||
        item?.avatar_url;
    return mediaUrl(url) || placeholderCover(type);
}

export function normalizeTrack(track = {}) {
    return {
        id: track.track_id || track.id,
        title: track.track_title || track.title || "Unknown track",
        duration: track.track_duration || track.duration || 0,
        audio_url: track.track_audio_url || track.audio_url || "",
        image_url:
            track.track_image_url ||
            track.image_url ||
            track.album_cover_image_url ||
            track.album_cover ||
            "",
        artist_name: track.artist_name || track.subtitle || "Unknown artist",
        artist_id: track.artist_id,
        album_title: track.album_title || "",
        album_id: track.album_id,
        play_count: track.track_play_count ?? track.play_count ?? 0,
        is_liked: Boolean(track.is_liked),
    };
}

export function typeLabel(type) {
    if (type === "artist") return "Artist";
    if (type === "album") return "Album";
    if (type === "track") return "Song";
    return "Playlist";
}
