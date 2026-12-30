import "server-only";
import fs from "node:fs";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { caminho } from "./arquivos";
import type { Tx } from "./db";
import { data, dinheiro, documento, telefone } from "./formato";

const e = StyleSheet.create({
  pagina: { padding: 40, paddingBottom: 60, fontSize: 10, fontFamily: "Helvetica", color: "#14212b", lineHeight: 1.4 },
  suave: { color: "#55646e" }, negrito: { fontFamily: "Helvetica-Bold" },
  linha: { flexDirection: "row", borderBottomWidth: 0.7, borderColor: "#dbe2e2", paddingVertical: 7, alignItems: "center" },
  rodape: { position: "absolute", top: 800, left: 40, width: 420, fontSize: 8.5, lineHeight: 1.3, color: "#55646e" },
  numeracao: { position: "absolute", top: 800, right: 40, width: 80, textAlign: "right", fontSize: 8.5, lineHeight: 1.3, color: "#55646e" },
  deitado: { top: 555 },
});
/** A fonte padrão do PDF não tem emoji nem outros alfabetos. */
const t = (s: unknown) => String(s ?? "").normalize("NFC").replace(/[^\n\x20-\x7e\xa0-\xff–—‘’“”•…€]/gu, "");

const imagem = (empresaId: string, id: string, tipo: string) => {
  const arq = caminho(empresaId, id);
  return fs.existsSync(arq) ? { data: fs.readFileSync(arq), format: tipo === "image/png" ? ("png" as const) : ("jpg" as const) } : null;
};

/** ORC-08: documento do cliente. Nenhum custo ou margem é lido aqui. */
export async function pdfOrcamento(tx: Tx, id: string) {
  const o = await tx.um(
    `select o.numero, o.status, o.criado_em, o.enviado_em, o.validade, o.prazo_dias, o.preco_base_centavos, o.preco_final_centavos, o.desconto_pct, o.condicoes, o.observacoes, o.frete_centavos > 0 as com_frete,
       c.nome, c.documento, c.telefone, c.email from orcamento o join cliente c on c.id = o.cliente_id where o.id = $1`, [id]);
  if (!o) return null;
  const emp = (await tx.um("select e.id, e.nome, e.documento, e.telefone, e.email, e.endereco, e.texto_rodape, a.id as logo, a.tipo as logo_tipo from empresa e left join arquivo a on a.id = e.logo_arquivo_id"))!;
  const itens = await tx.q(
    `select i.descricao, i.quantidade, i.preco_centavos, m.tipo, m.cor, a.id as foto, a.tipo as foto_tipo from orcamento_item i join material m on m.id = i.material_id
     left join arquivo a on a.id = i.foto_arquivo_id where i.orcamento_id = $1 order by i.ordem`, [id]);
  const logo = emp.logo && imagem(emp.id, emp.logo, emp.logo_tipo);
  const comFoto = itens.some((i) => i.foto);
  const doc = (
    <Document title={`Orçamento ${o.numero}`} author={t(emp.nome)} language="pt-BR">
      <Page size="A4" style={e.pagina}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 26 }}>
          <View style={{ maxWidth: 300 }}>
            {logo ? <Image src={logo} style={{ maxHeight: 52, maxWidth: 170, objectFit: "contain", objectPosition: "left", marginBottom: 6 }} /> : null}
            <Text style={[e.negrito, { fontSize: 13, lineHeight: 1.2, marginBottom: 3 }]}>{t(emp.nome)}</Text>
            <Text style={e.suave}>{t([emp.documento, telefone(emp.telefone), emp.email].filter(Boolean).join("  •  "))}</Text>
            {emp.endereco ? <Text style={e.suave}>{t(emp.endereco)}</Text> : null}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={[e.negrito, { fontSize: 17, lineHeight: 1.2, marginBottom: 5 }]}>Orçamento {o.numero}</Text>
            <Text style={e.suave}>Emitido em {data(o.enviado_em ?? o.criado_em)}</Text>
            <Text>Válido até {data(o.validade)}</Text>
            {o.status === "rascunho" ? <Text style={{ color: "#b3261e" }}>Rascunho, sem valor de proposta</Text> : null}
          </View>
        </View>
        <Text style={e.suave}>Cliente</Text>
        <Text style={[e.negrito, { fontSize: 11 }]}>{t(o.nome)}</Text>
        <Text style={[e.suave, { marginBottom: 18 }]}>{t([documento(o.documento), telefone(o.telefone), o.email].filter(Boolean).join("  •  "))}</Text>

        <View style={[e.linha, e.suave, { paddingVertical: 4 }]} fixed>
          <Text style={{ flex: 1 }}>Item</Text><Text style={{ width: 50, textAlign: "right" }}>Qtd.</Text><Text style={{ width: 85, textAlign: "right" }}>Unitário</Text><Text style={{ width: 90, textAlign: "right" }}>Total</Text>
        </View>
        {itens.map((i, k) => {
          const foto = i.foto && imagem(emp.id, i.foto, i.foto_tipo);
          return (
            <View key={k} style={e.linha} wrap={false}>
              {comFoto ? <View style={{ width: 58, height: foto ? 48 : 0, marginRight: 10 }}>{foto ? <Image src={foto} style={{ width: 58, height: 48, objectFit: "contain" }} /> : null}</View> : null}
              <View style={{ flex: 1, paddingRight: 8 }}><Text style={e.negrito}>{t(i.descricao)}</Text><Text style={e.suave}>{t(`${i.tipo} ${i.cor}`)}</Text></View>
              <Text style={{ width: 50, textAlign: "right" }}>{i.quantidade}</Text>
              <Text style={{ width: 85, textAlign: "right" }}>{dinheiro(i.preco_centavos / i.quantidade)}</Text>
              <Text style={{ width: 90, textAlign: "right" }}>{dinheiro(i.preco_centavos)}</Text>
            </View>
          );
        })}
        <View style={{ alignSelf: "flex-end", width: 230, marginTop: 12 }} wrap={false}>
          {o.preco_base_centavos !== o.preco_final_centavos ? (
            <>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={e.suave}>Subtotal</Text><Text>{dinheiro(o.preco_base_centavos)}</Text></View>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={e.suave}>Desconto</Text><Text>- {dinheiro(o.preco_base_centavos - o.preco_final_centavos)}</Text></View>
            </>
          ) : null}
          <View style={[e.negrito, { flexDirection: "row", justifyContent: "space-between", fontSize: 14, marginTop: 4 }]}><Text>Total</Text><Text>{dinheiro(o.preco_final_centavos)}</Text></View>
          {o.com_frete ? <Text style={[e.suave, { textAlign: "right" }]}>Frete incluído</Text> : null}
        </View>
        <View style={{ marginTop: 26 }} wrap={false}>
          <Text style={e.negrito}>Prazo de entrega</Text><Text style={{ marginBottom: 10 }}>{o.prazo_dias} dia{o.prazo_dias === 1 ? "" : "s"} corridos após a aprovação</Text>
          {o.condicoes ? <><Text style={e.negrito}>Condições de pagamento</Text><Text style={{ marginBottom: 10 }}>{t(o.condicoes)}</Text></> : null}
          {o.observacoes ? <><Text style={e.negrito}>Observações</Text><Text>{t(o.observacoes)}</Text></> : null}
        </View>
        <Text style={e.rodape} fixed>{t(emp.texto_rodape)}</Text>
        <Text style={e.numeracao} fixed render={({ pageNumber, totalPages }) => `${pageNumber} de ${totalPages}`} />
      </Page>
    </Document>
  );
  return { numero: o.numero as number, pdf: await renderToBuffer(doc) };
}

export type Tabela = { titulo: string; sub?: string; colunas: { nome: string; direita?: boolean; peso?: number }[]; linhas: string[][] };
export const pdfTabela = (tab: Tabela, empresa: string) => {
  const deitado = tab.colunas.length > 5 ? e.deitado : {};
  return renderToBuffer(
  <Document title={t(tab.titulo)} language="pt-BR">
    <Page size="A4" orientation={tab.colunas.length > 5 ? "landscape" : "portrait"} style={[e.pagina, { fontSize: 9 }]}>
      <Text style={[e.negrito, { fontSize: 15, lineHeight: 1.2, marginBottom: 4 }]}>{t(tab.titulo)}</Text>
      <Text style={[e.suave, { marginBottom: 14 }]}>{t([empresa, tab.sub].filter(Boolean).join("  •  "))}</Text>
      <View style={[e.linha, e.suave, { paddingVertical: 4 }]} fixed>{tab.colunas.map((c, i) => <Text key={i} style={{ flex: c.peso ?? 1, textAlign: c.direita ? "right" : "left", paddingRight: 8 }}>{c.nome}</Text>)}</View>
      {tab.linhas.map((l, k) => <View key={k} style={[e.linha, { paddingVertical: 4 }]} wrap={false}>{l.map((v, i) => <Text key={i} style={{ flex: tab.colunas[i].peso ?? 1, textAlign: tab.colunas[i].direita ? "right" : "left", paddingRight: 8 }}>{t(v)}</Text>)}</View>)}
      <Text style={[e.rodape, deitado]} fixed>Trivum 3D</Text>
      <Text style={[e.numeracao, deitado]} fixed render={({ pageNumber, totalPages }) => `${pageNumber} de ${totalPages}`} />
    </Page>
  </Document>);
};
