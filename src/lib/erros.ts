/** Erro com mensagem pronta para o usuário. */
export class ErroNegocio extends Error {}

/** Pede um "sim" de quem está usando. Como é um erro, nada do que foi feito até ali fica gravado. */
export class PrecisaConfirmar extends Error {}

export function exigir(condicao: unknown, mensagem: string): asserts condicao {
  if (!condicao) throw new ErroNegocio(mensagem);
}
