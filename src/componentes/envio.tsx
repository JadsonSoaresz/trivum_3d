"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { avisar } from "./formulario";

type Enviado = { id: string; nome: string };
/** Envia o arquivo direto ao servidor, com progresso; aguenta até 200 MB. */
export function Envio({ finalidade, pedidoId, aceita, texto, varios, aoEnviar }: {
  finalidade: "pedido" | "foto" | "logo"; pedidoId?: string; aceita: string; texto: string; varios?: boolean; aoEnviar?: (a: Enviado) => void;
}) {
  const [pct, setPct] = useState<number | null>(null);
  const [erro, setErro] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const enviar = (f: File) => new Promise<Enviado>((ok, falha) => {
    if (f.size > 200 * 1024 * 1024) return falha(new Error(`${f.name} passa de 200 MB.`));
    const x = new XMLHttpRequest();
    x.open("POST", `/api/arquivos?${new URLSearchParams({ finalidade, nome: f.name, pedido: pedidoId ?? "" })}`);
    x.upload.onprogress = (e) => e.lengthComputable && setPct(Math.round((e.loaded / e.total) * 100));
    x.onload = () => { try { const r = JSON.parse(x.responseText); if (x.status < 300) ok(r); else falha(new Error(r.erro)); } catch { falha(new Error("O envio falhou. Tente de novo.")); } };
    x.onerror = () => falha(new Error("A conexão caiu durante o envio. Tente de novo."));
    x.send(f);
  });
  return (
    <div>
      <input ref={ref} type="file" className="sr-only" tabIndex={-1} aria-hidden accept={aceita} multiple={varios} onChange={async (e) => {
        const fs = [...(e.target.files ?? [])];
        setErro("");
        try {
          for (const f of fs) { setPct(0); const a = await enviar(f); aoEnviar?.(a); }
          if (!aoEnviar && fs.length) { avisar(fs.length > 1 ? `${fs.length} arquivos enviados.` : "Arquivo enviado."); router.refresh(); }
        } catch (err) { setErro((err as Error).message); }
        setPct(null);
        if (ref.current) ref.current.value = "";
      }} />
      <button type="button" className="botao-claro" disabled={pct !== null} onClick={() => ref.current?.click()}><Upload size={17} />{pct === null ? texto : `Enviando ${pct}%`}</button>
      {erro && <p role="alert" className="mt-2 text-sm text-vermelho">{erro}</p>}
    </div>
  );
}
