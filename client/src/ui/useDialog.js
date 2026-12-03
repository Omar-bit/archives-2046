// Shared modal behaviour: release pointer lock, focus the first control, trap Tab inside,
// and route extra keys (e.g. 1/2/3, Escape) to the caller.
import { useEffect, useRef } from "react";

export function useDialog(open, onKey) {
  const ref = useRef(null);
  const keyRef = useRef(onKey);
  keyRef.current = onKey;

  useEffect(() => {
    if (!open) return;
    document.exitPointerLock?.();
    const prev = document.activeElement;
    const focusables = () => [...(ref.current?.querySelectorAll("button:not([disabled]), a[href], input, textarea") || [])];
    setTimeout(() => focusables()[0]?.focus(), 0);

    const key = (e) => {
      if (e.key === "Tab") {
        const f = focusables();
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        else if (!ref.current.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        return;
      }
      keyRef.current?.(e);
    };
    // small delay so the key press that opened the dialog doesn't also act inside it
    const id = setTimeout(() => window.addEventListener("keydown", key), 150);
    return () => { clearTimeout(id); window.removeEventListener("keydown", key); prev?.focus?.(); };
  }, [open]);

  return ref;
}
