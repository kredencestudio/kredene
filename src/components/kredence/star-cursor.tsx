import { useEffect, useRef } from "react";

const INTERACTIVE_SELECTOR = 'a, button, [role="button"], label, summary';
const NATIVE_CONTROL_SELECTOR = "iframe, input, textarea, select";

export function StarCursor() {
  const cursorRef = useRef<HTMLDivElement>(null);
  const iconRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (!media.matches) return;

    const root = document.documentElement;
    root.classList.add("has-star-cursor");

    let visible = false;
    let isHovering = false;
    let isPressed = false;
    let isNativeControl = false;
    let lastX = -100;
    let lastY = -100;

    const updateVisual = () => {
      const el = cursorRef.current;
      const icon = iconRef.current;
      if (!el || !icon) return;
      el.style.opacity = visible && !isNativeControl ? "1" : "0";
      el.style.transform = `translate3d(${lastX}px, ${lastY}px, 0) translate(-50%, -50%)`;
      const scale = isPressed ? 0.84 : isHovering ? 1.24 : 1;
      const rot = isHovering ? "18deg" : "0deg";
      icon.style.transform = `scale(${scale}) rotate(${rot})`;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      lastX = e.clientX;
      lastY = e.clientY;
      visible = true;

      const target = e.target as Element | null;
      isNativeControl = Boolean(target?.closest(NATIVE_CONTROL_SELECTOR));
      isHovering = !isNativeControl && Boolean(target?.closest(INTERACTIVE_SELECTOR));
      updateVisual();
    };

    const onPointerDown = () => {
      isPressed = true;
      updateVisual();
    };

    const onPointerUp = () => {
      isPressed = false;
      updateVisual();
    };

    const onMouseLeave = () => {
      visible = false;
      updateVisual();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    document.addEventListener("mouseleave", onMouseLeave);

    return () => {
      root.classList.remove("has-star-cursor");
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("mouseleave", onMouseLeave);
    };
  }, []);

  return (
    <div
      ref={cursorRef}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-[9999] size-10 opacity-0 transition-opacity duration-150 will-change-transform"
    >
      <img
        ref={iconRef}
        src="/images/star-cursor.png"
        alt=""
        draggable={false}
        className="h-full w-full select-none object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)] transition-transform duration-150 ease-out"
      />
    </div>
  );
}
