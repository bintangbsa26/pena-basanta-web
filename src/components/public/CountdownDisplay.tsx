"use client";

import React, { useEffect, useState } from "react";

interface CountdownDisplayProps {
  targetIso: string;
  label: string;
}

export function CountdownDisplay({ targetIso, label }: CountdownDisplayProps) {
  const [remaining, setRemaining] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    expired: boolean;
  } | null>(null);

  useEffect(() => {
    const targetMs = new Date(targetIso).getTime();
    if (Number.isNaN(targetMs)) return;

    const update = () => {
      const diff = targetMs - Date.now();
      if (diff <= 0) {
        setRemaining({ days: 0, hours: 0, minutes: 0, seconds: 0, expired: true });
        return;
      }
      const totalSec = Math.floor(diff / 1000);
      setRemaining({
        days: Math.floor(totalSec / 86400),
        hours: Math.floor((totalSec % 86400) / 3600),
        minutes: Math.floor((totalSec % 3600) / 60),
        seconds: totalSec % 60,
        expired: false,
      });
    };

    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [targetIso]);

  if (!remaining) {
    return (
      <div className="mt-5 text-sm" style={{ color: "var(--pb-muted)" }}>
        Menyiapkan hitung mundur jadwal rilis…
      </div>
    );
  }

  if (remaining.expired) {
    return (
      <p className="mt-4 text-sm font-semibold" style={{ color: "var(--pb-accent)" }}>
        {label}: jadwal target telah tiba. Pantau pembaruan dari panitia.
      </p>
    );
  }

  const units = [
    { val: remaining.days, name: "Hari" },
    { val: remaining.hours, name: "Jam" },
    { val: remaining.minutes, name: "Menit" },
    { val: remaining.seconds, name: "Detik" },
  ];

  return (
    <div className="mt-5">
      <p className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
        {label}
      </p>
      <div className="mt-2 grid max-w-sm grid-cols-4 gap-2">
        {units.map((u) => (
          <div
            key={u.name}
            className="rounded border px-2 py-2.5 text-center"
            style={{
              backgroundColor: "var(--pb-surface)",
              borderColor: "var(--pb-border-subtle)",
            }}
          >
            <div className="font-display text-2xl font-bold tabular-nums" style={{ color: "var(--pb-text)" }}>
              {String(u.val).padStart(2, "0")}
            </div>
            <div className="text-xs" style={{ color: "var(--pb-muted)" }}>
              {u.name}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
