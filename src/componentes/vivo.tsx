"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Recarrega os dados a cada minuto enquanto a aba está visível. */
export function Atualizar() {
  const r = useRouter();
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && r.refresh(), 60e3);
    return () => clearInterval(t);
  }, [r]);
  return null;
}

/** Peça crescendo camada por camada, conforme o tempo previsto. */
export function Camadas({ decorrido, total, cor, parado, altura = 56 }: { decorrido: number; total: number; cor: string; parado?: boolean; altura?: number }) {
  const [extra, setExtra] = useState(0);
  useEffect(() => {
    setExtra(0);
    if (parado) return;
    const inicio = Date.now();
    const t = setInterval(() => setExtra((Date.now() - inicio) / 60e3), 15e3);
    return () => clearInterval(t);
  }, [decorrido, parado]);
  const p = Math.min(100, Math.round(((decorrido + extra) / Math.max(total, 0.01)) * 100));
  return (
    <div className="flex items-center gap-2.5">
      <div className="camadas" style={{ height: altura }} role="progressbar" aria-label="Progresso pelo tempo previsto" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100}><i style={{ height: `${p}%`, backgroundColor: cor }} /></div>
      <span className="num text-lg font-semibold">{p}%</span>
    </div>
  );
}
