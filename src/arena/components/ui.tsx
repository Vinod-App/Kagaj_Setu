"use client";
/* ══════════════════════════════════════════════════════════════
   UI primitives — glass cards, magnetic/ripple buttons, charts,
   count-up, reveal-on-scroll, modal, accordion, toasts.
   ══════════════════════════════════════════════════════════════ */
import {
  createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
  type CSSProperties, type ReactNode,
} from "react";
import {
  Building2, Landmark, Receipt, Factory, Store, Scale, Home, Banknote, FileStack, FileText,
  ScrollText, MapPin, Type, TrendingUp, ArrowLeftRight, ShieldX, Copy, FileBadge, NotebookPen,
  Hash, Calculator, BadgeCheck, UserCheck, House, Lock, Briefcase, ClipboardCheck, CalendarCheck,
  Grid2x2, PenLine, Handshake, Timer, Wallet, Users, Inbox, Gauge, ShieldCheck, CheckCircle2,
  AlertTriangle, Info, X, Sun, Moon, ChevronDown, ArrowRight, Play, Search, Menu, Sparkles,
  Upload, Plus, Undo2, Redo2, Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight,
  AlignJustify, Save, History, FileDown, FileEdit, ListPlus, Trash2, Layers,
  Maximize2, ExternalLink, LogOut,
  Target, Eye, EyeOff, Monitor, Globe, BookOpen, Leaf, Package, Truck,
  Heart, Ship, Map, Utensils,
} from "lucide-react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";

/* ── Icon registry ──────────────────────────────────────────── */
const ICONS: Record<string, typeof Building2> = {
  building: Building2, landmark: Landmark, receipt: Receipt, factory: Factory, store: Store,
  scale: Scale, home: Home, bank: Banknote, "file-stack": FileStack, "file-text": FileText,
  scroll: ScrollText, "map-pin": MapPin, type: Type, "trending-up": TrendingUp,
  "arrow-left-right": ArrowLeftRight, "shield-x": ShieldX, copy: Copy, "file-badge": FileBadge,
  notebook: NotebookPen, hash: Hash, calculator: Calculator, badge: BadgeCheck,
  "user-check": UserCheck, house: House, lock: Lock, briefcase: Briefcase,
  "clipboard-check": ClipboardCheck, "calendar-check": CalendarCheck, grid: Grid2x2,
  pen: PenLine, handshake: Handshake, timer: Timer, wallet: Wallet, users: Users, inbox: Inbox,
  gauge: Gauge, "shield-check": ShieldCheck, sun: Sun, moon: Moon, close: X, search: Search,
  menu: Menu, sparkles: Sparkles, check: CheckCircle2, warn: AlertTriangle, info: Info,
  play: Play, arrow: ArrowRight, chevron: ChevronDown,
  upload: Upload, plus: Plus, undo: Undo2, redo: Redo2, bold: Bold, italic: Italic,
  underline: Underline, "align-left": AlignLeft, "align-center": AlignCenter,
  "align-right": AlignRight, "align-justify": AlignJustify, save: Save, history: History,
  "file-down": FileDown, "file-edit": FileEdit, "list-plus": ListPlus, trash: Trash2, layers: Layers,
  expand: Maximize2, external: ExternalLink, logout: LogOut,
  target: Target, eye: Eye, "eye-off": EyeOff, monitor: Monitor, globe: Globe,
  book: BookOpen, leaf: Leaf, package: Package, truck: Truck,
  heart: Heart, ship: Ship, map: Map, utensils: Utensils,
};
export function Icon({ n, className, sw = 1.7 }: { n: string; className?: string; sw?: number }) {
  const C = ICONS[n] ?? FileText;
  return <C className={className} strokeWidth={sw} aria-hidden />;
}

/* ── Ambient layered background ─────────────────────────────── */
export function Ambient({ intensity = 1 }: { intensity?: number }) {
  return (
    <div className="ambient" aria-hidden>
      <div className="grid-lines" />
      <div
        className="orb anim-drift"
        style={{ width: 620 * intensity, height: 620 * intensity, top: -200, left: "-8%", background: "radial-gradient(circle at 30% 30%, rgba(47,91,255,.75), transparent 65%)" }}
      />
      <div
        className="orb anim-drift"
        style={{ width: 540 * intensity, height: 540 * intensity, top: 180, right: "-10%", background: "radial-gradient(circle at 50% 50%, rgba(124,58,237,.6), transparent 66%)", animationDelay: "-8s" }}
      />
      <div
        className="orb anim-drift"
        style={{ width: 480 * intensity, height: 480 * intensity, bottom: -160, left: "32%", background: "radial-gradient(circle at 50% 50%, rgba(6,182,212,.5), transparent 68%)", animationDelay: "-16s" }}
      />
      <div
        className="orb anim-drift"
        style={{ width: 300, height: 300, top: "58%", left: "6%", background: "radial-gradient(circle at 50% 50%, rgba(220,20,60,.35), transparent 70%)", animationDelay: "-4s" }}
      />
    </div>
  );
}

/* ── Ripple + magnetic button ───────────────────────────────── */
type BtnProps = {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "outline" | "crimson" | "soft";
  size?: "sm" | "md" | "lg";
  className?: string;
  style?: CSSProperties;
  icon?: string;
  iconRight?: string;
  magnetic?: boolean;
  type?: "button" | "submit";
  disabled?: boolean;
  href?: string;
};

export function Btn({
  children, onClick, variant = "primary", size = "md", className, style, icon, iconRight,
  magnetic = true, type = "button", disabled, href,
}: BtnProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [dots, setDots] = useState<{ id: number; x: number; y: number; s: number }[]>([]);

  const ripple = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const s = Math.max(r.width, r.height) * 0.5;
    const id = Date.now() + Math.random();
    setDots((d) => [...d, { id, x: e.clientX - r.left - s / 2, y: e.clientY - r.top - s / 2, s }]);
    window.setTimeout(() => setDots((d) => d.filter((x) => x.id !== id)), 700);
  };
  const move = (e: React.MouseEvent) => {
    if (!magnetic || !ref.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left - r.width / 2) / r.width;
    const y = (e.clientY - r.top - r.height / 2) / r.height;
    ref.current.style.transform = `translate(${x * 7}px, ${y * 5}px)`;
  };
  const leave = () => { if (ref.current) ref.current.style.transform = ""; };

  const base =
    "ripple-host group relative inline-flex items-center justify-center gap-2 rounded-full font-display font-semibold tracking-tight transition-all duration-300 will-change-transform disabled:opacity-50 disabled:pointer-events-none";
  const sizes = { sm: "px-4 py-2 text-[13px]", md: "px-5 py-2.5 text-sm", lg: "px-7 py-3.5 text-[15px]" }[size];
  const variants = {
    primary: "grad-fill text-white shadow-[0_14px_34px_-14px_var(--shadow-a)] hover:shadow-[0_22px_48px_-16px_var(--shadow-a)] hover:brightness-110",
    crimson: "bg-[var(--crimson)] text-white shadow-[0_14px_34px_-14px_rgba(220,20,60,.6)] hover:brightness-110",
    outline: "glass-soft !rounded-full text-[var(--ink)] hover:border-[color-mix(in_srgb,var(--brand)_45%,var(--line))] hover:text-[var(--ink)]",
    ghost: "text-[var(--ink-soft)] hover:bg-[var(--panel)] dark:text-[var(--ink-soft)] hover:text-[var(--ink)]",
    soft: "bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)] border border-[color-mix(in_srgb,var(--brand)_25%,transparent)] hover:bg-[color-mix(in_srgb,var(--brand)_20%,transparent)]",
  }[variant];

  const inner = (
    <>
      {icon && <Icon n={icon} className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} />}
      <span className="relative z-10 whitespace-nowrap">{children}</span>
      {iconRight && (
        <Icon n={iconRight} className={cn("relative z-10 h-4 w-4 transition-transform duration-300 group-hover:translate-x-1", size === "sm" && "h-3.5 w-3.5")} />
      )}
      {dots.map((d) => (
        <span key={d.id} className="ripple-dot" style={{ left: d.x, top: d.y, width: d.s, height: d.s }} />
      ))}
      <span className="pointer-events-none absolute inset-0 rounded-full opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background: "radial-gradient(120% 120% at 50% 0%, rgba(255,255,255,.22), transparent 60%)" }} />
    </>
  );

  const cls = cn(base, sizes, variants, className);
  if (href) {
    return <a href={href} className={cls} style={style}>{inner}</a>;
  }
  return (
    <button ref={ref} type={type} disabled={disabled} className={cls} style={style}
      onClick={(e) => { ripple(e); onClick?.(); }}
      onMouseMove={move} onMouseLeave={leave}>{inner}</button>
  );
}

/* ── Glass surfaces ─────────────────────────────────────────── */
export function Card({ children, className, grad, hover, style }: {
  children: ReactNode; className?: string; grad?: boolean; hover?: boolean; style?: CSSProperties;
}) {
  return (
    <div style={style} className={cn(grad ? "grad-border" : "glass", hover && "hover-lift", className)}>
      {children}
    </div>
  );
}

export function Badge({ children, tone = "brand", className }: { children: ReactNode; tone?: "brand" | "free" | "paid" | "ok" | "warn" | "risk" | "admin" | "muted"; className?: string }) {
  const map = {
    brand: "bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-fg)] border-[color-mix(in_srgb,var(--brand)_30%,transparent)]",
    free: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success-fg)] border-[color-mix(in_srgb,var(--success)_32%,transparent)]",
    paid: "bg-[color-mix(in_srgb,var(--warn)_15%,transparent)] text-[var(--warn-fg)] border-[color-mix(in_srgb,var(--warn)_32%,transparent)]",
    ok: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success-fg)] border-[color-mix(in_srgb,var(--success)_32%,transparent)]",
    warn: "bg-[color-mix(in_srgb,var(--warn)_15%,transparent)] text-[var(--warn-fg)] border-[color-mix(in_srgb,var(--warn)_32%,transparent)]",
    risk: "bg-[color-mix(in_srgb,var(--crimson)_14%,transparent)] text-[var(--crimson-fg)] border-[color-mix(in_srgb,var(--crimson)_30%,transparent)]",
    admin: "bg-[color-mix(in_srgb,var(--admin)_16%,transparent)] text-[var(--admin-fg)] border-[color-mix(in_srgb,var(--admin)_32%,transparent)]",
    muted: "bg-[color-mix(in_srgb,var(--ks-muted)_12%,transparent)] text-[var(--ks-muted)] border-[var(--line)]",
  }[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-display text-[10.5px] font-bold uppercase tracking-[0.12em]", map, className)}>
      {children}
    </span>
  );
}

/* ── Section heading ────────────────────────────────────────── */
export function SectionHead({ eyebrow, title, sub, align = "left", className, as: Heading = "h2" }: {
  eyebrow?: string; title: ReactNode; sub?: ReactNode; align?: "left" | "center"; className?: string; as?: "h1" | "h2";
}) {
  return (
    <div className={cn("max-w-3xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && (
        <Reveal>
          <div className={cn("mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--ks-muted)] backdrop-blur", align === "center" && "mx-auto")}>
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)] anim-pulse-ring" />
            {eyebrow}
          </div>
        </Reveal>
      )}
      <Reveal d={60}>
        <Heading className="text-[clamp(1.75rem,4vw,2.75rem)] font-extrabold leading-[1.08] text-[var(--ink)]">{title}</Heading>
      </Reveal>
      {sub && <Reveal d={120}><p className="mt-4 text-[15px] leading-relaxed text-[var(--ks-muted)]">{sub}</p></Reveal>}
    </div>
  );
}

/* ── Scroll reveal ──────────────────────────────────────────── */
export function Reveal({ children, d = 0, className, y }: { children: ReactNode; d?: number; className?: string; y?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { el.classList.add("in"); io.disconnect(); } },
      { threshold: 0.08, rootMargin: "0px 0px -60px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={cn("reveal", className)} style={{ ["--d" as string]: `${d}ms`, transform: y ? `translateY(${y}px)` : undefined }}>
      {children}
    </div>
  );
}

/* ── Count-up ───────────────────────────────────────────────── */
export function CountUp({ to, decimals = 0, dur = 1700, prefix = "", suffix = "", className }: {
  to: number; decimals?: number; dur?: number; prefix?: string; suffix?: string; className?: string;
}) {
  const [v, setV] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(to); return; }
      const t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        setV(to * eased);
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [to, dur]);
  const out = v.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return <span ref={ref} className={className}>{prefix}{out}{suffix}</span>;
}

/* ── Progress ring ──────────────────────────────────────────── */
export function Ring({ pct, size = 72, stroke = 7, color = "var(--brand)", label, sub, track = "color-mix(in srgb, var(--ks-muted) 20%, transparent)" }: {
  pct: number; size?: number; stroke?: number; color?: string; label?: ReactNode; sub?: ReactNode; track?: string;
}) {
  /* NaN/∞ (e.g. still-loading callers) renders as 0% instead of a broken SVG */
  const safePct = Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0;
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (n: number) => {
        const p = Math.min(1, (n - t0) / 1200);
        setShown(safePct * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [safePct]);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div ref={ref} className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * shown) / 100}
          style={{ transition: "stroke-dashoffset .1s linear", filter: `drop-shadow(0 0 6px ${color})` }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span className="font-display text-[15px] font-extrabold text-[var(--ink)]">{label ?? `${Math.round(shown)}%`}</span>
        {sub && <span className="mt-1 text-[10px] font-medium text-[var(--ks-muted)]">{sub}</span>}
      </div>
    </div>
  );
}

/* ── Sparkline ──────────────────────────────────────────────── */
export function Spark({ data, w = 108, h = 34, color = "var(--brand)", fill = true }: {
  data: number[]; w?: number; h?: number; color?: string; fill?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const max = Math.max(...data), min = Math.min(...data);
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - 3 - ((v - min) / Math.max(1, max - min)) * (h - 8);
    return [x, y] as const;
  });
  const d = pts.map((p, i) => (i === 0 ? `M${p[0]},${p[1]}` : `L${p[0]},${p[1]}`)).join(" ");
  const len = w * 2.2;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={`sp${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {fill && <path d={`${d} L${w},${h} L0,${h} Z`} fill={`url(#sp${id})`} />}
      <path d={d} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={len} style={{ animation: "draw 1.6s cubic-bezier(.22,1,.36,1) both", ["--len" as string]: len }} />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.6" fill={color} />
    </svg>
  );
}

/* ── Area chart (animated draw + hover crosshair) ───────────── */
export function AreaChart({ data, labels, color = "var(--brand)", color2 = "var(--brand-3)", h = 220, unit = "" }: {
  data: number[]; labels: string[]; color?: string; color2?: string; h?: number; unit?: string;
}) {
  const w = 640;
  const id = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...data) * 1.18;
  const pts = data.map((v, i) => [ (i / (data.length - 1)) * w, h - 26 - (v / max) * (h - 50) ] as const);
  const line = pts.map((p, i) => {
    if (i === 0) return `M${p[0]},${p[1]}`;
    const prev = pts[i - 1];
    const cx = (prev[0] + p[0]) / 2;
    return `C${cx},${prev[1]} ${cx},${p[1]} ${p[0]},${p[1]}`;
  }).join(" ");
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: h }} preserveAspectRatio="none"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * w;
          setHover(Math.max(0, Math.min(data.length - 1, Math.round((x / w) * (data.length - 1)))));
        }}>
        <defs>
          <linearGradient id={`ar${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.42" />
            <stop offset="60%" stopColor={color2} stopOpacity="0.12" />
            <stop offset="100%" stopColor={color2} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((i) => (
          <line key={i} x1="0" x2={w} y1={20 + (i * (h - 50)) / 3} y2={20 + (i * (h - 50)) / 3}
            stroke="var(--line)" strokeWidth="1" strokeDasharray="3 6" />
        ))}
        <path d={`${line} L${w},${h - 26} L0,${h - 26} Z`} fill={`url(#ar${id})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round"
          strokeDasharray={w * 2.4} style={{ animation: "draw 1.9s cubic-bezier(.22,1,.36,1) both", ["--len" as string]: w * 2.4 }} />
        {hover !== null && (
          <g>
            <line x1={pts[hover][0]} x2={pts[hover][0]} y1={14} y2={h - 26} stroke={color} strokeWidth="1" strokeDasharray="4 4" opacity=".6" />
            <circle cx={pts[hover][0]} cy={pts[hover][1]} r="5" fill={color} stroke="var(--bg)" strokeWidth="2.5" />
          </g>
        )}
      </svg>
      <div className="mt-1 flex justify-between px-1 text-[10px] font-medium text-[var(--ks-muted)]">
        {labels.map((l, i) => (
          <span key={l + i} className={cn("transition-colors", hover === i && "text-[var(--brand-fg)] font-bold")}>{l}</span>
        ))}
      </div>
      {hover !== null && (
        <div className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 rounded-lg border border-[var(--line)] bg-[var(--panel-solid)] px-2.5 py-1 text-[11px] font-semibold shadow-lg"
          style={{ left: `${(pts[hover][0] / w) * 100}%` }}>
          {labels[hover]} · <span className="text-[var(--brand-fg)]">{data[hover]}{unit}</span>
        </div>
      )}
    </div>
  );
}

/* ── Bar chart ──────────────────────────────────────────────── */
export function BarChart({ data, labels, color = "var(--brand-2)", h = 190 }: {
  data: number[]; labels: string[]; color?: string; h?: number;
}) {
  const max = Math.max(...data);
  const [vis, setVis] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVis(true); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el); return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className="flex items-end gap-2" style={{ height: h }}>
      {data.map((v, i) => (
        <div key={i} className="group relative flex h-full flex-1 flex-col justify-end gap-2">
          <div className="absolute -top-1 left-1/2 -translate-x-1/2 rounded-md border border-[var(--line)] bg-[var(--panel-solid)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--ink)] opacity-0 transition-opacity group-hover:opacity-100">
            {v}
          </div>
          <div className="w-full rounded-t-[6px] transition-all duration-700 ease-out"
            style={{
              height: vis ? `${(v / max) * 100}%` : "0%",
              transitionDelay: `${i * 55}ms`,
              background: `linear-gradient(180deg, ${color}, color-mix(in srgb, ${color} 25%, transparent))`,
              boxShadow: `0 -6px 18px -8px ${color}`,
            }} />
          <span className="truncate text-center text-[9.5px] font-medium text-[var(--ks-muted)]">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

/* ── Donut chart ────────────────────────────────────────────── */
export function Donut({ data, size = 170 }: { data: { l: string; v: number; c: string }[]; size?: number }) {
  const [vis, setVis] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVis(true); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el); return () => io.disconnect();
  }, []);
  const total = data.reduce((s, d) => s + (Number.isFinite(d.v) ? d.v : 0), 0);
  const r = size / 2 - 16;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div ref={ref} className="flex flex-wrap items-center gap-5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="color-mix(in srgb, var(--ks-muted) 16%, transparent)" strokeWidth="14" />
          {data.map((d, i) => {
            /* all-zero / empty data must not divide by zero → NaN dash offsets */
            const frac = total > 0 ? ((Number.isFinite(d.v) ? d.v : 0) / total) * (vis ? 1 : 0) : 0;
            const off = total > 0 ? (acc / total) * c : 0;
            acc += d.v;
            return (
              <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={d.c} strokeWidth="14"
                strokeLinecap="butt" strokeDasharray={`${frac * c} ${c}`} strokeDashoffset={-off}
                style={{ transition: `stroke-dasharray 1s cubic-bezier(.22,1,.36,1) ${i * 130}ms` }} />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-2xl font-extrabold text-[var(--ink)]">{total}%</span>
          <span className="text-[10px] uppercase tracking-widest text-[var(--ks-muted)]">total</span>
        </div>
      </div>
      <ul className="flex-1 space-y-2 min-w-[140px]">
        {data.map((d) => (
          <li key={d.l} className="group flex items-center gap-2 text-[12.5px]">
            <span className="h-2.5 w-2.5 rounded-full transition-transform group-hover:scale-125" style={{ background: d.c }} />
            <span className="flex-1 text-[var(--ink-soft)]">{d.l}</span>
            <span className="font-display font-bold text-[var(--ink)]">{d.v}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Meter / quota bar ──────────────────────────────────────── */
export function Meter({ pct, color = "var(--brand)", label, right, className }: { pct: number; color?: string; label?: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={className}>
      {(label || right) && (
        <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
          <span className="font-medium text-[var(--ks-muted)]">{label}</span>
          <span className="font-display font-bold text-[var(--ink)]">{right}</span>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ks-muted)_18%,transparent)]">
        <div className="h-full rounded-full transition-[width] duration-1000 ease-out"
          style={{ width: `${Math.min(100, pct)}%`, background: `linear-gradient(90deg, ${color}, color-mix(in srgb, ${color} 55%, var(--brand-3)))`, boxShadow: `0 0 12px -2px ${color}` }} />
      </div>
    </div>
  );
}

/* ── Accordion ──────────────────────────────────────────────── */
export function Accordion({ items, defaultOpen = 0 }: { items: { q: ReactNode; a: ReactNode }[]; defaultOpen?: number }) {
  const [open, setOpen] = useState<number | null>(defaultOpen);
  return (
    <div className="space-y-3">
      {items.map((it, i) => {
        const isOpen = open === i;
        return (
          <div key={i} className={cn("glass overflow-hidden transition-colors", isOpen && "border-[color-mix(in_srgb,var(--brand)_35%,var(--line))]")}>
            <button onClick={() => setOpen(isOpen ? null : i)} aria-expanded={isOpen}
              className="flex w-full items-center gap-4 px-5 py-4 text-left">
              <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-[11px] font-bold transition-all duration-300",
                isOpen ? "grad-fill text-white border-transparent" : "border-[var(--line)] text-[var(--ks-muted)]")}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="flex-1 font-display text-[14.5px] font-semibold text-[var(--ink)]">{it.q}</span>
              <Icon n="chevron" className={cn("h-4 w-4 shrink-0 text-[var(--ks-muted)] transition-transform duration-400", isOpen && "rotate-180 text-[var(--brand-fg)]")} />
            </button>
            <div className="grid transition-[grid-template-rows] duration-400 ease-out" style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}>
              <div className="overflow-hidden">
                <p className="px-5 pb-5 pl-16 text-[13.5px] leading-relaxed text-[var(--ks-muted)]">{it.a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ── Tabs ───────────────────────────────────────────────────── */
export function Tabs({ items, active, onChange, size = "md" }: {
  items: { id: string; label: ReactNode; icon?: string; count?: number }[]; active: string;
  onChange: (id: string) => void; size?: "sm" | "md";
}) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {items.map((it) => {
        const on = it.id === active;
        return (
          <button key={it.id} onClick={() => onChange(it.id)}
            className={cn("group relative shrink-0 rounded-full border px-4 font-display font-semibold transition-all duration-300",
              size === "sm" ? "py-1.5 text-[12px]" : "py-2.5 text-[13px]",
              on ? "grad-fill border-transparent text-white shadow-[0_12px_28px_-14px_var(--shadow-a)]"
                : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)] hover:border-[color-mix(in_srgb,var(--brand)_35%,var(--line))]")}>
            <span className="flex items-center gap-2">
              {it.icon && <Icon n={it.icon} className="h-3.5 w-3.5" />}
              {it.label}
              {it.count !== undefined && (
                <span className={cn("rounded-full px-1.5 py-0.5 text-[10px]", on ? "bg-white/25" : "bg-[color-mix(in_srgb,var(--ks-muted)_18%,transparent)]")}>{it.count}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ── Modal ──────────────────────────────────────────────────── */
export function Modal({ open, onClose, children, wide, title, sub }: {
  open: boolean; onClose: () => void; children: ReactNode; wide?: boolean; title?: ReactNode; sub?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", on);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", on); document.body.style.overflow = ""; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <div className="absolute inset-0 cursor-pointer bg-[rgba(4,7,18,.66)] backdrop-blur-sm anim-fade" onClick={onClose} />
      <div className={cn("relative z-10 max-h-[92vh] w-full overflow-y-auto thin-scroll rounded-t-3xl sm:rounded-3xl anim-sheet",
        "grad-border", wide ? "sm:max-w-4xl" : "sm:max-w-lg")}
        style={{ background: "linear-gradient(160deg, var(--panel-solid), color-mix(in srgb, var(--panel-solid) 82%, var(--bg)))" }}>
        <div className="sticky top-0 z-20 flex items-start gap-4 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--panel-solid)_88%,transparent)] px-5 py-4 backdrop-blur-xl sm:px-6">
          <div className="flex-1">
            {title && <h3 className="font-display text-[17px] font-extrabold text-[var(--ink)]">{title}</h3>}
            {sub && <p className="mt-0.5 text-[12.5px] text-[var(--ks-muted)]">{sub}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-full border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:bg-[var(--panel)] hover:text-[var(--ink)]">
            <Icon n="close" className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-5 sm:px-6">{children}</div>
      </div>
    </div>
  );
}

/* ── Toasts ─────────────────────────────────────────────────── */
export function Toasts() {
  const { toasts, dismiss } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-24 right-4 z-[120] flex w-[min(92vw,360px)] flex-col gap-2 sm:bottom-6">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto glass flex items-start gap-3 rounded-2xl px-4 py-3 anim-sheet">
          <span className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
            t.kind === "ok" && "bg-[color-mix(in_srgb,var(--success)_18%,transparent)] text-[var(--success-fg)]",
            t.kind === "warn" && "bg-[color-mix(in_srgb,var(--crimson)_18%,transparent)] text-[var(--crimson-fg)]",
            t.kind === "info" && "bg-[color-mix(in_srgb,var(--brand)_18%,transparent)] text-[var(--brand-fg)]")}>
            <Icon n={t.kind === "ok" ? "check" : t.kind === "warn" ? "warn" : "info"} className="h-3.5 w-3.5" sw={2.2} />
          </span>
          <p className="flex-1 text-[13px] leading-snug text-[var(--ink-soft)]">{t.msg}</p>
          <button onClick={() => dismiss(t.id)} className="text-[var(--ks-muted)] hover:text-[var(--ink)]" aria-label="Dismiss"><Icon n="close" className="h-3.5 w-3.5" /></button>
        </div>
      ))}
    </div>
  );
}

/* ── Field (input / select) ─────────────────────────────────── */
export function Field({ label, hint, children, className, required }: {
  label?: ReactNode; hint?: ReactNode; children: ReactNode; className?: string; required?: boolean;
}) {
  return (
    <label className={cn("block", className)}>
      {label && (
        <span className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
          {label}{required && <span className="text-[var(--crimson-fg)]">*</span>}
        </span>
      )}
      {children}
      {hint && <span className="mt-1 block text-[11px] text-[var(--ks-muted)]">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "w-full rounded-xl border border-[var(--line)] bg-[var(--field)] px-3.5 py-2.5 text-[13.5px] text-[var(--ink)] placeholder:text-[color-mix(in_srgb,var(--ks-muted)_75%,transparent)] outline-none transition-all duration-200 focus:border-[color-mix(in_srgb,var(--brand)_55%,var(--line))] focus:ring-4 focus:ring-[color-mix(in_srgb,var(--brand)_14%,transparent)]";

/* ── Theme + language toggles ───────────────────────────────── */
export function ThemeToggle({ compact }: { compact?: boolean }) {
  const { theme, toggleTheme } = useApp();
  return (
    <button onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
      className={cn("group relative flex items-center justify-center rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--ink-soft)] transition-all duration-300 hover:border-[color-mix(in_srgb,var(--brand)_40%,var(--line))] hover:text-[var(--brand-fg)]",
        compact ? "h-8 w-8" : "h-9 w-9")}>
      <span className="sun-moon">
        <i className="ic-sun"><Icon n="sun" className="h-[18px] w-[18px]" /></i>
        <i className="ic-moon"><Icon n="moon" className="h-[18px] w-[18px]" /></i>
      </span>
    </button>
  );
}

export function LangToggle() {
  const { lang, setLang } = useApp();
  return (
    <div className="relative flex h-9 items-center rounded-full border border-[var(--line)] bg-[var(--panel)] p-0.5 text-[12px] font-bold" role="group" aria-label="Language">
      <span className="absolute top-0.5 bottom-0.5 rounded-full grad-fill transition-all duration-400 ease-out"
        style={{ left: lang === "en" ? 2 : "50%", width: "calc(50% - 2px)" }} />
      {(["en", "ne"] as const).map((l) => (
        <button key={l} onClick={() => setLang(l)}
          className={cn("relative z-10 w-9 rounded-full font-display transition-colors duration-300",
            lang === l ? "text-white" : "text-[var(--ks-muted)] hover:text-[var(--ink)]")}>
          {l === "en" ? "EN" : "ने"}
        </button>
      ))}
    </div>
  );
}

/* ── Skeleton ───────────────────────────────────────────────── */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-lg", className)} />;
}

/* ── Stat pill / small helpers ──────────────────────────────── */
export function Divider({ className }: { className?: string }) {
  return <div className={cn("hair", className)} />;
}

export function useToast() {
  const { toast } = useApp();
  return toast;
}

export function useMediaQuery(q: string) {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(q);
    setM(mq.matches);
    const on = () => setM(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

export function useParallax(strength = 14) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    const on = (e: MouseEvent) => {
      const x = (e.clientX / window.innerWidth - 0.5) * strength;
      const y = (e.clientY / window.innerHeight - 0.5) * strength;
      setPos({ x, y });
    };
    window.addEventListener("mousemove", on);
    return () => window.removeEventListener("mousemove", on);
  }, [strength]);
  return pos;
}

/* ── Stepper ────────────────────────────────────────────────── */
export function Stepper({ steps, current, onJump }: { steps: ReactNode[]; current: number; onJump?: (i: number) => void }) {
  return (
    <ol className="flex items-center gap-1">
      {steps.map((s, i) => {
        const done = i < current, on = i === current;
        return (
          <li key={i} className="flex flex-1 items-center gap-1">
            <button onClick={() => onJump?.(i)} disabled={!onJump}
              className={cn("flex shrink-0 items-center gap-2 rounded-full border px-2.5 py-1.5 text-[11.5px] font-semibold transition-all duration-300",
                on && "grad-fill border-transparent text-white shadow-[0_10px_24px_-12px_var(--shadow-a)]",
                done && "border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success-fg)]",
                !on && !done && "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)]",
                onJump && "cursor-pointer")}>
              <span className={cn("flex h-4 w-4 items-center justify-center rounded-full text-[9px]",
                on ? "bg-white/25" : done ? "bg-[color-mix(in_srgb,var(--success)_25%,transparent)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_20%,transparent)]")}>
                {done ? "✓" : i + 1}
              </span>
              <span className="hidden sm:inline">{s}</span>
            </button>
            {i < steps.length - 1 && (
              <span className={cn("h-px flex-1 transition-colors duration-500", done ? "bg-[var(--success)]" : "bg-[var(--line)]")} />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/* ── Table wrapper ──────────────────────────────────────────── */
export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto thin-scroll">
      <table className="w-full min-w-[560px] border-collapse text-left">
        <thead>
          <tr className="border-b border-[var(--line)]">
            {head.map((h, i) => (
              <th key={i} className="px-4 py-3 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[var(--ks-muted)]">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function useNow(interval = 1000) {
  const [n, setN] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setN(new Date()), interval);
    return () => window.clearInterval(id);
  }, [interval]);
  return n;
}

export function useCtxMemo<T>(v: T): T { return useMemo(() => v, [v]); }
export function useCb<A extends unknown[]>(fn: (...a: A) => void, deps: unknown[]) {
  return useCallback(fn, deps);  
}
export const Ctx = createContext;
export const useCtx = useContext;
