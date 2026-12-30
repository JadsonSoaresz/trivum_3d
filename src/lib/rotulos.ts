
export type Tom = "neutro" | "azul" | "verde" | "ambar" | "vermelho";
type Rotulos = Record<string, { nome: string; tom: Tom }>;

export const STATUS_ORCAMENTO: Rotulos = {
  rascunho: { nome: "Rascunho", tom: "neutro" },
  enviado: { nome: "Enviado", tom: "azul" },
  aprovado: { nome: "Aprovado", tom: "verde" },
  recusado: { nome: "Recusado", tom: "vermelho" },
  vencido: { nome: "Vencido", tom: "ambar" },
};
export const STATUS_PEDIDO: Rotulos = {
  aprovado: { nome: "Aprovado", tom: "neutro" },
  producao: { nome: "Em produção", tom: "azul" },
  acabamento: { nome: "Acabamento", tom: "azul" },
  conferencia: { nome: "Conferência", tom: "ambar" },
  pronto: { nome: "Pronto", tom: "verde" },
  entregue: { nome: "Entregue", tom: "verde" },
  cancelado: { nome: "Cancelado", tom: "vermelho" },
};
export const FLUXO_PEDIDO = ["aprovado", "producao", "acabamento", "conferencia", "pronto", "entregue"];
export const STATUS_IMPRESSORA: Rotulos = {
  livre: { nome: "Livre", tom: "verde" },
  imprimindo: { nome: "Imprimindo", tom: "azul" },
  pausada: { nome: "Pausada", tom: "ambar" },
  erro: { nome: "Com erro", tom: "vermelho" },
  manutencao: { nome: "Em manutenção", tom: "ambar" },
  desativada: { nome: "Desativada", tom: "neutro" },
};
export const STATUS_TRABALHO: Rotulos = {
  fila: { nome: "Na fila", tom: "neutro" },
  imprimindo: { nome: "Imprimindo", tom: "azul" },
  pausado: { nome: "Pausado", tom: "ambar" },
  concluido: { nome: "Concluído", tom: "verde" },
  falha: { nome: "Falhou", tom: "vermelho" },
  cancelado: { nome: "Cancelado", tom: "neutro" },
};
export const PRIORIDADES = ["Baixa", "Normal", "Alta", "Urgente"];
export const MOTIVOS_FALHA: Record<string, string> = {
  descolou: "Descolou da mesa", entupiu: "Entupiu", faltou_filamento: "Faltou filamento",
  faltou_energia: "Faltou energia", deformou: "Deformou", outro: "Outro",
};
export const FORMAS: Record<string, string> = { pix: "Pix", cartao: "Cartão", dinheiro: "Dinheiro", boleto: "Boleto" };
export const ENTREGAS: Record<string, string> = { retirada: "Retirada", motoboy: "Motoboy", transportadora: "Transportadora" };
/** O segundo valor diz se o gasto já faz parte do custo calculado de cada pedido. */
export const CATEGORIAS_DESPESA: Record<string, boolean> = {
  Aluguel: false, "Internet e telefone": false, "Salários e pró-labore": false, Marketing: false,
  Contabilidade: false, "Software e assinaturas": false, "Ferramentas e equipamentos": false,
  Filamento: true, Energia: true, Manutenção: true, Embalagem: true, Frete: true,
  "Impostos e taxas": true, Outros: false,
};
export const TIPOS_FILAMENTO = ["PLA", "PETG", "ABS", "ASA", "TPU", "Nylon", "PC", "PVA", "Outro"];
