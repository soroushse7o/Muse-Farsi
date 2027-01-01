// Shared UI primitives and Jalali/number helpers, extracted from App.tsx
// (roadmap phase E2: gradual split without behavior change).
import { useEffect, useRef, type ReactNode } from "react";
import { Leaf, X } from "lucide-react";

let NUMERALS: "fa" | "latin" = "fa";
export function setNumerals(v: "fa" | "latin") { NUMERALS = v; }
export function num(v: number | string): string {
  const s = String(v);
  return NUMERALS === "fa" ? s.replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)] ?? d) : s;
}
export function jalali(ts: number): string {
  return num(new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric", month: "long", year: "numeric" }).format(new Date(ts)));
}
export function jalaliShort(ts: number): string {
  return num(new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric", month: "numeric", year: "numeric" }).format(new Date(ts)));
}
// Jalaali <-> Gregorian conversion (standard arithmetic calendar algorithm).
export function jalCal(jy: number) {
  const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  let leapJ = -14, jp = breaks[0] ?? -61, jump = 0;
  for (let i = 1; i < breaks.length; i++) {
    const jm = breaks[i] ?? 0; jump = jm - jp;
    if (jy < jm) break;
    leapJ += Math.floor(jump / 33) * 8 + Math.floor((jump % 33) / 4); jp = jm;
  }
  let n = jy - jp;
  leapJ += Math.floor(n / 33) * 8 + Math.floor(((n % 33) + 3) / 4);
  if (jump % 33 === 4 && jump - n === 4) leapJ += 1;
  const leapG = Math.floor((jy + 621) / 4) - Math.floor(((Math.floor((jy + 621) / 100) + 1) * 3) / 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + Math.floor((jump + 4) / 33) * 33;
  let leap = ((n + 1) % 33 - 1) % 4;
  if (leap === -1) leap = 4;
  return { leap, gy: jy + 621, march };
}
function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - Math.floor(jm / 7) * (jm - 7) + jd - 1;
}
function g2d(gy: number, gm: number, gd: number): number {
  let d = Math.floor(((gy + Math.floor((gm - 8) / 6) + 100100) * 1461) / 4)
    + Math.floor((153 * ((gm + 9) % 12) + 2) / 5) + gd - 34840408;
  d = d - Math.floor((Math.floor((gy + 100100 + Math.floor((gm - 8) / 6)) / 100) * 3) / 4) + 752;
  return d;
}
function d2g(jdn: number) {
  let j = 4 * jdn + 139361631;
  j += Math.floor((Math.floor((4 * jdn + 183187720) / 146097) * 3) / 4) * 4 - 3908;
  const i = Math.floor(((j % 1461) / 4) * 5) + 308;
  const gd = Math.floor((i % 153) / 5) + 1;
  const gm = (Math.floor(i / 153) % 12) + 1;
  const gy = Math.floor(j / 1461) - 100100 + Math.floor((8 - gm) / 6);
  return { gy, gm, gd };
}
export function jalaliToIso(jy: number, jm: number, jd: number): string {
  const { gy, gm, gd } = d2g(j2d(jy, jm, jd));
  return `${gy}-${String(gm).padStart(2, "0")}-${String(gd).padStart(2, "0")}`;
}
export const JALALI_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
export function currentJalaliYear(): number {
  const parts = new Intl.DateTimeFormat("en-u-ca-persian", { year: "numeric" }).format(new Date());
  return parseInt(parts.replace(/[^0-9]/g, ""), 10) || 1405;
}

export function Btn(props: { children: ReactNode; onClick?: () => void; primary?: boolean; danger?: boolean; label?: string; disabled?: boolean; className?: string; expanded?: boolean }) {
  return (
    <button type="button" aria-label={props.label} aria-expanded={props.expanded} disabled={props.disabled} onClick={props.onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ${props.className ?? ""}`}
      style={props.primary
        ? { background: "var(--accent)", color: "var(--on-accent)" }
        : props.danger
          ? { background: "transparent", color: "#dc2626", border: "1px solid var(--border)" }
          : { background: "var(--surface2)", color: "var(--text)", border: "1px solid var(--border)" }}>
      {props.children}
    </button>
  );
}
export function Chip(props: { children: ReactNode; active?: boolean; onClick?: () => void; label?: string }) {
  return (
    <button type="button" aria-label={props.label} onClick={props.onClick}
      className="rounded-full px-3 py-1.5 text-sm whitespace-nowrap"
      style={props.active
        ? { background: "var(--accent)", color: "var(--on-accent)" }
        : { background: "var(--surface)", color: "var(--dim)", border: "1px solid var(--border)" }}>
      {props.children}
    </button>
  );
}
export function Modal(props: { title: string; onClose: () => void; children: ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const box = boxRef.current;
    const focusables = () => Array.from(box?.querySelectorAll<HTMLElement>("button, input, textarea, select, a[href], summary") ?? []).filter((el) => !el.hasAttribute("disabled"));
    focusables()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); props.onClose(); }
      if (e.key === "Tab") {
        const list = focusables(); if (!list.length) return;
        const first = list[0]; const last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); prev?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 pb-24 sm:p-4" style={{ background: "rgba(0,0,0,.45)" }} role="dialog" aria-modal="true" aria-label={props.title}>
      <div ref={boxRef} className="w-full max-w-lg max-h-[78dvh] overflow-y-auto rounded-3xl p-5" style={{ background: "var(--surface)" }}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">{props.title}</h2>
          <button type="button" aria-label="بستن" onClick={props.onClose} className="p-2 rounded-full" style={{ background: "var(--surface2)" }}><X size={20} /></button>
        </div>
        {props.children}
      </div>
    </div>
  );
}
export function Field(props: { label: string; children: ReactNode }) {
  return (
    <label className="block mb-3">
      <span className="block text-sm font-medium mb-1.5">{props.label}</span>
      {props.children}
    </label>
  );
}
export function Empty(props: { text: string; hint?: string }) {
  return (
    <div className="text-center py-12 px-4">
      <Leaf className="mx-auto mb-3" size={36} style={{ color: "var(--accent)" }} />
      <p className="font-medium">{props.text}</p>
      {props.hint && <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>{props.hint}</p>}
    </div>
  );
}
