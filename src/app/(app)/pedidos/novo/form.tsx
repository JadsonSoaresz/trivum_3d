"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { acaoPedidoDireto } from "@/acoes/pedidos";
import { ClienteForm } from "@/componentes/cliente-form";
import { CobrancaCampos } from "@/componentes/cobranca-campos";
import { Formulario, Modal } from "@/componentes/formulario";
import { Campo, Decimal, Grade, Marcar, Selecao, Texto } from "@/componentes/ui";
import { dinheiro, hojeISO, lerNumero, lerTempo, somarDias } from "@/lib/formato";
type Op = [string, string][];
let k = 0;
export function VendaRapida({ clientes, materiais, impressoras, equipe, prazoDias, eu }: { clientes: Op; materiais: Op; impressoras: Op; equipe: Op; prazoDias: number; eu: string }) {
  const temBase = materiais.length > 0 && impressoras.length > 0;
  const novo = () => ({ k: ++k, descricao: "", quantidade: "1", preco: "", imprimir: temBase, materialId: materiais[0]?.[0] ?? "", impressoraId: impressoras[0]?.[0] ?? "", pecasPorMesa: "1", tempo: "", peso: "" });
  const [itens, setItens] = useState(() => [novo()]);
  const [cliente, setCliente] = useState("");
  const mudar = (id: number, m: Partial<ReturnType<typeof novo>>) => setItens((l) => l.map((i) => (i.k === id ? { ...i, ...m } : i)));
  const precoDe = (v: string) => Math.round((lerNumero(v) || 0) * 100), total = itens.reduce((s, i) => s + precoDe(i.preco), 0);
  const dados = itens.map((i) => ({ descricao: i.descricao, quantidade: Number(i.quantidade), imprimir: i.imprimir, materialId: i.materialId, impressoraId: i.impressoraId, pecasPorMesa: Number(i.pecasPorMesa), tempoPecaMin: lerTempo(i.tempo), pesoPecaG: lerNumero(i.peso), precoCentavos: precoDe(i.preco) }));
  return (
    <div className="max-w-3xl space-y-5">
      <section className="cartao flex items-end gap-2"><Selecao classe="flex-1" rotulo="Cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} vazio="Escolha o cliente" opcoes={clientes} /><Modal botao={<><Plus size={17} />Novo</>} titulo="Cadastro rápido"><ClienteForm rapido aoCriar={setCliente} /></Modal></section>
      {itens.map((i, n) => (
        <section key={i.k} className="cartao"><div className="mb-3 flex justify-between"><h2>Item {n + 1}</h2>{itens.length > 1 && <button type="button" className="botao-texto text-vermelho!" onClick={() => setItens((l) => l.filter((x) => x.k !== i.k))}><Trash2 size={15} />Remover</button>}</div>
          <Grade><Campo classe="sm:col-span-2" rotulo="Peça" value={i.descricao} onChange={(e) => mudar(i.k, { descricao: e.target.value })} /><Campo rotulo="Quantidade" type="number" min={1} value={i.quantidade} onChange={(e) => mudar(i.k, { quantidade: e.target.value })} /><Decimal rotulo="Preço do item todo" sufixo="R$" value={i.preco} onChange={(e) => mudar(i.k, { preco: e.target.value })} />
            <div className="sm:col-span-2"><Marcar checked={i.imprimir} disabled={!temBase} onChange={(e) => mudar(i.k, { imprimir: e.target.checked })} dica={temBase ? "Desmarque se a peça já está pronta ou se é um serviço." : "Cadastre uma impressora e um material para mandar itens à fila."}>Precisa ser impresso</Marcar></div>
            {i.imprimir && <><Selecao rotulo="Material e cor" value={i.materialId} onChange={(e) => mudar(i.k, { materialId: e.target.value })} opcoes={materiais} /><Selecao rotulo="Impressora" value={i.impressoraId} onChange={(e) => mudar(i.k, { impressoraId: e.target.value })} opcoes={impressoras} />
              <Campo rotulo="Tempo por peça" placeholder="1h20" value={i.tempo} onChange={(e) => mudar(i.k, { tempo: e.target.value })} /><Decimal rotulo="Peso por peça" sufixo="g" value={i.peso} onChange={(e) => mudar(i.k, { peso: e.target.value })} /><Campo rotulo="Peças por mesa" type="number" min={1} value={i.pecasPorMesa} onChange={(e) => mudar(i.k, { pecasPorMesa: e.target.value })} /></>}</Grade></section>))}
      <button type="button" className="botao-claro w-full" onClick={() => setItens((l) => [...l, novo()])}><Plus size={17} />Incluir outro item</button>
      <section className="cartao"><h2 className="mb-3">Prazo e pagamento</h2>
        <Formulario acao={(a, fd) => { fd.set("itens", JSON.stringify(dados)); return acaoPedidoDireto(a, fd); }} ocultos={{ cliente }} botao={`Criar pedido de ${dinheiro(total)}`}>
          <Grade className="mb-3.5"><Campo rotulo="Entregar até" name="prazo" type="date" min={hojeISO()} defaultValue={somarDias(hojeISO(), prazoDias)} required /><Selecao rotulo="Prioridade" name="prioridade" defaultValue="1" opcoes={[["0", "Baixa"], ["1", "Normal"], ["2", "Alta"], ["3", "Urgente"]]} /><Selecao classe="sm:col-span-2" rotulo="Responsável" name="responsavel" defaultValue={eu} vazio="Ninguém" opcoes={equipe} /></Grade>
          <CobrancaCampos total={total} /><Texto classe="mt-3.5" rotulo="Observações" name="observacoes" />
        </Formulario></section>
    </div>
  );
}
