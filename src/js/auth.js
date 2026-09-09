import { TOKEN_KEY, REFRESH_KEY, USER_KEY } from "./config.js";
import { api } from "./api.js";
import { pickUser } from "./utils.js";

export const auth = {
    user: null,
    token: null,

    isLoggedIn() {
        return Boolean(this.token && this.user);
    },

    saveSession(data) {
        const user = pickUser(data);
        const access = data.tokens?.access_token || data.access_token;
        const refresh = data.tokens?.refresh_token || data.refresh_token;
        if (access) {
            localStorage.setItem(TOKEN_KEY, access);
            this.token = access;
        }
        if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
        if (user && (user.id || user.email || user.display_name)) {
            this.user = user;
            localStorage.setItem(USER_KEY, JSON.stringify(user));
        }
        return this.user;
    },

    clear() {
        this.user = null;
        this.token = null;
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REFRESH_KEY);
        localStorage.removeItem(USER_KEY);
    },

    async restore() {
        this.token = localStorage.getItem(TOKEN_KEY);
        try {
            this.user = JSON.parse(localStorage.getItem(USER_KEY) || "null");
        } catch {
            this.user = null;
        }
        if (!this.token) {
            this.clear();
            return null;
        }
        try {
            const me = await api.me();
            this.user = pickUser(me);
            localStorage.setItem(USER_KEY, JSON.stringify(this.user));
            return this.user;
        } catch {
            this.clear();
            return null;
        }
    },

    async login(email, password) {
        const data = await api.login({ email, password });
        this.saveSession(data);
        if (!this.user) {
            const me = await api.me();
            this.saveSession({ ...data, user: pickUser(me) });
        }
        return this.user;
    },

    async register(payload) {
        const data = await api.register(payload);
        this.saveSession(data);
        if (!this.token) {
            return this.login(payload.email, payload.password);
        }
        if (!this.user) {
            try {
                const me = await api.me();
                this.saveSession({ ...data, user: pickUser(me) });
            } catch {
                /* register succeeded without profile payload */
            }
        }
        return this.user;
    },

    async logout() {
        try {
            await api.logout();
        } catch {
            /* API may still be incomplete */
        }
        this.clear();
    },
};
