"use client";
import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

export default function Deadline({ at, compact }: { at?: string | null; compact?: boolean }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!at || now === null) return null;
  const left = Math.max(0, Math.floor((new Date(at).getTime() - now) / 1000));
  const d = Math.floor(left / 86400), h = Math.floor(left / 3600) % 24, m = Math.floor(left / 60) % 60;
  const remaining = d ? `${d}d ${h}h left` : h ? `${h}h ${m}m left` : `${m}m ${left % 60}s left`;
  const when = new Date(at).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <div className={`deadline ${left === 0 ? "deadline-over" : left < 3600 ? "deadline-soon" : ""} ${compact ? "deadline-compact" : ""}`}>
      <Clock size={compact ? 12 : 18}/><span><strong>{left === 0 ? "Deadline passed" : `Due ${when}`}</strong>{left > 0 && <small>{remaining}</small>}</span>
    </div>
  );
}
