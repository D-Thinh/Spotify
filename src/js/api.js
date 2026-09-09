import { API_BASE_URL, TOKEN_KEY, REFRESH_KEY } from "./config.js";
import { extractError } from "./utils.js";

export class ApiError extends Error {
    constructor(message, status, data) {
        super(message);
        this.status = status;
        this.data = data;
    }
}

function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

async function parseBody(res) {
    const text = await res.text();
    if (!text) return {};
    try {
        return JSON.parse(text);
    } catch {
        return { message: text };
    }
}

export async function request(path, options = {}, retry = true) {
    const headers = { ...(options.headers || {}) };
    const isForm = options.body instanceof FormData;
    if (!isForm && options.body && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
    }

    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
    const data = await parseBody(res);

    if (res.status === 401 && retry && localStorage.getItem(REFRESH_KEY)) {
        const refreshed = await refreshToken();
        if (refreshed) return request(path, options, false);
    }

    if (!res.ok) {
        throw new ApiError(extractError(data, `Request failed (${res.status})`), res.status, data);
    }
    return data;
}

async function refreshToken() {
    const token = getToken();
    if (!token) return false;
    try {
        const res = await fetch(`${API_BASE_URL}/api/auth/refresh-token`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
        });
        const data = await parseBody(res);
        const access = data.tokens?.access_token || data.access_token;
        if (res.ok && access) {
            localStorage.setItem(TOKEN_KEY, access);
            if (data.tokens?.refresh_token) {
                localStorage.setItem(REFRESH_KEY, data.tokens.refresh_token);
            }
            return true;
        }
    } catch {
        /* ignore */
    }
    return false;
}

const jsonBody = (payload) => JSON.stringify(payload);

export const api = {
    register: (payload) => request("/api/auth/register", { method: "POST", body: jsonBody(payload) }),
    login: (payload) => request("/api/auth/login", { method: "POST", body: jsonBody(payload) }),
    logout: () => request("/api/auth/logout", { method: "POST" }),
    me: () => request("/api/users/me"),
    updateProfile: (payload) => request("/api/users/me", { method: "PUT", body: jsonBody(payload) }),
    uploadAvatar: async (file) => {
        const form = new FormData();
        form.append("avatar", file);
        return request("/api/upload/avatar", { method: "POST", body: form });
    },

    trendingTracks: (limit = 20) => request(`/api/tracks/trending?limit=${limit}`),
    trendingArtists: (limit = 20) => request(`/api/artists/trending?limit=${limit}`),
    allArtists: (limit = 20) => request(`/api/artists?limit=${limit}&offset=0`),
    popularAlbums: (limit = 20) => request(`/api/albums/popular?limit=${limit}`),
    allPlaylists: (limit = 20) => request(`/api/playlists?limit=${limit}&offset=0`),

    trendingSearches: (limit = 10) => request(`/api/search/trending?limit=${limit}`),
    search: (q, limit = 12) =>
        request(`/api/search?q=${encodeURIComponent(q)}&type=all&limit=${limit}&offset=0`),
    searchTracks: (q, limit = 10) =>
        request(`/api/search/tracks?q=${encodeURIComponent(q)}&limit=${limit}`),

    playlist: (id) => request(`/api/playlists/${id}`),
    playlistTracks: (id) => request(`/api/playlists/${id}/tracks`),
    createPlaylist: (payload) => request("/api/playlists", { method: "POST", body: jsonBody(payload) }),
    updatePlaylist: (id, payload) =>
        request(`/api/playlists/${id}`, { method: "PUT", body: jsonBody(payload) }),
    deletePlaylist: (id) => request(`/api/playlists/${id}`, { method: "DELETE" }),
    followPlaylist: (id) => request(`/api/playlists/${id}/follow`, { method: "POST" }),
    unfollowPlaylist: (id) => request(`/api/playlists/${id}/follow`, { method: "DELETE" }),
    addTrackToPlaylist: (playlistId, trackId) =>
        request(`/api/playlists/${playlistId}/tracks`, {
            method: "POST",
            body: jsonBody({ track_id: trackId, position: 0 }),
        }),
    myPlaylists: () => request("/api/me/playlists"),
    followedPlaylists: () => request("/api/me/playlists/followed?limit=50&offset=0"),

    artist: (id) => request(`/api/artists/${id}`),
    artistAlbums: (id) => request(`/api/artists/${id}/albums`),
    artistTracks: (id) => request(`/api/artists/${id}/tracks/popular`),
    followArtist: (id) => request(`/api/artists/${id}/follow`, { method: "POST" }),
    unfollowArtist: (id) => request(`/api/artists/${id}/follow`, { method: "DELETE" }),
    followedArtists: () => request("/api/me/following?limit=50&offset=0"),

    album: (id) => request(`/api/albums/${id}`),
    albumTracks: (id) => request(`/api/albums/${id}/tracks`),
    likeAlbum: (id) => request(`/api/albums/${id}/like`, { method: "POST" }),
    unlikeAlbum: (id) => request(`/api/albums/${id}/like`, { method: "DELETE" }),
    likedAlbums: () => request("/api/me/albums/liked?limit=50&offset=0"),

    track: (id) => request(`/api/tracks/${id}`),
    likeTrack: (id) => request(`/api/tracks/${id}/like`, { method: "POST" }),
    unlikeTrack: (id) => request(`/api/tracks/${id}/like`, { method: "DELETE" }),

    uploadPlaylistCover: async (id, file) => {
        const form = new FormData();
        form.append("cover", file);
        return request(`/api/upload/playlist/${id}/cover`, { method: "POST", body: form });
    },
};

export function uploadPath(data) {
    return (
        data?.url ||
        data?.path ||
        data?.file_url ||
        data?.image_url ||
        data?.cover_url ||
        data?.data?.url ||
        data?.data?.path ||
        ""
    );
}
