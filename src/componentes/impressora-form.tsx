import { acaoImpressora } from "@/acoes/impressoras";
import { campoDinheiro } from "@/lib/formato";
import { Formulario } from "./formulario";
import { Campo, Decimal, Grade } from "./ui";
export function ImpressoraForm({ i, ficar, aoCriar, botao = "Salvar impressora" }: { i?: any; ficar?: boolean; aoCriar?: () => void; botao?: string }) {
  return (
    <Formulario acao={acaoImpressora} botao={botao} ocultos={{ id: i?.id, ...(ficar ? { ficar: "1" } : {}) }} aoConcluir={aoCriar}><Grade>
      <Campo classe="sm:col-span-2" rotulo="Nome na oficina" name="nome" required placeholder="P1S da bancada" defaultValue={i?.nome} /><Campo rotulo="Marca" name="marca" defaultValue={i?.marca} /><Campo rotulo="Modelo" name="modelo" defaultValue={i?.modelo} />
      <fieldset className="sm:col-span-2"><legend className="rotulo">Volume de impressão, em mm</legend><div className="grid grid-cols-3 gap-2">{([["x", "Largura", "volume_x"], ["y", "Profundidade", "volume_y"], ["z", "Altura", "volume_z"]] as const).map(([n, r, k]) => <input key={n} className="campo" name={n} type="number" min={1} placeholder={r} aria-label={r} defaultValue={i?.[k] ?? ""} />)}</div></fieldset>
      <Decimal rotulo="Potência média" sufixo="W" name="potencia" defaultValue={i?.potencia_w ?? 150} dica="Consumo médio imprimindo, não o máximo." /><Campo rotulo="Data de compra" name="compra" type="date" defaultValue={i?.data_compra ?? ""} />
      <Decimal rotulo="Valor pago" sufixo="R$" name="valor" defaultValue={campoDinheiro(i?.valor_centavos)} placeholder="3000,00" /><Campo rotulo="Vida útil" sufixo="horas" name="vida" type="number" min={1} defaultValue={i?.vida_util_horas ?? 4000} dica="O valor pago se divide por essas horas." /><Decimal rotulo="Manutenção estimada" sufixo="R$/h" name="manutencao" defaultValue={campoDinheiro(i?.manutencao_hora_centavos ?? 75)} dica="Vale até a máquina somar 200 h aqui; depois entra o gasto real." />
      {!i && <><Campo rotulo="Horas já trabalhadas" name="horas" type="number" min={0} defaultValue={0} /><Decimal rotulo="Bico instalado" sufixo="mm" name="bico" defaultValue="0,4" /><Campo rotulo="Material do bico" name="bicoMaterial" defaultValue="Latão" /></>}
    </Grade></Formulario>
  );
}
