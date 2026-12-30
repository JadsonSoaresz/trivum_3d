import Link from "next/link";
import { ImpressoraForm } from "@/componentes/impressora-form";
import { Modal } from "@/componentes/formulario";
import { Cor, Dados, Selo, Status, Titulo, Vazio } from "@/componentes/ui";
import { dinheiro, gramas, numero } from "@/lib/formato";
import { STATUS_IMPRESSORA } from "@/lib/rotulos";
import { HORAS_MES } from "@/lib/servicos/impressoras";
import { pagina } from "@/lib/sessao";
export const metadata = { title: "Impressoras" };
export default async function Impressoras() {
  const { ler } = await pagina();
  const is = await ler((tx) => tx.q(
    `select i.id, i.nome, i.marca, i.modelo, i.status, i.minutos_totais, ${HORAS_MES} as minutos_mes, k.depreciacao_hora + k.manutencao_hora as hora, b.diametro, b.material as bico_material, b.minutos as bico_minutos,
       concat_ws(' ', m.tipo, m.cor) as filamento, m.cor_hex, c.peso_atual_g, (select count(*)::int from plano_situacao p where p.impressora_id = i.id and p.vencido) as vencidos
     from impressora i join impressora_custo k on k.impressora_id = i.id left join bico b on b.impressora_id = i.id and b.removido_em is null left join carretel c on c.id = i.carretel_id left join material m on m.id = c.material_id
     where i.arquivado_em is null order by i.nome`));
  const novo = <Modal botao="Nova impressora" classeBotao="botao" titulo="Nova impressora"><ImpressoraForm /></Modal>;
  return (
    <><Titulo acoes={is.length > 0 && novo}>Impressoras</Titulo>
      {!is.length ? <Vazio acao={novo}>Cadastre sua impressora para calcular o custo por hora e montar a fila.</Vazio> :
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{is.map((i) => (
          <Link key={i.id} href={`/impressoras/${i.id}`} className="cartao block hover:border-marca"><div className="mb-3 flex items-start justify-between gap-2"><div className="min-w-0"><h2 className="truncate">{i.nome}</h2><p className="text-sm text-suave">{i.marca} {i.modelo}</p></div><Status de={STATUS_IMPRESSORA} valor={i.status} /></div>
            <Dados itens={[["Horas no mês", `${numero(i.minutos_mes / 60)} h`], ["Horas no total", `${numero(i.minutos_totais / 60)} h`], ["Bico", i.diametro && `${numero(i.diametro, 2)} mm ${i.bico_material}, ${numero(i.bico_minutos / 60)} h`], ["Filamento", i.cor_hex && <span key="f"><Cor hex={i.cor_hex} tamanho={15} /> {i.filamento}, {gramas(i.peso_atual_g)}</span>], ["Custo por hora", dinheiro(i.hora)]]} />
            {i.vencidos > 0 && <p className="mt-3"><Selo tom="ambar">Manutenção vencida: {i.vencidos} {i.vencidos === 1 ? "item" : "itens"}</Selo></p>}</Link>))}</div>}
    </>
  );
}
