export function toast(message, type = "success") {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.className = `toast toast--${type} is-visible`;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => el.classList.remove("is-visible"), 2800);
}
