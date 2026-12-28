"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import WatchBody from "@/components/smartwatch/WatchBody";
import { useAuth } from "@/context/AuthContext";
import { useResumeGenerateTimer } from "@/hooks/useResumeGenerateTimer";
import { useTodaysResumeCount } from "@/hooks/useTodaysResumeCount";
import { isValidAuthUser } from "@/lib/auth-api";
import { formatElapsedHms } from "@/lib/format-elapsed";
import { loadStoredProfile, resolveUserNames } from "@/lib/user-profile";

const POS_STORAGE_KEY = "devora21-smartwatch-pos";
const MIN_STORAGE_KEY = "devora21-smartwatch-minimized";
const WATCH_W = 180;
const WATCH_H = 210;
const MINI_W = 132;
const MINI_H = 44;
const DRAG_THRESHOLD = 4;

type WatchPos = { left: number; top: number };

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function formatTimeLabel(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function clampPos(left: number, top: number, minimized = false): WatchPos {
  if (typeof window === "undefined") return { left, top };
  const maxLeft = Math.max(8, window.innerWidth - (minimized ? MINI_W : WATCH_W) - 8);
  const maxTop = Math.max(8, window.innerHeight - (minimized ? MINI_H : WATCH_H) - 8);
  return {
    left: Math.min(maxLeft, Math.max(8, left)),
    top: Math.min(maxTop, Math.max(8, top)),
  };
}

function defaultPos(): WatchPos {
  if (typeof window === "undefined") return { left: 24, top: 120 };
  return clampPos(24, window.innerHeight - WATCH_H - 32);
}

function readStoredMinimized(): boolean {
  try {
    return localStorage.getItem(MIN_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function readStoredPos(minimized = false): WatchPos {
  if (typeof window === "undefined") return defaultPos();
  try {
    const raw = localStorage.getItem(POS_STORAGE_KEY);
    if (!raw) return defaultPos();
    const parsed = JSON.parse(raw) as Partial<WatchPos>;
    if (typeof parsed.left !== "number" || typeof parsed.top !== "number") return defaultPos();
    return clampPos(parsed.left, parsed.top, minimized);
  } catch {
    return defaultPos();
  }
}

function shortProfileName(fullName: string, firstName: string): string {
  const first = firstName.trim();
  if (first) return first.length > 12 ? `${first.slice(0, 11)}…` : first;
  const trimmed = fullName.trim();
  if (!trimmed) return "You";
  return trimmed.length > 12 ? `${trimmed.slice(0, 11)}…` : trimmed;
}

/**
 * Draggable resume overlay watch: modular smart face (warm), live today count, generate timer.
 */
export default function SmartWatchPanel({ className = "" }: { className?: string }) {
  const { user } = useAuth();
  const { count, loading } = useTodaysResumeCount(true);
  const generateTimer = useResumeGenerateTimer();
  const todayCount = loading && count == null ? null : count ?? 0;

  const [pos, setPos] = useState<WatchPos>(() => defaultPos());
  const [timeLabel, setTimeLabel] = useState(() => formatTimeLabel(new Date()));
  const [dragging, setDragging] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const minimizedRef = useRef(minimized);
  minimizedRef.current = minimized;
  const draggingRef = useRef(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const dragStart = useRef({ x: 0, y: 0 });
  const movedRef = useRef(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef(false);
  const posRef = useRef(pos);
  posRef.current = pos;

  const names =
    user && isValidAuthUser(user)
      ? resolveUserNames(user, loadStoredProfile(user.id))
      : { firstName: "", lastName: "", fullName: "" };
  const profileLabel = shortProfileName(names.fullName, names.firstName);
  const generateDigital = generateTimer.active ? formatElapsedHms(generateTimer.elapsedMs) : null;

  useEffect(() => {
    const storedMinimized = readStoredMinimized();
    setMinimized(storedMinimized);
    setPos(readStoredPos(storedMinimized));
  }, []);

  useEffect(() => {
    if (!restoreFocusRef.current) return;
    restoreFocusRef.current = false;
    toggleRef.current?.focus();
  }, [minimized]);

  useEffect(() => {
    const id = window.setInterval(() => setTimeLabel(formatTimeLabel(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    function onResize() {
      setPos((prev) => clampPos(prev.left, prev.top, minimizedRef.current));
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const persistPos = useCallback((next: WatchPos) => {
    try {
      localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const setMinimizedState = (next: boolean, fromKeyboard: boolean) => {
    restoreFocusRef.current = fromKeyboard;
    minimizedRef.current = next;
    setMinimized(next);
    const clamped = clampPos(posRef.current.left, posRef.current.top, next);
    setPos(clamped);
    persistPos(clamped);
    try {
      localStorage.setItem(MIN_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    movedRef.current = false;
    dragStart.current = { x: e.clientX, y: e.clientY };
    setDragging(true);
    dragOffset.current = {
      x: e.clientX - posRef.current.left,
      y: e.clientY - posRef.current.top,
    };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!draggingRef.current) return;
    if (
      Math.hypot(e.clientX - dragStart.current.x, e.clientY - dragStart.current.y) > DRAG_THRESHOLD
    ) {
      movedRef.current = true;
    }
    if (!movedRef.current) return;
    const next = clampPos(
      e.clientX - dragOffset.current.x,
      e.clientY - dragOffset.current.y,
      minimizedRef.current
    );
    posRef.current = next;
    setPos(next);
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (movedRef.current) {
      persistPos(posRef.current);
    } else if (minimizedRef.current && e.type === "pointerup") {
      setMinimizedState(false, false);
    }
  };

  return (
    <aside
      className={`fixed z-[90] touch-none select-none ${dragging ? "cursor-grabbing" : "cursor-grab"} ${className}`}
      style={{ left: pos.left, top: pos.top }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      role="application"
      aria-roledescription="draggable watch"
      aria-label={`${profileLabel}. Current time ${timeLabel}.${
        generateDigital ? ` Generate time ${generateDigital}.` : ""
      } ${
        todayCount == null ? "Loading" : todayCount
      } resumes made today. Drag to move.`}
      title={minimized ? "Click to expand · Drag to move" : "Drag to move"}
    >
      {minimized ? (
        <button
          ref={toggleRef}
          type="button"
          aria-label="Expand clock"
          aria-expanded={false}
          onClick={(e) => {
            // Pointer clicks are handled on pointer up so dragging stays possible.
            if (e.detail === 0) setMinimizedState(false, true);
          }}
          className={`flex items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[#3b2a1c] via-[#24180f] to-[#140e09] px-3 text-orange-50 shadow-[0_10px_24px_rgba(67,20,7,0.45)] ring-1 ring-orange-500/30 transition hover:ring-orange-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
            dragging ? "cursor-grabbing" : "cursor-pointer"
          }`}
          style={{ width: MINI_W, height: MINI_H }}
        >
          <span className="font-mono text-sm font-semibold tabular-nums">
            {generateDigital ?? timeLabel.slice(0, 5)}
          </span>
          {!generateDigital ? (
            <span className="rounded-full bg-orange-500/25 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-orange-200">
              {todayCount ?? "…"}
            </span>
          ) : null}
          <svg className="h-3.5 w-3.5 shrink-0 text-orange-300" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6" />
          </svg>
        </button>
      ) : (
        <>
          <div className="drop-shadow-[0_24px_40px_rgba(67,20,7,0.45)]">
            <WatchBody
              size="panel"
              variant="warm"
              todayCount={todayCount}
              profileLabel={profileLabel}
              generateDigital={generateDigital}
            />
          </div>
          <button
            ref={toggleRef}
            type="button"
            aria-label="Minimize clock"
            aria-expanded
            title="Minimize clock"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => setMinimizedState(true, e.detail === 0)}
            className="absolute -right-1.5 -top-1.5 z-30 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[#24180f] text-orange-100 shadow-md ring-1 ring-orange-500/40 transition hover:bg-orange-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeWidth={2.5} d="M6 12h12" />
            </svg>
          </button>
        </>
      )}
    </aside>
  );
}
