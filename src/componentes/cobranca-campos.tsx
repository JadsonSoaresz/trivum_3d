"use client";
import { useState } from "react";
import { campoDinheiro, dinheiro, hojeISO, lerNumero, somarDias } from "@/lib/formato";
import { Campo, Decimal, Grade } from "./ui";
/** Sinal, parcelas e vencimento, com o resumo do que será cobrado. */
export function CobrancaCampos({ total, vencimento }: { total: number; vencimento?: string }) {
  const [sinal, setSinal] = useState(campoDinheiro(Math.round(total / 2)));
  const [mexeu, setMexeu] = useState(false);
  const [parcelas, setParcelas] = useState("1");
  const texto = mexeu ? sinal : campoDinheiro(Math.round(total / 2));
  const s = Math.round((lerNumero(texto) || 0) * 100), n = Math.max(1, Number(parcelas) || 1), resto = total - s;
  return (
    <Grade>
      <Decimal rotulo="Sinal, em reais" name="sinal" value={texto} onChange={(e) => { setSinal(e.target.value); setMexeu(true); }} dica="Use 0 se não houver sinal." />
      <Campo rotulo="Parcelas do restante" name="parcelas" type="number" min={1} max={24} value={parcelas} onChange={(e) => setParcelas(e.target.value)} />
      <Campo rotulo="Vencimento do restante" name="vencimento" type="date" required defaultValue={vencimento ?? somarDias(hojeISO(), 7)} classe="sm:col-span-2"
        dica={resto < 0 ? "O sinal está maior que o total." : `${s > 0 ? `${dinheiro(s)} hoje` : "Sem sinal"}${resto > 0 ? ` e ${n > 1 ? `${n} parcelas de ${dinheiro(resto / n)}` : dinheiro(resto)}` : ""}.`} />
    </Grade>
  );
}
