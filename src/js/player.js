import { VOLUME_KEY } from "./config.js";
import { $, coverOf, formatDuration, mediaUrl } from "./utils.js";

function iconPlay() {
    return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
}

function iconPause() {
    return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`;
}

export const player = {
    audio: null,
    queue: [],
    index: 0,
    shuffle: false,
    repeat: "off",
    listeners: new Set(),

    init() {
        this.audio = document.getElementById("audio");
        const saved = localStorage.getItem(VOLUME_KEY);
        const volume = saved === null ? 0.8 : Number(saved);
        this.audio.volume = Number.isFinite(volume) ? volume : 0.8;
        this.bind();
        this.render();
    },

    bind() {
        const audio = this.audio;
        audio.addEventListener("timeupdate", () => this.updateProgress());
        audio.addEventListener("ended", () => this.onEnded());
        audio.addEventListener("play", () => this.render());
        audio.addEventListener("pause", () => this.render());

        $("#btn-play").addEventListener("click", () => this.toggle());
        $("#btn-next").addEventListener("click", () => this.next());
        $("#btn-prev").addEventListener("click", () => this.prev());
        $("#btn-shuffle").addEventListener("click", () => this.toggleShuffle());
        $("#btn-repeat").addEventListener("click", () => this.cycleRepeat());
        $("#seek").addEventListener("input", (e) => this.seek(Number(e.target.value)));
        $("#volume").addEventListener("input", (e) => this.setVolume(Number(e.target.value)));
        $("#btn-volume").addEventListener("click", () => this.toggleMute());
    },

    current() {
        return this.queue[this.index] || null;
    },

    emit() {
        this.listeners.forEach((fn) => fn(this.snapshot()));
    },

    on(fn) {
        this.listeners.add(fn);
        return () => this.listeners.delete(fn);
    },

    snapshot() {
        return {
            track: this.current(),
            playing: !this.audio.paused,
            shuffle: this.shuffle,
            repeat: this.repeat,
            index: this.index,
        };
    },

    async playQueue(tracks, startIndex = 0) {
        this.queue = tracks.filter((t) => t?.id);
        this.index = Math.max(0, Math.min(startIndex, this.queue.length - 1));
        await this.loadCurrent(true);
    },

    async loadCurrent(autoplay = true) {
        const track = this.current();
        if (!track) return;
        const src = mediaUrl(track.audio_url);
        if (!src) return;
        this.audio.src = src;
        this.audio.currentTime = 0;
        this.render();
        if (autoplay) {
            try {
                await this.audio.play();
            } catch {
                /* browser autoplay rules */
            }
        }
        this.emit();
    },

    async toggle() {
        if (!this.current()) return;
        if (this.audio.paused) await this.audio.play();
        else this.audio.pause();
        this.render();
        this.emit();
    },

    async next() {
        if (!this.queue.length) return;
        if (this.repeat === "one") {
            this.audio.currentTime = 0;
            await this.audio.play();
            return;
        }
        if (this.shuffle && this.queue.length > 1) {
            let nextIndex = this.index;
            while (nextIndex === this.index) {
                nextIndex = Math.floor(Math.random() * this.queue.length);
            }
            this.index = nextIndex;
        } else {
            this.index += 1;
            if (this.index >= this.queue.length) {
                if (this.repeat === "all") this.index = 0;
                else {
                    this.index = this.queue.length - 1;
                    this.audio.pause();
                    this.render();
                    this.emit();
                    return;
                }
            }
        }
        await this.loadCurrent(true);
    },

    async prev() {
        if (!this.queue.length) return;
        if (this.audio.currentTime > 3) {
            this.audio.currentTime = 0;
            return;
        }
        this.index = this.index <= 0 ? (this.repeat === "all" ? this.queue.length - 1 : 0) : this.index - 1;
        await this.loadCurrent(true);
    },

    onEnded() {
        this.next();
    },

    seek(value) {
        if (!this.audio.duration) return;
        this.audio.currentTime = (value / 100) * this.audio.duration;
    },

    setVolume(value) {
        const volume = Math.min(1, Math.max(0, value / 100));
        this.audio.volume = volume;
        this.audio.muted = volume === 0;
        localStorage.setItem(VOLUME_KEY, String(volume));
        this.renderVolume();
    },

    toggleMute() {
        this.audio.muted = !this.audio.muted;
        this.renderVolume();
    },

    toggleShuffle() {
        this.shuffle = !this.shuffle;
        this.render();
        this.emit();
    },

    cycleRepeat() {
        this.repeat = this.repeat === "off" ? "all" : this.repeat === "all" ? "one" : "off";
        this.render();
        this.emit();
    },

    updateProgress() {
        const duration = this.audio.duration || this.current()?.duration || 0;
        const current = this.audio.currentTime || 0;
        const percent = duration ? (current / duration) * 100 : 0;
        const seek = $("#seek");
        seek.value = String(percent);
        seek.style.setProperty("--progress", `${percent}%`);
        $("#time-current").textContent = formatDuration(current);
        $("#time-total").textContent = formatDuration(duration);
    },

    renderVolume() {
        const volume = this.audio.muted ? 0 : this.audio.volume;
        const slider = $("#volume");
        slider.value = String(Math.round(volume * 100));
        slider.style.setProperty("--progress", `${volume * 100}%`);
        $("#btn-volume").setAttribute("data-tooltip", this.audio.muted || volume === 0 ? "Unmute" : "Mute");
        $("#btn-volume").classList.toggle("is-active", volume > 0 && !this.audio.muted);
    },

    render() {
        const track = this.current();
        const playing = !this.audio.paused && Boolean(track);
        const playBtn = $("#btn-play");
        playBtn.innerHTML = playing ? iconPause() : iconPlay();
        playBtn.setAttribute("data-tooltip", playing ? "Pause" : "Play");

        $("#now-title").textContent = track?.title || "Not playing";
        $("#now-artist").textContent = track?.artist_name || "";
        const img = $("#now-cover");
        img.src = coverOf(track || {}, "album");
        img.classList.toggle("opacity-40", !track);

        $("#btn-shuffle").classList.toggle("is-green", this.shuffle);
        $("#btn-shuffle").setAttribute("data-tooltip", this.shuffle ? "Disable shuffle" : "Enable shuffle");

        const repeatBtn = $("#btn-repeat");
        repeatBtn.classList.toggle("is-green", this.repeat !== "off");
        repeatBtn.setAttribute(
            "data-tooltip",
            this.repeat === "off" ? "Enable repeat" : this.repeat === "all" ? "Enable repeat one" : "Disable repeat",
        );
        repeatBtn.classList.toggle("repeat-one", this.repeat === "one");

        this.updateProgress();
        this.renderVolume();
        this.emit();
    },
};
