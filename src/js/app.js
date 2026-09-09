import { VIEW_KEY, USER_KEY } from "./config.js";
import { api, ApiError, uploadPath } from "./api.js";
import { auth } from "./auth.js";
import { toast } from "./toast.js";
import { player } from "./player.js";
import {
    $,
    $$,
    coverOf,
    debounce,
    escapeHtml,
    formatDuration,
    formatNumber,
    formatTotalDuration,
    initials,
    isValidEmail,
    mediaUrl,
    normalizeTrack,
    passwordErrors,
    pickList,
    pickUser,
    slugify,
    typeLabel,
} from "./utils.js";

const state = {
    library: [],
    filter: "all",
    sort: "recent",
    view: localStorage.getItem(VIEW_KEY) || "list",
    sidebarQuery: "",
    route: { view: "home" },
    detail: null,
    myPlaylists: [],
    pendingTrackId: null,
    pendingCoverFile: null,
    pendingAvatarFile: null,
    pendingAvatarOnly: false,
    editingPlaylist: null,
};

function requireAuth() {
    if (auth.isLoggedIn()) return true;
    openAuth("login");
    toast("Please log in to continue", "error");
    return false;
}

function closeMenus() {
    $("#search-dropdown").classList.remove("is-open");
    $("#sort-menu").classList.remove("is-open");
    $("#view-menu").classList.remove("is-open");
    $("#user-menu").classList.remove("is-open");
    $("#ctx-menu").classList.remove("is-open");
    $("#avatar-btn")?.classList.remove("is-open");
    $(".btn-premium")?.classList.remove("is-outline");
    document.getElementById("tooltip")?.classList.remove("is-visible");
}

function avatarColor(seed = "user") {
    const colors = ["#e13300", "#af2896", "#509bf5", "#1db954", "#ff6437", "#b49bc8", "#777777", "#c27a56"];
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) hash = seed.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
}

function setAvatarMenuOpen(open) {
    const menu = $("#user-menu");
    const chip = $("#avatar-btn");
    const premium = $(".btn-premium");
    menu.classList.toggle("is-open", open);
    chip?.classList.toggle("is-open", open);
    premium?.classList.toggle("is-outline", open);
    if (open) document.getElementById("tooltip")?.classList.remove("is-visible");
}

function setRouteFromHash() {
    const hash = location.hash.replace(/^#/, "") || "/";
    const parts = hash.split("/").filter(Boolean);
    if (parts[0] === "profile") {
        state.route = { view: "profile" };
    } else if (parts.length >= 2 && ["playlist", "artist", "album", "track"].includes(parts[0])) {
        state.route = { view: parts[0], id: parts[1] };
    } else {
        state.route = { view: "home" };
    }
}

export function go(path) {
    if (location.hash === `#${path}`) renderRoute();
    else location.hash = path;
}

function spotifyLogo(size = 40, fill = "#fff") {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path fill="${fill}" d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>`;
}

function installIcon() {
    return `<svg viewBox="0 0 16 16" fill="currentColor" width="16" height="16"><path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8z"/><path d="M8.75 4.5a.75.75 0 0 0-1.5 0v4.19L5.53 6.97a.75.75 0 0 0-1.06 1.06l2.997 3a.75.75 0 0 0 1.06 0l3-3a.75.75 0 1 0-1.06-1.06L8.75 8.69V4.5z"/></svg>`;
}

function headerGuestLinks() {
    return `
        <nav class="header-nav">
            <a class="header-link" href="https://www.spotify.com/premium/" target="_blank" rel="noreferrer">Premium</a>
            <a class="header-link" href="https://support.spotify.com/" target="_blank" rel="noreferrer">Support</a>
            <a class="header-link" href="https://www.spotify.com/download/" target="_blank" rel="noreferrer">Download</a>
            <span class="header-divider" aria-hidden="true"></span>
            <a class="install-app" href="https://www.spotify.com/download/" target="_blank" rel="noreferrer">
                ${installIcon()}
                Install App
            </a>
        </nav>
    `;
}

function externalIcon() {
    return `<svg class="ext" viewBox="0 0 16 16" fill="currentColor"><path d="M1 2.75A.75.75 0 0 1 1.75 2H7v1.5H2.5v10h10V9H14v4.25a.75.75 0 0 1-.75.75H1.75a.75.75 0 0 1-.75-.75V2.75z"/><path d="M14.25 1H9.5v1.5h2.69L6.22 8.47l1.06 1.06L13.25 3.56V6.25H14.75V1.75A.75.75 0 0 0 14.25 1z"/></svg>`;
}

function renderUserMenu() {
    $("#user-menu").innerHTML = `
        <a class="menu-item" href="https://www.spotify.com/account/" target="_blank" rel="noreferrer">
            <span>Account</span>${externalIcon()}
        </a>
        <button class="menu-item" id="profile-btn" type="button"><span>Profile</span></button>
        <button class="menu-item" id="recents-btn" type="button"><span>Recents</span></button>
        <a class="menu-item" href="https://www.spotify.com/premium/" target="_blank" rel="noreferrer">
            <span>Upgrade to Premium</span>${externalIcon()}
        </a>
        <a class="menu-item" href="https://support.spotify.com/" target="_blank" rel="noreferrer">
            <span>Support</span>${externalIcon()}
        </a>
        <a class="menu-item" href="https://www.spotify.com/download/" target="_blank" rel="noreferrer">
            <span>Download</span>${externalIcon()}
        </a>
        <button class="menu-item" id="settings-btn" type="button"><span>Settings</span></button>
        <button class="menu-item" id="logout-btn" type="button"><span>Log out</span></button>
        <div class="menu-divider"></div>
        <div class="user-updates">
            <h4>Your Updates</h4>
            <div class="user-update-card">
                <div class="user-update-icon">
                    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 10v4h2.5l4.5 3.5V6.5L6.5 10H4zm13.5 2c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>
                </div>
                <p>Say hello to Your Updates. Check here for news on your followers, playlists, events and more <span class="muted-time">• just now</span></p>
                <div class="user-update-nav" aria-hidden="true">
                    <svg viewBox="0 0 16 16" fill="currentColor"><path d="M14 10 8 4l-6 6h12z"/></svg>
                    <svg viewBox="0 0 16 16" fill="currentColor"><path d="M14 6l-6 6-6-6h12z"/></svg>
                </div>
            </div>
        </div>
    `;
    $("#profile-btn").addEventListener("click", () => {
        closeMenus();
        go("/profile");
    });
    $("#recents-btn").addEventListener("click", () => {
        closeMenus();
        toast("No recent activity yet.");
    });
    $("#settings-btn").addEventListener("click", () => {
        closeMenus();
        go("/profile");
    });
    $("#logout-btn").addEventListener("click", onLogout);
}

function renderHeader() {
    const box = $("#header-auth");
    if (auth.isLoggedIn()) {
        const user = auth.user;
        const name = user.display_name || user.username || "User";
        const avatar = mediaUrl(user.avatar_url || user.avatar || user.image_url);
        const letter = (name.trim()[0] || "U").toUpperCase();
        const color = avatarColor(user.id || name);
        box.classList.add("header-auth-logged");
        box.innerHTML = `
            <button class="btn-premium" type="button">Explore Premium</button>
            <a class="install-app" href="https://www.spotify.com/download/" target="_blank" rel="noreferrer">
                ${installIcon()}
                Install App
            </a>
            <button class="header-icon-btn" type="button" data-tooltip="What's New" aria-label="What's New">
                <svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 1.5a4 4 0 0 0-4 4v2.3c0 .4-.1.8-.4 1.1L2.4 10.5A1 1 0 0 0 3.2 12h9.6a1 1 0 0 0 .8-1.5L12.4 8.9c-.3-.3-.4-.7-.4-1.1V5.5a4 4 0 0 0-4-4zm1.5 12a1.5 1.5 0 1 1-3 0h3z"/></svg>
            </button>
            <button class="header-icon-btn" type="button" data-tooltip="Friend Activity" aria-label="Friend Activity">
                <svg viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 3.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 1a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM1 12.5C1 10.57 3.13 9 5.5 9s4.5 1.57 4.5 3.5V14H1v-1.5zm9.5.5V14H15v-.75C15 11.91 13.7 11 12 11c-.64 0-1.23.14-1.75.38.7.66 1.25 1.52 1.25 2.62z"/></svg>
            </button>
            <button class="avatar-chip" id="avatar-btn" data-tooltip="${escapeHtml(name)}" data-tooltip-side="below" aria-label="${escapeHtml(name)}" aria-haspopup="menu">
                <span class="avatar-level">0/5</span>
                <span class="avatar-face" style="background:${avatar ? "#333" : color}">
                    ${avatar ? `<img src="${avatar}" alt="">` : escapeHtml(letter)}
                </span>
            </button>
        `;
        renderUserMenu();
        $("#avatar-btn").addEventListener("click", (e) => {
            e.stopPropagation();
            const willOpen = !$("#user-menu").classList.contains("is-open");
            if (!willOpen) closeMenus();
            else {
                $("#sort-menu").classList.remove("is-open");
                $("#view-menu").classList.remove("is-open");
                $("#search-dropdown").classList.remove("is-open");
                setAvatarMenuOpen(true);
            }
        });
    } else {
        box.classList.remove("header-auth-logged");
        box.innerHTML = `
            ${headerGuestLinks()}
            <button class="link-signup" id="open-signup">Sign up</button>
            <button class="btn-login" id="open-login">Log in</button>
        `;
        $("#open-signup").addEventListener("click", () => openAuth("register"));
        $("#open-login").addEventListener("click", () => openAuth("login"));
        $("#user-menu").innerHTML = "";
    }
}

const signupDraft = {
    email: "",
    password: "",
    display_name: "",
    day: "",
    month: "",
    year: "",
    gender: "man",
};

function openAuth(mode) {
    $("#auth-overlay").classList.add("is-open");
    document.body.style.overflow = "hidden";
    if (mode === "login") renderLoginStep("email");
    else renderSignupStep(0);
}

function closeAuth() {
    $("#auth-overlay").classList.remove("is-open");
    document.body.style.overflow = "";
}

function socialButtons(kind = "login") {
    const phone = kind === "login" ? "Continue with phone number" : "Sign up with phone number";
    const google = kind === "login" ? "Continue with Google" : "Sign up with Google";
    const apple = kind === "login" ? "Continue with Apple" : "Sign up with Apple";
    return `
        <button type="button" class="social-btn" disabled>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M17 1.01 7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z"/></svg>
            ${phone}
        </button>
        <button type="button" class="social-btn" disabled>
            <svg viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            ${google}
        </button>
        ${
            kind === "login"
                ? `<button type="button" class="social-btn" disabled>
            <svg viewBox="0 0 24 24" fill="#1877F2"><path d="M22 12.07C22 6.48 17.52 2 11.93 2S2 6.48 2 12.07c0 5.02 3.66 9.18 8.44 9.93v-7.03H7.9v-2.9h2.54V9.85c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.44 2.9h-2.34V22c4.78-.75 8.44-4.91 8.44-9.93z"/></svg>
            Continue with Facebook
        </button>`
                : ""
        }
        <button type="button" class="social-btn" disabled>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.365 1.43c0 1.14-.46 2.23-1.2 3.03-.78.85-2.07 1.5-3.17 1.41-.14-1.1.4-2.25 1.14-3.07.79-.88 2.15-1.52 3.23-1.37zM20.5 17.2c-.55 1.27-.82 1.84-1.53 2.96-1 1.57-2.4 3.52-4.15 3.54-1.56.02-1.96-1.02-4.08-1-2.12.01-2.56 1.03-4.12 1.01-1.74-.02-3.07-1.78-4.07-3.35C.87 17.4-.5 12.7 1.4 9.42c1.2-2.08 3.1-3.3 4.88-3.3 1.82 0 2.96 1.05 4.46 1.05 1.45 0 2.33-1.06 4.42-1.06 1.58 0 3.25.86 4.44 2.35-3.9 2.14-3.27 7.72.9 8.74z"/></svg>
            ${apple}
        </button>
    `;
}

function renderLoginStep(step = "email") {
    if (step === "email") {
        $("#auth-modal").innerHTML = `
            <div class="auth-page">
                <div class="auth-logo">${spotifyLogo(40)}</div>
                <h1 class="auth-title">Welcome back</h1>
                <form id="login-email-form">
                    <div class="field">
                        <label>Email</label>
                        <input name="email" type="email" placeholder="Email or username" value="${escapeHtml(signupDraft.email)}" required />
                    </div>
                    <div class="form-error" id="auth-error"></div>
                    <button class="btn-green" type="submit">Continue</button>
                </form>
                <div class="auth-or">or</div>
                ${socialButtons("login")}
                <div class="modal-switch">Don't have an account?<br><button type="button" id="switch-auth">Sign up</button></div>
                <div class="auth-footer">This site is protected by reCAPTCHA and the Google<br>
                    <a href="#">Privacy Policy</a> and <a href="#">Terms of Service</a> apply.</div>
            </div>
        `;
        $("#switch-auth").addEventListener("click", () => renderSignupStep(0));
        $("#login-email-form").addEventListener("submit", (e) => {
            e.preventDefault();
            const email = e.target.email.value.trim();
            if (!isValidEmail(email)) {
                $("#auth-error").textContent = "Please enter a valid email.";
                return;
            }
            signupDraft.email = email;
            renderLoginStep("password");
        });
        return;
    }

    $("#auth-modal").innerHTML = `
        <div class="auth-page">
            <div class="auth-logo">${spotifyLogo(40)}</div>
            <div class="auth-step-head">
                <button type="button" class="auth-back" id="auth-back" aria-label="Back">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>
                </button>
                <div>
                    <div class="auth-step-label">Login</div>
                    <h1 class="auth-title sm">Enter your password</h1>
                </div>
            </div>
            <form id="auth-form">
                <div class="field">
                    <label>Email</label>
                    <input name="email" type="email" value="${escapeHtml(signupDraft.email)}" readonly />
                </div>
                <div class="field">
                    <label>Password</label>
                    <input name="password" type="password" required autofocus />
                </div>
                <div class="form-error" id="auth-error"></div>
                <button class="btn-green" type="submit">Log in</button>
            </form>
            <div class="modal-switch">Don't have an account?<br><button type="button" id="switch-auth">Sign up</button></div>
        </div>
    `;
    $("#auth-back").addEventListener("click", () => renderLoginStep("email"));
    $("#switch-auth").addEventListener("click", () => renderSignupStep(0));
    $("#auth-form").addEventListener("submit", (e) => onAuthSubmit(e, "login"));
}

function renderSignupStep(step = 0) {
    if (step === 0) {
        $("#auth-modal").innerHTML = `
            <div class="auth-page">
                <div class="auth-logo">${spotifyLogo(40)}</div>
                <h1 class="auth-title">Sign up to start listening</h1>
                <form id="signup-email-form">
                    <div class="field">
                        <label>Email address</label>
                        <input name="email" type="email" placeholder="name@domain.com" value="${escapeHtml(signupDraft.email)}" required />
                    </div>
                    <div class="form-error" id="auth-error"></div>
                    <button class="btn-green" type="submit">Next</button>
                </form>
                <div class="auth-or">or</div>
                ${socialButtons("register")}
                <div class="modal-switch">Already have an account?<br><button type="button" id="switch-auth">Log in</button></div>
            </div>
        `;
        $("#switch-auth").addEventListener("click", () => renderLoginStep("email"));
        $("#signup-email-form").addEventListener("submit", (e) => {
            e.preventDefault();
            const email = e.target.email.value.trim();
            if (!isValidEmail(email)) {
                $("#auth-error").textContent = "Please enter a valid email address.";
                return;
            }
            signupDraft.email = email;
            renderSignupStep(1);
        });
        return;
    }

    if (step === 1) {
        $("#auth-modal").innerHTML = `
            <div class="auth-page">
                <div class="auth-logo">${spotifyLogo(32)}</div>
                <div class="auth-progress"><span style="width:50%"></span></div>
                <div class="auth-step-head">
                    <button type="button" class="auth-back" id="auth-back" aria-label="Back">
                        <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>
                    </button>
                    <div>
                        <div class="auth-step-label">Step 1 of 2</div>
                        <h1 class="auth-title sm">Finish creating your account</h1>
                    </div>
                </div>
                <form id="signup-profile-form">
                    <div class="field">
                        <label>Email address</label>
                        <input name="email" type="email" value="${escapeHtml(signupDraft.email)}" readonly />
                    </div>
                    <div class="field">
                        <label>Name</label>
                        <div class="hint">This name will appear on your profile</div>
                        <input name="display_name" required value="${escapeHtml(signupDraft.display_name)}" />
                    </div>
                    <div class="field">
                        <label>Password</label>
                        <div class="hint">Min. 6 characters, include upper, lower and a number</div>
                        <input name="password" type="password" required value="${escapeHtml(signupDraft.password)}" />
                    </div>
                    <div class="field">
                        <label>Date of birth</label>
                        <div class="hint">Why do we need your date of birth? <a href="#">Learn more.</a></div>
                        <div class="dob-row">
                            <input name="day" placeholder="DD" maxlength="2" value="${escapeHtml(signupDraft.day)}" />
                            <select name="month">
                                ${["January","February","March","April","May","June","July","August","September","October","November","December"]
                                    .map(
                                        (m, i) =>
                                            `<option value="${i + 1}" ${String(signupDraft.month) === String(i + 1) ? "selected" : ""}>${m}</option>`,
                                    )
                                    .join("")}
                            </select>
                            <input name="year" placeholder="YYYY" maxlength="4" value="${escapeHtml(signupDraft.year)}" />
                        </div>
                    </div>
                    <div class="field">
                        <label>Gender</label>
                        <div class="hint">We use your gender to help personalize our content recommendations and ads for you.</div>
                        <div class="gender-grid">
                            ${["man", "woman", "non-binary", "something else", "prefer not to say"]
                                .map(
                                    (g) => `
                                <label class="gender-option">
                                    <input type="radio" name="gender" value="${g}" ${signupDraft.gender === g ? "checked" : ""} />
                                    ${g[0].toUpperCase() + g.slice(1)}
                                </label>`,
                                )
                                .join("")}
                        </div>
                    </div>
                    <div class="form-error" id="auth-error"></div>
                    <button class="btn-green" type="submit">Next</button>
                </form>
            </div>
        `;
        $("#auth-back").addEventListener("click", () => renderSignupStep(0));
        $("#signup-profile-form").addEventListener("submit", (e) => {
            e.preventDefault();
            const form = e.target;
            const issues = passwordErrors(form.password.value);
            if (issues.length) {
                $("#auth-error").textContent = issues[0];
                return;
            }
            if (!form.display_name.value.trim()) {
                $("#auth-error").textContent = "Please enter your name.";
                return;
            }
            signupDraft.display_name = form.display_name.value.trim();
            signupDraft.password = form.password.value;
            signupDraft.day = form.day.value.trim();
            signupDraft.month = form.month.value;
            signupDraft.year = form.year.value.trim();
            signupDraft.gender = form.gender.value;
            renderSignupStep(2);
        });
        return;
    }

    $("#auth-modal").innerHTML = `
        <div class="auth-page">
            <div class="auth-logo">${spotifyLogo(32)}</div>
            <div class="auth-progress"><span style="width:100%"></span></div>
            <div class="auth-step-head">
                <button type="button" class="auth-back" id="auth-back" aria-label="Back">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>
                </button>
                <div>
                    <div class="auth-step-label">Step 2 of 2</div>
                    <h1 class="auth-title sm">Terms & Conditions</h1>
                </div>
            </div>
            <form id="auth-form">
                <label class="terms-box">
                    <input type="checkbox" name="marketing" />
                    <span>I would prefer not to receive marketing emails from Spotify.</span>
                </label>
                <label class="terms-box">
                    <input type="checkbox" name="share" />
                    <span>Share my registration data with Spotify's content providers for marketing purposes.</span>
                </label>
                <p class="terms-legal">
                    By clicking on sign-up, you agree to Spotify's
                    <a href="#">Terms and Conditions of Use</a>.
                    <br><br>
                    To learn more about how Spotify collects, uses, shares and protects your personal data, please see Spotify's
                    <a href="#">Privacy Policy</a>.
                </p>
                <div class="form-error" id="auth-error"></div>
                <button class="btn-green" type="submit">Sign up</button>
            </form>
        </div>
    `;
    $("#auth-back").addEventListener("click", () => renderSignupStep(1));
    $("#auth-form").addEventListener("submit", (e) => onAuthSubmit(e, "register"));
}

async function onAuthSubmit(event, mode) {
    event.preventDefault();
    const form = event.target;
    const errorBox = $("#auth-error");
    errorBox.textContent = "";

    if (mode === "register") {
        try {
            await auth.register({
                username: `${slugify(signupDraft.display_name)}${Date.now().toString().slice(-4)}`,
                email: signupDraft.email,
                password: signupDraft.password,
                display_name: signupDraft.display_name,
            });
            closeAuth();
            toast("Account created. You are now logged in.");
            await afterAuthChange();
        } catch (err) {
            errorBox.textContent = err.message || "Could not register with this email.";
        }
        return;
    }

    const email = (form.email?.value || signupDraft.email).trim();
    const password = form.password.value;
    try {
        await auth.login(email, password);
        closeAuth();
        toast("Logged in successfully.");
        await afterAuthChange();
    } catch (err) {
        errorBox.textContent = err.message || "Incorrect email or password.";
    }
}

async function onLogout() {
    await auth.logout();
    closeMenus();
    toast("Logged out.");
    go("/");
    await afterAuthChange();
}

async function afterAuthChange() {
    renderHeader();
    await loadLibrary();
    await renderRoute();
}

async function loadLibrary() {
    state.library = [];
    state.myPlaylists = [];
    if (!auth.isLoggedIn()) {
        renderLibrary();
        return;
    }

    const [mine, followed, artists, albums] = await Promise.allSettled([
        api.myPlaylists(),
        api.followedPlaylists(),
        api.followedArtists(),
        api.likedAlbums(),
    ]);

    const items = [];
    const seen = new Set();

    const pushItems = (result, type, mapFn) => {
        if (result.status !== "fulfilled") return;
        const list = pickList(result.value, [
            "playlists",
            "artists",
            "albums",
            "following",
            "items",
        ]);
        list.forEach((raw) => {
            const item = mapFn(raw);
            if (!item.id || seen.has(`${type}:${item.id}`)) return;
            seen.add(`${type}:${item.id}`);
            items.push(item);
        });
    };

    pushItems(mine, "playlist", (p) => {
        const item = toLibraryItem(p, "playlist", true);
        state.myPlaylists.push(p);
        return item;
    });
    pushItems(followed, "playlist", (p) => toLibraryItem(p, "playlist", false));
    pushItems(artists, "artist", (a) => toLibraryItem(a, "artist", false));
    pushItems(albums, "album", (a) => toLibraryItem(a, "album", false));

    state.library = items;
    renderLibrary();
}

function toLibraryItem(raw, type, isOwn) {
    const name = raw.name || raw.title || "Untitled";
    return {
        id: raw.id,
        type,
        name,
        image: coverOf(raw, type),
        owner:
            raw.user_display_name ||
            raw.user_username ||
            raw.artist_name ||
            (isOwn ? auth.user?.display_name || "You" : ""),
        creator: raw.user_display_name || raw.user_username || raw.artist_name || name,
        addedAt: raw.updated_at || raw.created_at || raw.added_at || "",
        isOwn: Boolean(isOwn || raw.is_owner),
        raw,
    };
}

function filteredLibrary() {
    let items = [...state.library];
    if (state.filter !== "all") items = items.filter((i) => i.type === state.filter);
    if (state.sidebarQuery) {
        const q = state.sidebarQuery.toLowerCase();
        items = items.filter((i) => i.name.toLowerCase().includes(q) || i.owner.toLowerCase().includes(q));
    }
    if (state.sort === "alpha") items.sort((a, b) => a.name.localeCompare(b.name));
    else if (state.sort === "creator") items.sort((a, b) => (a.creator || "").localeCompare(b.creator || ""));
    else items.sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt)));
    return items;
}

function renderLibrary() {
    $("#library-list").dataset.view = state.view;
    $$("#view-menu [data-view]").forEach((btn) =>
        btn.classList.toggle("is-active", btn.dataset.view === state.view),
    );
    $$("#sort-menu [data-sort]").forEach((btn) =>
        btn.classList.toggle("is-active", btn.dataset.sort === state.sort),
    );
    $$("#library-filters .chip").forEach((btn) =>
        btn.classList.toggle("is-active", btn.dataset.filter === state.filter),
    );
    $("#sort-label").textContent =
        state.sort === "alpha" ? "Alphabetical" : state.sort === "creator" ? "Creator" : "Recently Added";

    const empty = $("#library-empty");
    const list = $("#library-list");
    if (!auth.isLoggedIn()) {
        empty.classList.remove("hidden");
        empty.innerHTML = `
            <div class="library-empty-card">
                <h3>Create your first playlist</h3>
                <p>It's easy, we'll help you</p>
                <button class="pill" id="empty-create">Create playlist</button>
            </div>
            <div class="library-empty-card">
                <h3>Let's find some podcasts to follow</h3>
                <p>We'll keep you updated on new episodes</p>
                <button class="pill" type="button">Browse podcasts</button>
            </div>
        `;
        list.innerHTML = "";
        $("#empty-create").addEventListener("click", onCreatePlaylist);
        return;
    }

    const items = filteredLibrary();
    if (!items.length) {
        empty.classList.remove("hidden");
        empty.innerHTML = `<h3>Your library is empty</h3><p>Follow playlists, artists and albums to see them here.</p>`;
        list.innerHTML = "";
        return;
    }

    empty.classList.add("hidden");
    list.innerHTML = items
        .map((item) => {
            const type = typeLabel(item.type);
            const owner = item.type !== "artist" ? item.owner : "";
            const hoverSub = [type, owner].filter(Boolean).join(" • ");
            return `
            <button class="lib-item ${item.type === "artist" ? "is-artist" : ""} ${
                state.route.view === item.type && state.route.id === item.id ? "is-active" : ""
            }" data-id="${item.id}" data-type="${item.type}">
                <img src="${item.image}" alt="">
                <div class="lib-meta">
                    <div class="name">${escapeHtml(item.name)}</div>
                    <div class="sub">
                        <span class="type">${escapeHtml(type)}</span>${
                            owner ? `<span class="owner"> • ${escapeHtml(owner)}</span>` : ""
                        }
                    </div>
                </div>
                <div class="lib-hover">
                    <strong>${escapeHtml(item.name)}</strong>
                    <span>${escapeHtml(hoverSub)}</span>
                </div>
            </button>`;
        })
        .join("");
}

async function onCreatePlaylist() {
    if (!requireAuth()) return;
    try {
        const created = await api.createPlaylist({ name: "My Playlist", is_public: true });
        const playlist = created.playlist || created.data || created;
        toast("Playlist created.");
        await loadLibrary();
        if (playlist?.id) go(`/playlist/${playlist.id}`);
        else toast("Playlist created but missing id in response.", "error");
    } catch (err) {
        toast(err.message || "Could not create playlist", "error");
    }
}

function playlistPlaceholderSvg() {
    return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3h15v15.167a3.5 3.5 0 1 1-3.5-3.5H19V5H8v13.167a3.5 3.5 0 1 1-3.5-3.5H6V3zm0 13.667H4.5a1.5 1.5 0 1 0 1.5 1.5v-1.5zm13 0h-1.5a1.5 1.5 0 1 0 1.5 1.5v-1.5z"/></svg>`;
}

function bindPlaylistOwnerActions(playlist, tracks) {
    const id = playlist.id;
    const isPublic = Boolean(playlist.is_public);

    $("#playlist-cover-btn")?.addEventListener("click", () => {
        state.editingPlaylist = playlist;
        state.pendingCoverFile = null;
        $("#cover-file").click();
    });
    $("#playlist-title")?.addEventListener("click", () => openEditPlaylist(playlist));
    $("#btn-edit-details")?.addEventListener("click", () => openEditPlaylist(playlist));
    $("#toggle-public")?.addEventListener("click", async () => {
        try {
            await api.updatePlaylist(id, { is_public: !isPublic });
            toast(isPublic ? "Playlist is now private." : "Playlist is now public.");
            await loadLibrary();
            await renderPlaylist(id);
        } catch (err) {
            toast(err.message, "error");
        }
    });
    $("#delete-playlist")?.addEventListener("click", async () => {
        if (!confirm("Delete this playlist?")) return;
        try {
            await api.deletePlaylist(id);
            toast("Playlist deleted.");
            await loadLibrary();
            go("/");
        } catch (err) {
            toast(err.message, "error");
        }
    });
    $("#playlist-more-btn")?.addEventListener("click", (e) => {
        showContext(
            `
            <button data-act="edit">Edit details</button>
            <button data-act="toggle">${isPublic ? "Make private" : "Make public"}</button>
            <button data-act="delete">Delete</button>
            `,
            e.clientX,
            e.clientY,
            (btn) => {
                const act = btn.dataset.act;
                if (act === "edit") openEditPlaylist(playlist);
                if (act === "toggle") $("#toggle-public")?.click();
                if (act === "delete") $("#delete-playlist")?.click();
                return false;
            },
        );
    });

    const searchInput = $("#playlist-track-search");
    const resultsBox = $("#playlist-search-results");
    if (searchInput && resultsBox) {
        const run = debounce(async (q) => {
            if (!q) {
                resultsBox.innerHTML = "";
                return;
            }
            try {
                const data = await api.searchTracks(q, 8);
                const found = pickList(data, ["tracks"]).map(normalizeTrack);
                if (!found.length) {
                    resultsBox.innerHTML = `<div class="muted p-3">No songs found</div>`;
                    return;
                }
                resultsBox.innerHTML = found
                    .map(
                        (t) => `
                    <div class="playlist-search-row">
                        <img src="${coverOf(t, "album")}" alt="">
                        <div class="meta">
                            <div class="title">${escapeHtml(t.title)}</div>
                            <div class="sub">${escapeHtml(t.artist_name)}</div>
                        </div>
                        <button class="pill-outline" data-add-track="${t.id}">Add</button>
                    </div>`,
                    )
                    .join("");
            } catch (err) {
                resultsBox.innerHTML = `<div class="muted p-3">${escapeHtml(err.message)}</div>`;
            }
        }, 350);

        searchInput.addEventListener("input", (e) => run(e.target.value.trim()));
        resultsBox.addEventListener("click", async (e) => {
            const btn = e.target.closest("[data-add-track]");
            if (!btn) return;
            try {
                await api.addTrackToPlaylist(id, btn.dataset.addTrack);
                toast("Added to playlist.");
                await loadLibrary();
                await renderPlaylist(id);
            } catch (err) {
                toast(err.message, "error");
            }
        });
        $("#close-playlist-search")?.addEventListener("click", () => {
            const section = $("#playlist-find-section");
            if (section) section.classList.add("hidden");
        });
        $("#btn-add-songs")?.addEventListener("click", () => {
            $("#playlist-find-section")?.classList.remove("hidden");
            searchInput.focus();
        });
    }
}

async function renderPlaylist(id) {
    const [detail, tracksRes] = await Promise.all([api.playlist(id), api.playlistTracks(id)]);
    const playlist = detail.playlist || detail;
    const tracks = pickList(tracksRes, ["tracks"]).map(normalizeTrack);
    state.detail = { type: "playlist", data: playlist, tracks };
    const isOwner = Boolean(playlist.is_owner || playlist.user_id === auth.user?.id);
    const following = Boolean(playlist.is_following);
    const isPublic = Boolean(playlist.is_public);
    const cover = mediaUrl(playlist.image_url);
    const ownerName = playlist.user_display_name || playlist.user_username || auth.user?.display_name || "User";
    const ownerAvatar = mediaUrl(
        playlist.user_avatar_url ||
            (isOwner ? auth.user?.avatar_url || auth.user?.avatar || auth.user?.image_url : "") ||
            "",
    );
    const empty = tracks.length === 0;

    $("#main-view").innerHTML = `
        <div class="page-hero playlist-hero">
            <button type="button" class="hero-cover-btn ${isOwner ? "is-editable" : ""}" id="playlist-cover-btn" ${isOwner ? "" : "disabled"}>
                ${
                    cover
                        ? `<img class="hero-cover" id="playlist-cover" src="${cover}" alt="">`
                        : `<div class="hero-cover playlist-placeholder" id="playlist-cover">${playlistPlaceholderSvg()}</div>`
                }
                ${
                    isOwner
                        ? `<span class="choose-photo">
                            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
                            Choose photo
                          </span>`
                        : ""
                }
            </button>
            <div>
                <div class="hero-type">${isPublic ? "Public Playlist" : "Private Playlist"}</div>
                <h1 class="hero-title ${isOwner ? "is-editable" : ""}" id="playlist-title">${escapeHtml(playlist.name)}</h1>
                ${playlist.description ? `<p class="hero-desc">${escapeHtml(playlist.description)}</p>` : ""}
                <div class="hero-meta playlist-owner-meta">
                    <span class="owner-chip">
                        ${
                            ownerAvatar
                                ? `<img src="${ownerAvatar}" alt="">`
                                : `<span class="owner-fallback">${escapeHtml(initials(ownerName))}</span>`
                        }
                        <strong>${escapeHtml(ownerName)}</strong>
                    </span>
                    ${tracks.length ? `<span>• ${tracks.length} songs</span>` : ""}
                    ${playlist.total_duration ? `<span>• ${formatTotalDuration(playlist.total_duration)}</span>` : ""}
                </div>
            </div>
        </div>

        <div class="detail-actions playlist-actions">
            ${
                !empty
                    ? `<button class="play-fab-static" data-play-detail>${playIcon()}</button>`
                    : ""
            }
            ${
                isOwner
                    ? `
                <button class="action-btn" id="toggle-public">${isPublic ? "Make private" : "Make public"}</button>
                <button class="action-btn" id="delete-playlist">Delete</button>
                <button class="ghost-round" id="playlist-more-btn" data-tooltip="More options" aria-label="More options">···</button>
              `
                    : `<button class="action-btn ${following ? "is-on" : ""}" id="follow-playlist">${
                          following ? "Remove from Your Library" : "Save to Your Library"
                      }</button>`
            }
        </div>

        ${
            isOwner
                ? `
            <div class="playlist-quick-actions">
                <button class="pill-outline" id="btn-add-songs" type="button">+ Add</button>
                <button class="pill-outline" id="btn-edit-details" type="button">Name & details</button>
            </div>
          `
                : ""
        }

        ${empty ? "" : trackRows(tracks)}

        ${
            isOwner
                ? `
            <section class="playlist-find ${empty ? "" : "hidden"}" id="playlist-find-section">
                <div class="playlist-find-head">
                    <h2>Let's find something for your playlist</h2>
                    <button type="button" class="ghost-round" id="close-playlist-search" aria-label="Close">
                        <svg viewBox="0 0 16 16" fill="currentColor"><path d="M2.47 2.47a.75.75 0 0 1 1.06 0L8 6.94l4.47-4.47a.75.75 0 1 1 1.06 1.06L9.06 8l4.47 4.47a.75.75 0 1 1-1.06 1.06L8 9.06l-4.47 4.47a.75.75 0 0 1-1.06-1.06L6.94 8 2.47 3.53a.75.75 0 0 1 0-1.06z"/></svg>
                    </button>
                </div>
                <label class="playlist-search-box">
                    <svg viewBox="0 0 16 16" fill="currentColor"><path d="M7 1.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM0 7a7 7 0 1 1 12.606 4.192l3.101 3.1a1 1 0 0 1-1.415 1.415l-3.1-3.1A7 7 0 0 1 0 7z"/></svg>
                    <input id="playlist-track-search" type="search" placeholder="Search for songs or episodes" autocomplete="off" />
                </label>
                <div id="playlist-search-results" class="playlist-search-results"></div>
            </section>
          `
                : ""
        }
    `;

    if (isOwner) bindPlaylistOwnerActions(playlist, tracks);
    else {
        $("#follow-playlist")?.addEventListener("click", async () => {
            if (!requireAuth()) return;
            try {
                if (following) await api.unfollowPlaylist(id);
                else await api.followPlaylist(id);
                toast(following ? "Removed from Your Library." : "Saved to Your Library.");
                await loadLibrary();
                await renderPlaylist(id);
            } catch (err) {
                toast(err.message, "error");
            }
        });
    }
}

function openEditPlaylist(playlist) {
    state.editingPlaylist = playlist;
    state.pendingCoverFile = null;
    const cover = mediaUrl(playlist.image_url);
    $("#edit-overlay").classList.add("is-open");
    $("#edit-modal").innerHTML = `
        <h2>Edit details</h2>
        <form id="edit-form">
            <div class="edit-grid">
                <button type="button" class="edit-cover-btn" id="edit-cover-btn">
                    ${
                        cover
                            ? `<img class="edit-cover" id="edit-cover-preview" src="${cover}" alt="">`
                            : `<div class="edit-cover playlist-placeholder" id="edit-cover-preview">${playlistPlaceholderSvg()}</div>`
                    }
                    <span class="choose-photo">
                        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
                        Choose photo
                    </span>
                </button>
                <div>
                    <div class="field"><label>Name</label><input name="name" value="${escapeHtml(playlist.name)}" required></div>
                    <div class="field"><label>Description</label><textarea name="description" rows="4" placeholder="Add an optional description">${escapeHtml(playlist.description || "")}</textarea></div>
                </div>
            </div>
            <button class="btn-green" type="submit">Save</button>
        </form>
    `;
    $("#edit-cover-btn").addEventListener("click", () => $("#cover-file").click());
    $("#edit-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            let imageUrl = playlist.image_url;
            if (state.pendingCoverFile) {
                const uploaded = await api.uploadPlaylistCover(playlist.id, state.pendingCoverFile);
                imageUrl = uploadPath(uploaded) || imageUrl;
            }
            await api.updatePlaylist(playlist.id, {
                name: e.target.name.value.trim(),
                description: e.target.description.value.trim(),
                ...(imageUrl ? { image_url: imageUrl } : {}),
            });
            state.pendingCoverFile = null;
            state.editingPlaylist = null;
            $("#edit-overlay").classList.remove("is-open");
            toast("Playlist updated.");
            await loadLibrary();
            await renderPlaylist(playlist.id);
        } catch (err) {
            toast(err.message, "error");
        }
    });
}

function bindSidebar() {
    $("#create-playlist-btn").addEventListener("click", onCreatePlaylist);

    $("#library-filters").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-filter]");
        if (!btn) return;
        state.filter = state.filter === btn.dataset.filter ? "all" : btn.dataset.filter;
        renderLibrary();
    });

    $("#sidebar-search-btn").addEventListener("click", () => {
        const wrap = $("#sidebar-search-wrap");
        wrap.classList.add("is-open");
        $("#sidebar-search").focus();
    });
    $("#sidebar-search").addEventListener("input", (e) => {
        state.sidebarQuery = e.target.value.trim();
        renderLibrary();
    });
    $("#sidebar-search").addEventListener("blur", () => {
        if (!$("#sidebar-search").value) $("#sidebar-search-wrap").classList.remove("is-open");
    });

    $("#sort-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        $("#view-menu").classList.remove("is-open");
        $("#sort-menu").classList.toggle("is-open");
    });
    $("#sort-menu").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-sort]");
        if (!btn) return;
        state.sort = btn.dataset.sort;
        $("#sort-menu").classList.remove("is-open");
        renderLibrary();
    });

    $("#view-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        $("#sort-menu").classList.remove("is-open");
        $("#view-menu").classList.toggle("is-open");
    });
    $("#view-menu").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-view]");
        if (!btn) return;
        state.view = btn.dataset.view;
        localStorage.setItem(VIEW_KEY, state.view);
        $("#view-menu").classList.remove("is-open");
        renderLibrary();
    });

    $("#library-list").addEventListener("click", (e) => {
        const item = e.target.closest("[data-id]");
        if (!item) return;
        go(`/${item.dataset.type}/${item.dataset.id}`);
    });
    $("#library-list").addEventListener("contextmenu", (e) => {
        const item = e.target.closest("[data-id]");
        if (!item) return;
        e.preventDefault();
        openLibraryContext(item.dataset, e.clientX, e.clientY);
    });
}

function openLibraryContext(dataset, x, y) {
    const item = state.library.find((i) => i.id === dataset.id && i.type === dataset.type);
    if (!item) return;
    let actions = "";
    if (item.type === "artist") {
        actions = `<button data-act="unfollow-artist">Unfollow</button>`;
    } else if (item.type === "playlist" && item.isOwn) {
        actions = `<button data-act="delete-playlist">Delete</button>`;
    } else if (item.type === "playlist") {
        actions = `<button data-act="unfollow-playlist">Remove from Your Library</button>`;
    } else if (item.type === "album") {
        actions = `<button data-act="unlike-album">Remove from Your Library</button>`;
    }
    showContext(actions, x, y, (btn) => {
        const act = btn.dataset.act;
        (async () => {
            if (!requireAuth()) return;
            try {
                if (act === "unfollow-artist") await api.unfollowArtist(item.id);
                if (act === "unfollow-playlist") await api.unfollowPlaylist(item.id);
                if (act === "unlike-album") await api.unlikeAlbum(item.id);
                if (act === "delete-playlist") {
                    await api.deletePlaylist(item.id);
                    if (state.route.view === "playlist" && state.route.id === item.id) go("/");
                }
                toast("Library updated.");
                await loadLibrary();
                if (state.route.view !== "home") await renderRoute();
            } catch (err) {
                toast(err.message, "error");
            }
        })();
        return false;
    });
}

function showContext(html, x, y, onAction) {
    const menu = $("#ctx-menu");
    menu.innerHTML = html;
    menu.classList.add("is-open");
    const left = Math.min(x, window.innerWidth - 240);
    const top = Math.min(y, window.innerHeight - menu.offsetHeight - 12);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.onclick = (e) => {
        const btn = e.target.closest("[data-act]");
        if (!btn) return;
        const keepOpen = onAction(btn);
        if (!keepOpen) menu.classList.remove("is-open");
    };
}

function bindHeaderSearch() {
    const input = $("#header-search");
    const dropdown = $("#search-dropdown");
    const clearBtn = $("#search-clear");
    const browseBtn = $("#search-browse");

    const syncClear = () => {
        if (!clearBtn) return;
        clearBtn.hidden = !input.value.trim();
    };

    const renderItems = (title, items) => {
        if (!items.length) return `<div class="p-3 muted">${escapeHtml(title)}</div>`;
        return items
            .map((item) => {
                const type = item.type || "track";
                const name = item.title || item.name || item.query || "";
                const sub = item.subtitle || typeLabel(type);
                const img = coverOf(item, type);
                return `
                <button class="search-item" data-type="${type}" data-id="${item.id || ""}" data-q="${escapeHtml(name)}">
                    <img class="${type === "artist" ? "is-artist" : ""}" src="${img}" alt="">
                    <span>
                        <strong>${escapeHtml(name)}</strong><br>
                        <small>${escapeHtml(sub)}</small>
                    </span>
                </button>`;
            })
            .join("");
    };

    const showTrending = async () => {
        try {
            const data = await api.trendingSearches();
            const terms = pickList(data, ["trending_searches", "searches"]).map((term) =>
                typeof term === "string" ? { type: "query", title: term, subtitle: "Trending" } : term,
            );
            dropdown.innerHTML = `<div class="p-2 font-bold">Trending searches</div>${renderItems("", terms)}`;
            dropdown.classList.add("is-open");
        } catch {
            dropdown.innerHTML = `<div class="p-3 muted">Could not load suggestions</div>`;
            dropdown.classList.add("is-open");
        }
    };

    const runSearch = debounce(async (q) => {
        if (!q) {
            showTrending();
            return;
        }
        try {
            const data = await api.search(q);
            const groups = data.results || data;
            const items = [
                ...pickList(groups, ["tracks"]).map((t) => ({ ...t, type: t.type || "track" })),
                ...pickList(groups, ["artists"]).map((t) => ({ ...t, type: t.type || "artist" })),
                ...pickList(groups, ["albums"]).map((t) => ({ ...t, type: t.type || "album" })),
                ...pickList(groups, ["playlists"]).map((t) => ({ ...t, type: t.type || "playlist" })),
            ];
            dropdown.innerHTML = items.length
                ? renderItems("", items)
                : `<div class="p-3 muted">No results for "${escapeHtml(q)}"</div>`;
            dropdown.classList.add("is-open");
        } catch (err) {
            dropdown.innerHTML = `<div class="p-3 muted">${escapeHtml(err.message)}</div>`;
            dropdown.classList.add("is-open");
        }
    }, 350);

    input.addEventListener("focus", () => {
        if (!input.value.trim()) showTrending();
        else runSearch(input.value.trim());
    });
    input.addEventListener("input", () => {
        syncClear();
        runSearch(input.value.trim());
    });
    clearBtn?.addEventListener("click", (e) => {
        e.preventDefault();
        input.value = "";
        syncClear();
        input.focus();
        showTrending();
    });
    browseBtn?.addEventListener("click", (e) => {
        e.preventDefault();
        input.focus();
        if (!input.value.trim()) showTrending();
    });
    dropdown.addEventListener("mousedown", (e) => e.preventDefault());
    dropdown.addEventListener("click", async (e) => {
        const item = e.target.closest("[data-type]");
        if (!item) return;
        dropdown.classList.remove("is-open");
        input.blur();
        if (item.dataset.type === "query") {
            input.value = item.dataset.q;
            syncClear();
            runSearch(item.dataset.q);
            return;
        }
        if (item.dataset.type === "track" && item.dataset.id) {
            go(`/track/${item.dataset.id}`);
            return;
        }
        if (item.dataset.id) go(`/${item.dataset.type}/${item.dataset.id}`);
    });
    syncClear();
}

function playIcon() {
    return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
}

function pauseIcon() {
    return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`;
}

function mediaCard(item, type) {
    const name = item.name || item.title;
    const sub =
        item.artist_name ||
        item.user_display_name ||
        item.subtitle ||
        (type === "artist" ? "Artist" : type === "album" ? item.artist_name || "Album" : "Playlist");
    return `
        <button class="media-card ${type === "artist" ? "is-artist" : ""}" data-nav="${type}" data-id="${item.id}">
            <img src="${coverOf(item, type)}" alt="">
            <div class="title">${escapeHtml(name)}</div>
            <div class="sub">${escapeHtml(sub)}</div>
            <span class="play-fab" data-play="${type}" data-id="${item.id}">${playIcon()}</span>
        </button>
    `;
}

function section(title, inner, showAll = true) {
    return `
        <section class="home-section">
            <div class="section-head">
                <h2>${escapeHtml(title)}</h2>
                ${showAll ? `<button class="show-all" type="button">Show all</button>` : ""}
            </div>
            <div class="card-row">${inner}</div>
        </section>
    `;
}

function chartCards() {
    const charts = [
        { title: "Top Songs\nVietnam", tag: "WEEKLY MUSIC CHARTS", color: "#1e3a8a", sub: "Your weekly update of the most played tracks right now - Vietnam." },
        { title: "Top 50\nVietnam", tag: "MUSIC CHARTS", color: "#b91c1c", sub: "Your daily update of the most played tracks right now - Vietnam." },
        { title: "Top Songs\nGlobal", tag: "WEEKLY MUSIC CHARTS", color: "#6b21a8", sub: "Your weekly update of the most played tracks right now - Global." },
        { title: "Top 50\nGlobal", tag: "MUSIC CHARTS", color: "#0f766e", sub: "Your daily update of the most played tracks right now - Global." },
        { title: "Viral 50\nGlobal", tag: "MUSIC CHARTS", color: "#a16207", sub: "Your daily update of the most viral tracks right now - Global." },
        { title: "Viral 50\nVietnam", tag: "MUSIC CHARTS", color: "#0369a1", sub: "Your daily update of the most viral tracks right now - Vietnam." },
    ];
    return charts
        .map(
            (c) => `
        <button class="chart-card" type="button">
            <div class="chart-art" style="background:${c.color}">
                ${spotifyLogo(20, "#fff").replace('width="20"', 'class="chart-logo" width="20"')}
                <div class="chart-name">${c.title.replace("\n", "<br>")}</div>
                <div class="chart-tag">${c.tag}</div>
            </div>
            <div class="title">${escapeHtml(c.title.replace("\n", " "))}</div>
            <div class="sub">${escapeHtml(c.sub)}</div>
        </button>`,
        )
        .join("");
}

function radioCards(artists = []) {
    const list = artists.slice(0, 8);
    if (!list.length) return "";
    return list
        .map((artist) => {
            const name = artist.name || "Artist";
            return `
            <button class="radio-card" type="button" data-nav="artist" data-id="${artist.id}">
                <div class="radio-art">
                    <img src="${coverOf(artist, "artist")}" alt="">
                    <span class="radio-badge">RADIO</span>
                </div>
                <div class="title">${escapeHtml(name)} Radio</div>
                <div class="sub">With ${escapeHtml(name)} and more</div>
            </button>`;
        })
        .join("");
}

async function renderHome() {
    $("#main-view").innerHTML = `<div class="home-top"><div class="home-filters"><button class="chip is-active">All</button><button class="chip">Music</button><button class="chip">Podcasts</button></div></div><div class="muted p-8">Loading...</div>`;
    try {
        const [tracksRes, artistsRes, albumsRes, playlistsRes, allArtistsRes] = await Promise.all([
            api.trendingTracks(),
            api.trendingArtists(),
            api.popularAlbums(),
            api.allPlaylists(),
            api.allArtists(20),
        ]);
        const tracks = pickList(tracksRes, ["tracks"]).map(normalizeTrack);
        const artists = pickList(artistsRes, ["artists"]);
        const albums = pickList(albumsRes, ["albums"]);
        const playlists = pickList(playlistsRes, ["playlists"]);
        const radioArtists = (() => {
            const all = pickList(allArtistsRes, ["artists"]);
            const merged = [...artists];
            all.forEach((a) => {
                if (!merged.some((x) => x.id === a.id)) merged.push(a);
            });
            return merged;
        })();
        state.homeTracks = tracks;
        $("#main-view").innerHTML = `
            <div class="home-top">
                <div class="home-filters">
                    <button class="chip is-active" type="button">All</button>
                    <button class="chip" type="button">Music</button>
                    <button class="chip" type="button">Podcasts</button>
                </div>
            </div>
            ${section("Today's biggest hits", tracks.map((t) => mediaCard(t, "track")).join(""))}
            ${section("Trending artists", artists.map((a) => mediaCard(a, "artist")).join(""))}
            ${section("Popular albums", albums.map((a) => mediaCard(a, "album")).join(""))}
            ${section("Popular radio", radioCards(radioArtists))}
            ${section("Featured Charts", chartCards())}
            ${section("All playlists", playlists.map((p) => mediaCard(p, "playlist")).join(""))}
        `;
    } catch (err) {
        $("#main-view").innerHTML = `<div class="p-8">${escapeHtml(err.message)}</div>`;
    }
}

function trackRows(tracks, extra = {}) {
    return `
        <table class="track-table">
            <thead>
                <tr><th>#</th><th>Title</th><th>Album</th><th>Duration</th><th></th></tr>
            </thead>
            <tbody>
                ${tracks
                    .map((track, index) => {
                        const current = player.current()?.id === track.id && !document.getElementById("audio").paused;
                        return `
                        <tr class="track-row ${current ? "is-current" : ""}" data-track-index="${index}">
                            <td>${index + 1}</td>
                            <td>
                                <div class="track-main">
                                    <img src="${coverOf(track, "album")}" alt="">
                                    <div>
                                        <div>${escapeHtml(track.title)}</div>
                                        <button class="track-link" data-nav="artist" data-id="${track.artist_id || ""}">${escapeHtml(track.artist_name)}</button>
                                    </div>
                                </div>
                            </td>
                            <td><button class="track-link" data-nav="album" data-id="${track.album_id || ""}">${escapeHtml(track.album_title || "")}</button></td>
                            <td>${formatDuration(track.duration)}</td>
                            <td><button class="more-btn" data-track-menu="${track.id}">···</button></td>
                        </tr>`;
                    })
                    .join("")}
            </tbody>
        </table>
    `;
}

async function onAvatarFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if ($("#edit-overlay").classList.contains("is-open") && !state.pendingAvatarOnly) {
        state.pendingAvatarFile = file;
        const preview = URL.createObjectURL(file);
        const img = $("#edit-avatar-preview");
        if (img) {
            img.src = preview;
            img.classList.remove("hidden");
        }
        return;
    }

    state.pendingAvatarOnly = false;
    try {
        const uploaded = await api.uploadAvatar(file);
        const avatarUrl = uploadPath(uploaded);
        const payload = { avatar_url: avatarUrl };
        if (auth.user?.display_name) payload.display_name = auth.user.display_name;
        if (auth.user?.bio != null) payload.bio = auth.user.bio;
        await api.updateProfile(payload);
        auth.user = { ...auth.user, avatar_url: avatarUrl, ...payload };
        localStorage.setItem(USER_KEY, JSON.stringify(auth.user));
        toast("Profile photo updated.");
        renderHeader();
        if (state.route.view === "profile") await renderProfile();
    } catch (err) {
        toast(err.message || "Could not upload avatar", "error");
    }
}

function setCoverPreview(el, previewUrl) {
    if (!el) return;
    if (el.tagName === "IMG") {
        el.src = previewUrl;
        return;
    }
    const img = document.createElement("img");
    img.className = el.className.replace("playlist-placeholder", "").trim();
    img.id = el.id;
    img.alt = "";
    img.src = previewUrl;
    el.replaceWith(img);
}

async function onCoverFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if ($("#edit-overlay").classList.contains("is-open")) {
        state.pendingCoverFile = file;
        const preview = URL.createObjectURL(file);
        setCoverPreview($("#edit-cover-preview"), preview);
        return;
    }

    const playlist = state.detail?.type === "playlist" ? state.detail.data : state.editingPlaylist;
    if (!playlist?.id) return;
    try {
        const uploaded = await api.uploadPlaylistCover(playlist.id, file);
        const imageUrl = uploadPath(uploaded);
        await api.updatePlaylist(playlist.id, { image_url: imageUrl });
        toast("Cover updated.");
        state.editingPlaylist = null;
        await loadLibrary();
        await renderPlaylist(playlist.id);
    } catch (err) {
        toast(err.message, "error");
    }
}

async function renderArtist(id) {
    const [detail, albumsRes, tracksRes] = await Promise.all([
        api.artist(id),
        api.artistAlbums(id),
        api.artistTracks(id),
    ]);
    const artist = detail.artist || detail;
    const albums = pickList(albumsRes, ["albums"]);
    const tracks = pickList(tracksRes, ["tracks"]).map((t) =>
        normalizeTrack({
            ...t,
            artist_name: t.artist_name || artist.name,
            artist_id: artist.id,
            album_cover_image_url: t.album_cover,
        }),
    );
    state.detail = { type: "artist", data: artist, tracks };
    const following = Boolean(artist.is_following);
    $("#main-view").innerHTML = `
        <div class="page-hero">
            <img class="hero-cover is-artist" src="${coverOf(artist, "artist")}" alt="">
            <div>
                <div class="hero-type">Artist</div>
                <h1 class="hero-title">${escapeHtml(artist.name)}</h1>
                <p class="hero-desc">${escapeHtml(artist.bio || "")}</p>
                <div class="hero-meta">${formatNumber(artist.monthly_listeners || artist.total_followers)} monthly listeners</div>
            </div>
        </div>
        <div class="detail-actions">
            <button class="play-fab-static" data-play-detail>${playIcon()}</button>
            <button class="action-btn ${following ? "is-on" : ""}" id="follow-artist">${following ? "Following" : "Follow"}</button>
        </div>
        <h2 class="text-2xl font-bold mb-4">Popular</h2>
        ${trackRows(tracks)}
        <div class="mt-8">${section("Albums", albums.map((a) => mediaCard(a, "album")).join(""))}</div>
    `;
    $("#follow-artist").addEventListener("click", async () => {
        if (!requireAuth()) return;
        try {
            if (following) await api.unfollowArtist(id);
            else await api.followArtist(id);
            toast(following ? "Unfollowed." : "Following.");
            await loadLibrary();
            await renderArtist(id);
        } catch (err) {
            toast(err.message, "error");
        }
    });
}

async function renderAlbum(id) {
    const [detail, tracksRes] = await Promise.all([api.album(id), api.albumTracks(id)]);
    const album = detail.album || detail;
    const tracks = pickList(tracksRes, ["tracks"]).map(normalizeTrack);
    state.detail = { type: "album", data: album, tracks };
    const liked = Boolean(album.is_liked);
    $("#main-view").innerHTML = `
        <div class="page-hero">
            <img class="hero-cover" src="${coverOf(album, "album")}" alt="">
            <div>
                <div class="hero-type">Album</div>
                <h1 class="hero-title">${escapeHtml(album.title)}</h1>
                ${album.description ? `<p class="hero-desc">${escapeHtml(album.description)}</p>` : ""}
                <div class="hero-meta">
                    <button class="track-link" data-nav="artist" data-id="${album.artist_id}">${escapeHtml(album.artist_name || "")}</button>
                    • ${tracks.length} songs
                    • ${formatTotalDuration(album.total_duration)}
                    • ${formatNumber(album.play_count)} plays
                </div>
            </div>
        </div>
        <div class="detail-actions">
            <button class="play-fab-static" data-play-detail>${playIcon()}</button>
            <button class="action-btn ${liked ? "is-on" : ""}" id="like-album">${
                liked ? "Remove from Your Library" : "Save to Your Library"
            }</button>
        </div>
        ${trackRows(tracks)}
    `;
    $("#like-album").addEventListener("click", async () => {
        if (!requireAuth()) return;
        try {
            if (liked) await api.unlikeAlbum(id);
            else await api.likeAlbum(id);
            toast(liked ? "Removed from Your Library." : "Saved to Your Library.");
            await loadLibrary();
            await renderAlbum(id);
        } catch (err) {
            toast(err.message, "error");
        }
    });
}

async function renderTrack(id) {
    const detail = await api.track(id);
    const track = normalizeTrack(detail.track || detail.data || detail);
    state.detail = { type: "track", data: track, tracks: [track] };
    $("#main-view").innerHTML = `
        <div class="page-hero">
            <img class="hero-cover" src="${coverOf(track, "album")}" alt="">
            <div>
                <div class="hero-type">Song</div>
                <h1 class="hero-title">${escapeHtml(track.title)}</h1>
                <div class="hero-meta">
                    <button class="track-link" data-nav="artist" data-id="${track.artist_id || ""}">${escapeHtml(track.artist_name)}</button>
                    • <button class="track-link" data-nav="album" data-id="${track.album_id || ""}">${escapeHtml(track.album_title || "")}</button>
                    • ${formatDuration(track.duration)}
                </div>
            </div>
        </div>
        <div class="detail-actions">
            <button class="play-fab-static" data-play-detail>${playIcon()}</button>
            <button class="more-btn" data-track-menu="${track.id}" aria-label="More options">···</button>
        </div>
    `;
}

function bindMainClicks() {
    const main = $("#main-view");
    main.addEventListener("click", async (e) => {
        const nav = e.target.closest("[data-nav]");
        const playFab = e.target.closest("[data-play]");
        const playDetail = e.target.closest("[data-play-detail]");
        const row = e.target.closest("[data-track-index]");
        const menuBtn = e.target.closest("[data-track-menu]");

        if (menuBtn) {
            e.stopPropagation();
            openTrackMenu(menuBtn.dataset.trackMenu, e.clientX, e.clientY);
            return;
        }
        if (playFab) {
            e.stopPropagation();
            await playFromCard(playFab.dataset.play, playFab.dataset.id);
            return;
        }
        if (playDetail) {
            await playDetailContext();
            return;
        }
        if (nav?.dataset.id) {
            go(`/${nav.dataset.nav}/${nav.dataset.id}`);
            return;
        }
        if (row && !e.target.closest(".track-link")) {
            const index = Number(row.dataset.trackIndex);
            player.playQueue(state.detail.tracks, index);
        }
    });
}

async function playFromCard(type, id) {
    try {
        if (type === "track") {
            const queue = state.homeTracks?.length ? state.homeTracks : [normalizeTrack(await api.track(id))];
            const index = Math.max(0, queue.findIndex((t) => t.id === id));
            player.playQueue(queue, index);
            return;
        }
        if (type === "playlist") {
            const tracks = pickList(await api.playlistTracks(id), ["tracks"]).map(normalizeTrack);
            if (tracks.length) player.playQueue(tracks, 0);
            go(`/playlist/${id}`);
            return;
        }
        if (type === "album") {
            const tracks = pickList(await api.albumTracks(id), ["tracks"]).map(normalizeTrack);
            if (tracks.length) player.playQueue(tracks, 0);
            go(`/album/${id}`);
            return;
        }
        if (type === "artist") {
            const data = await api.artist(id);
            const artist = data.name ? data : data.artist;
            const tracks = pickList(await api.artistTracks(id), ["tracks"]).map((t) =>
                normalizeTrack({ ...t, artist_name: t.artist_name || artist?.name, album_cover_image_url: t.album_cover }),
            );
            if (tracks.length) player.playQueue(tracks, 0);
            go(`/artist/${id}`);
        }
    } catch (err) {
        toast(err.message || "Could not play", "error");
    }
}

async function playDetailContext() {
    if (!state.detail?.tracks?.length) return;
    const current = player.current();
    const same =
        current && state.detail.tracks.some((t) => t.id === current.id) && state.detail.tracks[player.index]?.id === current.id;
    if (same) player.toggle();
    else player.playQueue(state.detail.tracks, 0);
}

function openTrackMenu(trackId, x, y) {
    const track =
        state.detail?.tracks?.find((t) => t.id === trackId) ||
        state.homeTracks?.find((t) => t.id === trackId);
    const liked = Boolean(track?.is_liked);
    const playlistButtons = state.myPlaylists
        .map((p) => `<button data-act="add-to" data-pid="${p.id}">${escapeHtml(p.name)}</button>`)
        .join("");
    showContext(
        `
        <button data-act="like">${liked ? "Remove from Liked Songs" : "Save to Your Liked Songs"}</button>
        <button data-act="add">Add to Playlist</button>
        <div class="submenu hidden" id="playlist-submenu">${
            playlistButtons || `<div class="p-3 muted">No playlists yet</div>`
        }</div>
        `,
        x,
        y,
        (btn) => {
            const act = btn.dataset.act;
            if (act === "add") {
                if (!requireAuth()) return false;
                $("#playlist-submenu")?.classList.remove("hidden");
                return true;
            }
            (async () => {
                if (!requireAuth()) return;
                try {
                    if (act === "like") {
                        if (liked) await api.unlikeTrack(trackId);
                        else await api.likeTrack(trackId);
                        toast(liked ? "Removed from Liked Songs." : "Added to Liked Songs.");
                        if (state.route.view === "track") renderTrack(trackId);
                    }
                    if (act === "add-to") {
                        await api.addTrackToPlaylist(btn.dataset.pid, trackId);
                        const name = state.myPlaylists.find((p) => p.id === btn.dataset.pid)?.name || "playlist";
                        toast(`Added to ${name}.`);
                    }
                } catch (err) {
                    toast(err.message, "error");
                }
            })();
            return false;
        },
    );
}

function formatJoinDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function userPublicPlaylists(playlists = []) {
    return playlists.filter((p) => p.is_public === true || p.is_public === 1 || p.is_public === "1");
}

async function renderProfile() {
    if (!auth.isLoggedIn()) {
        openAuth("login");
        go("/");
        return;
    }

    let user = auth.user;
    let playlists = [];
    try {
        const [meRes, mineRes] = await Promise.all([api.me(), api.myPlaylists()]);
        user = pickUser(meRes) || user;
        auth.user = user;
        localStorage.setItem(USER_KEY, JSON.stringify(user));
        playlists = pickList(mineRes, ["playlists"]);
        state.myPlaylists = playlists;
    } catch {
        playlists = state.myPlaylists || [];
    }

    const name = user.display_name || user.username || "User";
    const avatar = mediaUrl(user.avatar_url || user.avatar || user.image_url);
    const email = user.email || "";
    const bio = user.bio || "";
    const country = user.country || "";
    const username = user.username || "";
    const publicPlaylists = userPublicPlaylists(playlists);
    const followers = user.followers_count ?? user.follower_count ?? user.followers ?? 0;
    const following = user.following_count ?? user.following ?? 0;
    const joined = formatJoinDate(user.created_at);

    $("#main-view").innerHTML = `
        <div class="page-hero profile-hero">
            <button class="profile-avatar-lg" id="profile-avatar-btn" type="button" aria-label="Choose photo">
                ${
                    avatar
                        ? `<img src="${avatar}" alt="">`
                        : `<span class="avatar-fallback"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5z"/></svg></span>`
                }
                <span class="choose-photo">
                    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
                    Choose photo
                </span>
            </button>
            <div>
                <div class="hero-type">Profile</div>
                <h1 class="hero-title" id="profile-display-name">${escapeHtml(name)}</h1>
                <div class="profile-meta-row">
                    ${publicPlaylists.length ? `<span>${publicPlaylists.length} Public Playlist${publicPlaylists.length > 1 ? "s" : ""}</span>` : `<span>0 Public Playlists</span>`}
                    <span class="dot">•</span>
                    <span>${Number(followers)} Follower${Number(followers) === 1 ? "" : "s"}</span>
                    <span class="dot">•</span>
                    <span>${Number(following)} Following</span>
                </div>
            </div>
        </div>
        <div class="profile-actions">
            <button class="ghost-round" id="edit-profile-btn" data-tooltip="Edit profile" aria-label="Edit profile">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.03 7.03 0 0 0-1.62-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.8a.5.5 0 0 0-.49.42l-.36 2.54c-.59.22-1.13.53-1.62.94l-2.39-.96a.5.5 0 0 0-.6.22L2.72 8.48a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94L2.84 14.5a.5.5 0 0 0-.12.64l1.92 3.32c.14.24.43.34.68.22l2.39-.96c.49.41 1.03.72 1.62.94l.36 2.54c.05.24.25.42.49.42h3.8c.24 0 .44-.18.49-.42l.36-2.54c.59-.22 1.13-.53 1.62-.94l2.39.96c.25.12.54.02.68-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.5A3.5 3.5 0 1 1 15.5 12 3.5 3.5 0 0 1 12 15.5z"/></svg>
            </button>
            <button class="ghost-round" id="profile-more-btn" data-tooltip="More options" aria-label="More options">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 10a2 2 0 1 0 2 2 2 2 0 0 0-2-2zm6 0a2 2 0 1 0 2 2 2 2 0 0 0-2-2zm6 0a2 2 0 1 0 2 2 2 2 0 0 0-2-2z"/></svg>
            </button>
        </div>

        <section class="profile-section">
            <div class="section-head"><h2>About</h2></div>
            <div class="profile-info-grid">
                <div class="profile-info-card"><label>Display name</label><strong>${escapeHtml(name)}</strong></div>
                <div class="profile-info-card"><label>Username</label><strong>${escapeHtml(username || "—")}</strong></div>
                <div class="profile-info-card"><label>Email</label><strong>${escapeHtml(email || "—")}</strong></div>
                <div class="profile-info-card"><label>Country</label><strong>${escapeHtml(country || "—")}</strong></div>
                <div class="profile-info-card"><label>Joined</label><strong>${escapeHtml(joined || "—")}</strong></div>
                <div class="profile-info-card"><label>Bio</label><strong>${escapeHtml(bio || "No bio yet")}</strong></div>
            </div>
        </section>

        <section class="profile-section">
            <div class="section-head"><h2>Public Playlists</h2></div>
            ${
                publicPlaylists.length
                    ? `<div class="card-row">${publicPlaylists.map((p) => mediaCard(p, "playlist")).join("")}</div>`
                    : `<div class="profile-empty">No recent activity.</div>`
            }
        </section>
    `;

    $("#edit-profile-btn").addEventListener("click", () => openEditProfile(user));
    $("#profile-display-name").style.cursor = "pointer";
    $("#profile-display-name").addEventListener("click", () => openEditProfile(user));
    $("#profile-avatar-btn").addEventListener("click", () => {
        state.editingPlaylist = null;
        state.pendingCoverFile = null;
        state.pendingAvatarOnly = true;
        $("#avatar-file").click();
    });
    $("#profile-more-btn").addEventListener("click", (e) => {
        showContext(
            `<button data-act="edit-profile">Edit profile</button><button data-act="copy-link">Copy link to profile</button>`,
            e.clientX,
            e.clientY,
            (btn) => {
                if (btn.dataset.act === "edit-profile") openEditProfile(user);
                if (btn.dataset.act === "copy-link") {
                    navigator.clipboard?.writeText(`${location.origin}${location.pathname}#/profile`);
                    toast("Link copied to clipboard.");
                }
                return false;
            },
        );
    });
}

function openEditProfile(user) {
    state.pendingAvatarFile = null;
    const avatar = mediaUrl(user.avatar_url || user.avatar || user.image_url);
    $("#edit-overlay").classList.add("is-open");
    $("#edit-modal").classList.add("edit-profile-modal");
    $("#edit-modal").innerHTML = `
        <h2>Edit profile</h2>
        <form id="edit-profile-form">
            <div class="edit-grid">
                <button type="button" class="edit-profile-avatar" id="edit-avatar-btn">
                    ${
                        avatar
                            ? `<img id="edit-avatar-preview" src="${avatar}" alt="">`
                            : `<img id="edit-avatar-preview" class="hidden" alt=""><svg viewBox="0 0 24 24" width="48" height="48" fill="#7f7f7f"><path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5z"/></svg>`
                    }
                    <span class="choose-photo">
                        <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
                        Choose photo
                    </span>
                </button>
                <div>
                    <div class="field">
                        <label>Name</label>
                        <input name="display_name" value="${escapeHtml(user.display_name || "")}" required />
                    </div>
                    <div class="field">
                        <label>Bio</label>
                        <textarea name="bio" rows="4" maxlength="300">${escapeHtml(user.bio || "")}</textarea>
                    </div>
                </div>
            </div>
            <div class="form-error" id="edit-profile-error"></div>
            <button class="btn-green" type="submit">Save</button>
        </form>
    `;
    $("#edit-avatar-btn").addEventListener("click", () => {
        state.pendingAvatarOnly = false;
        $("#avatar-file").click();
    });
    $("#edit-profile-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const errorBox = $("#edit-profile-error");
        errorBox.textContent = "";
        try {
            let avatarUrl = user.avatar_url || user.avatar || user.image_url || "";
            if (state.pendingAvatarFile) {
                const uploaded = await api.uploadAvatar(state.pendingAvatarFile);
                avatarUrl = uploadPath(uploaded) || avatarUrl;
            }
            const payload = {
                display_name: e.target.display_name.value.trim(),
                bio: e.target.bio.value.trim(),
            };
            if (avatarUrl) payload.avatar_url = avatarUrl;
            const updated = await api.updateProfile(payload);
            const nextUser = {
                ...user,
                ...pickUser(updated),
                ...payload,
                avatar_url: avatarUrl || user.avatar_url,
            };
            auth.user = nextUser;
            localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
            state.pendingAvatarFile = null;
            $("#edit-overlay").classList.remove("is-open");
            $("#edit-modal").classList.remove("edit-profile-modal");
            toast("Profile updated.");
            renderHeader();
            await renderProfile();
        } catch (err) {
            errorBox.textContent = err.message || "Could not update profile.";
        }
    });
}

async function renderRoute() {
    setRouteFromHash();
    const { view, id } = state.route;
    try {
        if (view === "home") await renderHome();
        else if (view === "profile") await renderProfile();
        else if (view === "playlist") await renderPlaylist(id);
        else if (view === "artist") await renderArtist(id);
        else if (view === "album") await renderAlbum(id);
        else if (view === "track") await renderTrack(id);
        renderLibrary();
        updateDetailPlayButton();
    } catch (err) {
        const message = err instanceof ApiError ? err.message : "Could not load this page.";
        $("#main-view").innerHTML = `<div class="p-8">${escapeHtml(message)}</div>`;
    }
}

function updateDetailPlayButton() {
    const btn = $("[data-play-detail]");
    if (!btn || !state.detail?.tracks?.length) return;
    const current = player.current();
    const playing =
        current &&
        !document.getElementById("audio").paused &&
        state.detail.tracks.some((t) => t.id === current.id);
    btn.innerHTML = playing ? pauseIcon() : playIcon();
}

export async function initApp() {
    await auth.restore();
    renderHeader();
    bindSidebar();
    bindHeaderSearch();
    bindMainClicks();
    player.init();
    player.on(updateDetailPlayButton);

    $("#logo-btn").addEventListener("click", () => go("/"));
    $("#home-btn").addEventListener("click", () => go("/"));
    $("#cover-file").addEventListener("change", onCoverFileChange);
    $("#avatar-file").addEventListener("change", onAvatarFileChange);
    $("#edit-overlay").addEventListener("click", (e) => {
        if (e.target.id === "edit-overlay") {
            $("#edit-overlay").classList.remove("is-open");
            $("#edit-modal").classList.remove("edit-profile-modal");
        }
    });
    document.addEventListener("click", (e) => {
        if (e.target.closest(".search-wrap")) return;
        closeMenus();
    });
    $("#search-dropdown").addEventListener("click", (e) => e.stopPropagation());
    $(".search-wrap")?.addEventListener("mousedown", (e) => e.stopPropagation());
    $("#ctx-menu").addEventListener("click", (e) => e.stopPropagation());
    $("#sort-menu").addEventListener("click", (e) => e.stopPropagation());
    $("#view-menu").addEventListener("click", (e) => e.stopPropagation());
    $("#user-menu").addEventListener("click", (e) => e.stopPropagation());
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            closeAuth();
            $("#edit-overlay").classList.remove("is-open");
            $("#edit-modal").classList.remove("edit-profile-modal");
            closeMenus();
        }
        if (e.key === " " && !["INPUT", "TEXTAREA"].includes(e.target.tagName)) {
            e.preventDefault();
            player.toggle();
        }
    });

    window.addEventListener("hashchange", renderRoute);
    await loadLibrary();
    await renderRoute();
}
