"use client";

import { useEffect, useRef, useState } from "react";

export type JumpSection = { id: string; label: string };

/** Phone: a row of section names that sticks to the top once you scroll past the chart. */
export function SectionJumpBar({ sections }: { sections: JumpSection[] }) {
  const [active, setActive] = useState(sections[0]?.id ?? "");
  const [stuck, setStuck] = useState(false);
  const stickyRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const ids = sections.map((section) => section.id).join("|");

  useEffect(() => {
    const elements = ids.split("|").map((id) => document.getElementById(id)).filter((el): el is HTMLElement => el !== null);
    if (!elements.length) return;
    const visible = new Map<string, boolean>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) visible.set(entry.target.id, entry.isIntersecting);
      const first = elements.find((el) => visible.get(el.id));
      if (first) setActive(first.id);
    }, { rootMargin: "-140px 0px -55% 0px" });
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [ids]);

  useEffect(() => {
    const sticky = stickyRef.current;
    if (!sticky) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const top = parseFloat(getComputedStyle(sticky).top) || 0;
      const rect = sticky.getBoundingClientRect();
      setStuck(rect.top <= top + 1 && rect.bottom > top);
    };
    const schedule = () => { frame ||= requestAnimationFrame(measure); };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  // Keep the active pill in view when the bar itself overflows sideways.
  useEffect(() => {
    // Scroll only the bar sideways. scrollIntoView here would cancel the
    // page's smooth scroll to the section that was just tapped.
    const bar = barRef.current;
    const pill = bar?.querySelector<HTMLElement>(`[data-jump="${active}"]`);
    if (!bar || !pill) return;
    const left = pill.offsetLeft - 12;
    const right = pill.offsetLeft + pill.offsetWidth + 12 - bar.clientWidth;
    if (bar.scrollLeft > left) bar.scrollTo({ left, behavior: "smooth" });
    else if (bar.scrollLeft < right) bar.scrollTo({ left: right, behavior: "smooth" });
  }, [active]);

  return (
    // iOS 26+ paints the status bar in the color of whatever sticks to the top,
    // and keeps that color after it lets go, for as long as the same element
    // stays visible. So the sticky wrapper is only "visible" while stuck; the
    // bar inside is always shown and looks the same either way.
    <div
      ref={stickyRef}
      data-stuck={stuck || undefined}
      className="sticky z-40 -mx-2"
      style={{ top: "env(safe-area-inset-top)", visibility: stuck ? "visible" : "hidden" }}
    >
      {/* Adding or removing a fixed element makes Safari check the color again right away. */}
      {stuck && <span aria-hidden="true" className="pointer-events-none fixed bottom-0 left-0 h-0 w-0" />}
      <div ref={barRef} className="no-scrollbar visible relative flex gap-2 overflow-x-auto border-b border-border-subtle bg-background px-3 py-2.5">
        {sections.map((section) => {
        const selected = section.id === active;
        return (
          <button
            key={section.id}
            type="button"
            data-jump={section.id}
            aria-current={selected ? "true" : undefined}
            onClick={() => {
              setActive(section.id);
              document.getElementById(section.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${selected ? "bg-accent text-on-accent" : "bg-panel-muted text-accent"}`}
          >
            {section.label}
          </button>
        );
      })}
      </div>
    </div>
  );
}
