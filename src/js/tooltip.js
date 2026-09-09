export function initTooltips() {
    const tip = document.getElementById("tooltip");
    if (!tip) return;

    let hideTimer;

    const hide = () => {
        tip.classList.remove("is-visible");
    };

    const show = (target) => {
        if (target.id === "avatar-btn" && document.getElementById("user-menu")?.classList.contains("is-open")) {
            return;
        }
        const text = target.getAttribute("data-tooltip");
        if (!text) return;
        tip.textContent = text;
        tip.classList.add("is-visible");
        const rect = target.getBoundingClientRect();
        const tipRect = tip.getBoundingClientRect();
        let left = rect.left + rect.width / 2 - tipRect.width / 2;
        left = Math.max(8, Math.min(left, window.innerWidth - tipRect.width - 8));
        const forceBelow = target.getAttribute("data-tooltip-side") === "below";
        const placeAbove = !forceBelow && rect.top > 48;
        const top = placeAbove ? rect.top - tipRect.height - 10 : rect.bottom + 8;
        tip.style.left = `${left}px`;
        tip.style.top = `${top}px`;
        tip.classList.toggle("tooltip--below", !placeAbove);
    };

    document.addEventListener("mouseover", (event) => {
        const target = event.target.closest("[data-tooltip]");
        if (!target) return;
        clearTimeout(hideTimer);
        show(target);
    });

    document.addEventListener("mouseout", (event) => {
        const target = event.target.closest("[data-tooltip]");
        if (!target || target.contains(event.relatedTarget)) return;
        hideTimer = setTimeout(hide, 80);
    });

    document.addEventListener("scroll", hide, true);
}
