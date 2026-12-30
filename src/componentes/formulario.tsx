"use client";
import { useRouter } from "next/navigation";
import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import type { Acao, Retorno } from "@/lib/acao";

const Fechar = createContext<(() => void) | null>(null);
export const useFechar = () => useContext(Fechar);

export function avisar(texto: string) {
  window.dispatchEvent(new CustomEvent("aviso", { detail: texto }));
}
export function Avisos() {
  const [texto, setTexto] = useState("");
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const ouvir = (e: Event) => {
      setTexto((e as CustomEvent).detail);
      clearTimeout(t);
      t = setTimeout(() => setTexto(""), 6000);
    };
    window.addEventListener("aviso", ouvir);
    return () => { window.removeEventListener("aviso", ouvir); clearTimeout(t); };
  }, []);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 lg:bottom-6">
      {texto && <p className="max-w-lg rounded-lg bg-tinta px-4 py-2.5 text-white shadow-lg">{texto}</p>}
    </div>
  );
}

type Props = {
  acao: Acao; children?: ReactNode; botao: ReactNode; classeBotao?: string; className?: string; ocultos?: Record<string, string | number | undefined>;
  aoConcluir?: (r: Retorno) => void; limpar?: boolean; ladoBotao?: ReactNode;
};

/** Formulário ligado a uma ação do servidor. Em caso de erro, o que foi digitado continua na tela. */
export function Formulario({ acao, children, botao, classeBotao = "botao", className = "", ocultos = {}, aoConcluir, limpar, ladoBotao }: Props) {
  const ref = useRef<HTMLFormElement>(null);
  const fechar = useFechar();
  const router = useRouter();
  const [dispensado, setDispensado] = useState<Retorno | null>(null);
  // O resultado é tratado aqui, e não em um efeito: ao mudar o status de um registro,
  // o formulário pode sair da tela antes de qualquer efeito rodar.
  const [estado, enviar, enviando] = useActionState(async (anterior: Retorno, fd: FormData) => {
    const r = await acao(anterior, fd);
    if (r?.erro || r?.confirmar) {
      if (r.ir) router.push(r.ir);
      return r;
    }
    if (r?.ok) avisar(r.ok);
    if (limpar) ref.current?.reset();
    if (r) aoConcluir?.(r);
    if (r?.ir) router.push(r.ir);
    if (!r?.valores) fechar?.();
    return r ?? {};
  }, {} as Retorno);

  const mandar = (confirmar: boolean) => {
    const fd = new FormData(ref.current!);
    if (confirmar) fd.set("confirmar", "1");
    startTransition(() => enviar(fd));
  };
  return (
    <form ref={ref} className={className} onSubmit={(e) => { e.preventDefault(); if (!enviando) mandar(false); }}>
      {Object.entries(ocultos).map(([k, v]) => <input key={k} type="hidden" name={k} value={v ?? ""} />)}
      {children}
      {estado.erro && !enviando && <p role="alert" className="mt-3 rounded-md bg-vermelho-claro px-3 py-2 text-sm text-vermelho">{estado.erro}</p>}
      {estado.confirmar && estado !== dispensado && !enviando ? (
        <div role="alert" className="mt-3 rounded-md bg-ambar-claro p-3 text-sm">
          <p>{estado.confirmar}</p>
          <div className="mt-2 flex flex-wrap gap-2"><button type="button" className="botao-claro" onClick={() => mandar(true)}>Continuar assim mesmo</button><button type="button" className="botao-texto" onClick={() => setDispensado(estado)}>Voltar</button></div>
        </div>
      ) : (
        <div className={`flex flex-wrap items-center gap-2 ${children ? "mt-4" : ""}`}>
          <button className={classeBotao} disabled={enviando}>{enviando ? "Aguarde…" : botao}</button>
          {ladoBotao}
        </div>
      )}
    </form>
  );
}

export function Modal({ botao, classeBotao = "botao-claro", titulo, children, rotulo }: {
  botao: ReactNode; classeBotao?: string; titulo: string; children: ReactNode; rotulo?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [aberto, setAberto] = useState(false);
  const id = useId();
  const fechar = useRef(() => ref.current?.close()).current;
  useEffect(() => { if (aberto) ref.current?.showModal(); }, [aberto]);
  return (
    <>
      <button type="button" className={classeBotao} aria-label={rotulo} onClick={() => setAberto(true)}>{botao}</button>
      {aberto && (
        <dialog ref={ref} className="modal" aria-labelledby={id} onClose={(e) => { if (e.target === ref.current) setAberto(false); }}>
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 id={id} className="text-lg">{titulo}</h2>
            <button type="button" className="-m-2 rounded p-2 text-suave hover:bg-fundo" aria-label="Fechar" onClick={fechar}><X size={20} /></button>
          </div>
          <Fechar.Provider value={fechar}>{children}</Fechar.Provider>
        </dialog>
      )}
    </>
  );
}
