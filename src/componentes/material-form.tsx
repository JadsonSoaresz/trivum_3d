import { acaoCarretel, acaoMaterial } from "@/acoes/estoque";
import { hojeISO } from "@/lib/formato";
import { TIPOS_FILAMENTO } from "@/lib/rotulos";
import { Formulario } from "./formulario";
import { Campo, Decimal, Grade, Marcar, Selecao } from "./ui";
const CamposCarretel = () => <>
  <Decimal rotulo="Filamento no carretel" sufixo="g" name="peso" required defaultValue={1000} /><Decimal rotulo="Preço pago por carretel" sufixo="R$" name="preco" required placeholder="100,00" />
  <Decimal rotulo="Peso do carretel vazio" sufixo="g" name="tara" defaultValue={200} dica="Descontado quando você pesar." /><Campo rotulo="Quantos carretéis iguais" name="quantidade" type="number" min={1} max={100} defaultValue={1} />
  <Campo rotulo="Comprado em" name="comprado" type="date" required defaultValue={hojeISO()} /><Campo rotulo="Lote" name="lote" />
  <div className="sm:col-span-2"><Marcar name="despesa" defaultChecked dica="A compra entra no caixa do mês.">Lançar a compra no financeiro</Marcar></div></>;
export const CarretelForm = ({ material }: { material: string }) => <Formulario acao={acaoCarretel} ocultos={{ material }} botao="Cadastrar carretel"><Grade><CamposCarretel /></Grade></Formulario>;
export function MaterialForm({ m, aoCriar, botao = "Salvar material" }: { m?: any; aoCriar?: () => void; botao?: string }) {
  return <Formulario acao={acaoMaterial} ocultos={{ id: m?.id }} botao={botao} aoConcluir={aoCriar}><Grade>
    <Selecao rotulo="Material" name="tipo" defaultValue={m?.tipo ?? "PLA"} opcoes={TIPOS_FILAMENTO.map((t) => [t, t])} /><Campo rotulo="Marca" name="marca" defaultValue={m?.marca} />
    <Campo rotulo="Cor" name="cor" required placeholder="Preto fosco" defaultValue={m?.cor} /><label className="block"><span className="rotulo">Amostra da cor</span><input type="color" name="hex" className="campo h-10 p-1!" defaultValue={m?.cor_hex ?? "#1d1d1f"} /></label>
    <Decimal classe="sm:col-span-2" rotulo="Avisar quando ficar abaixo de" sufixo="g" name="minimo" defaultValue={m?.estoque_minimo_g ?? 300} />{!m && <CamposCarretel />}</Grade></Formulario>;
}
