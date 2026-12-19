"use client";

import { useEffect, useRef, useState } from "react";
import { Cork9Game, type Gear, type RunResult } from "./engine";

const COLORS = [
  { name: "Lava", value: "#ff4d2e" },
  { name: "Lime", value: "#7ed321" },
  { name: "Ice", value: "#22b8ff" },
  { name: "Grape", value: "#a855f7" },
];

const BEST_KEY = "cork9-best";

type Screen = "menu" | "playing" | "over";

export function Cork9() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [screen, setScreen] = useState<Screen>("menu");
  const [gear, setGear] = useState<Gear>("snowboard");
  const [color, setColor] = useState(COLORS[0].value);
  const [result, setResult] = useState<RunResult | null>(null);
  const [best, setBest] = useState(0);
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    const stored = Number(window.localStorage.getItem(BEST_KEY) ?? 0);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from storage after mount
    if (stored) setBest(stored);
  }, []);

  useEffect(() => {
    if (screen !== "playing" || !canvasRef.current) return;
    const game = new Cork9Game(canvasRef.current, { gear, color }, (r) => {
      setResult(r);
      setBest((b) => {
        const nb = Math.max(b, r.score);
        window.localStorage.setItem(BEST_KEY, String(nb));
        return nb;
      });
      setScreen("over");
    });
    return () => game.destroy();
  }, [screen, gear, color, runId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Enter") return;
      if (screen === "menu" || screen === "over") {
        setRunId((n) => n + 1);
        setScreen("playing");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen]);

  const start = () => {
    setRunId((n) => n + 1);
    setScreen("playing");
  };

  const touch = (code: string) => {
    const send = (type: "keydown" | "keyup") => window.dispatchEvent(new KeyboardEvent(type, { code }));
    return {
      onPointerDown: (e: React.PointerEvent) => {
        e.preventDefault();
        send("keydown");
      },
      onPointerUp: () => send("keyup"),
      onPointerLeave: () => send("keyup"),
      onPointerCancel: () => send("keyup"),
    };
  };

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#2a5fb8] select-none touch-none">
      <canvas ref={canvasRef} className="block" />

      {screen === "playing" && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-between px-4 md:hidden">
          <div className="pointer-events-auto flex gap-2">
            <TouchBtn label="↺" {...touch("ArrowLeft")} />
            <TouchBtn label="↻" {...touch("ArrowRight")} />
            <TouchBtn label="⟲" {...touch("KeyA")} />
            <TouchBtn label="⟳" {...touch("KeyD")} />
          </div>
          <div className="pointer-events-auto flex gap-2">
            <TouchBtn label="✊" {...touch("ArrowDown")} />
            <TouchBtn label="JUMP" wide {...touch("Space")} />
          </div>
        </div>
      )}

      {screen !== "playing" && (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-[#1d4692] via-[#5f9be0] to-[#e4f2ff] p-4">
          <div className="w-full max-w-md rounded-3xl bg-white/90 p-7 text-slate-900 shadow-2xl backdrop-blur">
            <h1 className="text-center text-6xl font-black italic tracking-tight">
              CORK<span className="text-[#ff4d2e]">9</span>
            </h1>
            <p className="mt-1 text-center text-sm font-semibold text-slate-500">
              Endless backcountry tricks. Land the Cork 900.
            </p>

            {screen === "over" && result && (
              <div className="mt-5 rounded-2xl bg-slate-900 p-4 text-center text-white">
                <div className="text-xs font-bold tracking-widest text-slate-400 uppercase">Run over</div>
                <div className="text-4xl font-black">{result.score.toLocaleString("en-US")}</div>
                <div className="mt-1 text-sm text-slate-300">
                  {result.distance} m · best trick: {result.bestTrick || "—"}
                  {result.bestTrickPoints ? ` (+${result.bestTrickPoints})` : ""}
                </div>
                {result.score >= best && result.score > 0 && (
                  <div className="mt-2 font-black text-[#ffd21f]">NEW HIGH SCORE!</div>
                )}
              </div>
            )}

            <div className="mt-6 text-xs font-bold tracking-widest text-slate-500 uppercase">Gear</div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(["snowboard", "ski"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGear(g)}
                  className={`rounded-xl border-2 px-3 py-3 font-bold capitalize transition ${
                    gear === g ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white hover:border-slate-400"
                  }`}
                >
                  {g === "snowboard" ? "🏂 Snowboard" : "⛷️ Ski"}
                </button>
              ))}
            </div>

            <div className="mt-5 text-xs font-bold tracking-widest text-slate-500 uppercase">Jacket</div>
            <div className="mt-2 flex gap-3">
              {COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  aria-label={c.name}
                  title={c.name}
                  onClick={() => setColor(c.value)}
                  className={`size-10 rounded-full border-4 transition ${
                    color === c.value ? "scale-110 border-slate-900" : "border-white"
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={start}
              className="mt-6 w-full rounded-2xl bg-[#ff4d2e] py-4 text-xl font-black text-white shadow-lg transition hover:brightness-110 active:scale-[0.98]"
            >
              {screen === "over" ? "RIDE AGAIN" : "DROP IN"}
            </button>
            <div className="mt-2 text-center text-xs text-slate-500">
              or press Enter · High score: <b>{best.toLocaleString("en-US")}</b>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-slate-700">
              <Key k="Space" v="hold + release = jump" />
              <Key k="← →" v="backflip / frontflip" />
              <Key k="A  D" v="spin" />
              <Key k="↓ / S" v="grab (let go to land)" />
              <Key k="← on snow" v="brake" />
              <Key k="Esc / P" v="pause" />
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Land with your gear flat to the slope. Chain tricks within 3 seconds to build the multiplier. Spin + flip = Cork. One flip with a 900 spin = <b>CORK 9</b>.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function Key({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center gap-2">
      <kbd className="rounded-md bg-slate-200 px-1.5 py-0.5 font-mono text-xs font-bold">{k}</kbd>
      <span className="truncate">{v}</span>
    </div>
  );
}

function TouchBtn({ label, wide, ...rest }: { label: string; wide?: boolean } & React.HTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`${wide ? "w-24" : "w-14"} h-14 rounded-2xl bg-white/30 text-lg font-black text-white backdrop-blur active:bg-white/50`}
      {...rest}
    >
      {label}
    </button>
  );
}
