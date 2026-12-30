import { ErroNegocio, exigir } from "./erros";
import { lerNumero, lerTempo } from "./formato";

/** Lê e valida campos de formulário; toda entrada de ação do servidor passa por aqui. */
export class Campos {
  constructor(private fd: FormData) {}

  texto(nome: string, rotulo?: string, max = 500): string {
    const v = String(this.fd.get(nome) ?? "").trim();
    if (rotulo && !v) throw new ErroNegocio(`Preencha: ${rotulo}.`);
    exigir(v.length <= max, `${rotulo ?? "Texto"}: use no máximo ${max} caracteres.`);
    return v;
  }
  /** Sem cortar espaços: eles podem fazer parte da senha. */
  senha(nome: string) {
    return String(this.fd.get(nome) ?? "");
  }
  textoOuNulo(nome: string, max = 2000) {
    return this.texto(nome, undefined, max) || null;
  }
  numero(nome: string, rotulo: string, o: { min?: number; max?: number; padrao?: number; inteiro?: boolean } = {}): number {
    const s = this.texto(nome);
    if (!s && o.padrao !== undefined) return o.padrao;
    const v = lerNumero(s);
    exigir(Number.isFinite(v), `${rotulo}: informe um número.`);
    this.faixa(v, rotulo, o);
    exigir(!o.inteiro || Number.isInteger(v), `${rotulo}: use um número inteiro.`);
    return v;
  }
  inteiro(nome: string, rotulo: string, o: { min?: number; max?: number; padrao?: number } = {}) {
    return this.numero(nome, rotulo, { max: 1_000_000, ...o, inteiro: true });
  }
  inteiroOuNulo(nome: string, rotulo: string, o: { min?: number; max?: number } = {}) {
    return this.texto(nome) ? this.inteiro(nome, rotulo, o) : null;
  }
  numeroOuNulo(nome: string, rotulo: string, o: { min?: number; max?: number } = {}) {
    return this.texto(nome) ? this.numero(nome, rotulo, o) : null;
  }
  /** Em centavos. */
  dinheiro(nome: string, rotulo: string, o: { min?: number; padrao?: number } = {}): number {
    const s = this.texto(nome);
    if (!s && o.padrao !== undefined) return o.padrao;
    const v = Math.round(lerNumero(s) * 100);
    exigir(Number.isFinite(v), `${rotulo}: informe um valor em reais.`);
    exigir(v >= (o.min ?? 0), `${rotulo}: informe um valor maior${o.min ? " que zero" : " ou igual a zero"}.`);
    exigir(v <= 1_000_000_000, `${rotulo}: valor alto demais.`);
    return v;
  }
  /** Em minutos. */
  tempo(nome: string, rotulo: string, o: { min?: number; padrao?: number } = {}): number {
    const s = this.texto(nome);
    if (!s && o.padrao !== undefined) return o.padrao;
    const v = lerTempo(s);
    exigir(Number.isFinite(v), `${rotulo}: use, por exemplo, 3h30 ou 45min.`);
    this.faixa(v, rotulo, { max: 600_000, ...o });
    return v;
  }
  data(nome: string, rotulo: string): string {
    const v = this.texto(nome, rotulo);
    exigir(/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)), `${rotulo}: data inválida.`);
    return v;
  }
  dataOuNulo(nome: string, rotulo: string) {
    return this.texto(nome) ? this.data(nome, rotulo) : null;
  }
  opcao<T extends string>(nome: string, rotulo: string, opcoes: readonly T[]): T {
    const v = this.texto(nome) as T;
    exigir(opcoes.includes(v), `${rotulo}: escolha uma opção.`);
    return v;
  }
  id(nome: string, rotulo = "Registro"): string {
    const v = this.texto(nome);
    exigir(/^[0-9a-f-]{36}$/i.test(v), `${rotulo}: escolha uma opção.`);
    return v;
  }
  idOuNulo(nome: string) {
    return this.texto(nome) ? this.id(nome) : null;
  }
  marcado(nome: string) {
    return this.fd.get(nome) != null;
  }
  json<T>(nome: string): T {
    try {
      return JSON.parse(String(this.fd.get(nome)));
    } catch {
      throw new ErroNegocio("Não foi possível ler os dados enviados. Recarregue a página.");
    }
  }
  private faixa(v: number, rotulo: string, o: { min?: number; max?: number }) {
    const min = o.min ?? 0;
    exigir(v >= min, `${rotulo}: o mínimo é ${min.toLocaleString("pt-BR")}.`);
    exigir(o.max === undefined || v <= o.max, `${rotulo}: o máximo é ${o.max?.toLocaleString("pt-BR")}.`);
  }
}

export const ehId = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
