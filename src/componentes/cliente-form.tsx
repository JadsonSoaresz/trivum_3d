"use client";
import { useState } from "react";
import { acaoCliente, acaoEndereco } from "@/acoes/clientes";
import { digitos, documento, telefone } from "@/lib/formato";
import { Formulario } from "./formulario";
import { Campo, Grade, Selecao, Texto } from "./ui";

export function ClienteForm({ cliente, rapido, aoCriar }: { cliente?: any; rapido?: boolean; aoCriar?: (id: string) => void }) {
  const [tipo, setTipo] = useState(cliente?.tipo ?? "PF");
  return (
    <Formulario acao={acaoCliente} botao="Salvar cliente" ocultos={{ id: cliente?.id, ...(aoCriar ? { ficar: "1" } : {}), ...(rapido ? { tipo: "PF" } : {}) }} aoConcluir={(r) => r.id && aoCriar?.(r.id)}>
      <Grade>
        <Campo rotulo="Nome" name="nome" defaultValue={cliente?.nome} required maxLength={160} classe="sm:col-span-2" />
        <Campo rotulo="Telefone com DDD" name="telefone" type="tel" defaultValue={telefone(cliente?.telefone)} />
        {!rapido && <>
          <Campo rotulo="E-mail" name="email" type="email" defaultValue={cliente?.email} />
          <Selecao rotulo="Tipo" name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} opcoes={[["PF", "Pessoa física"], ["PJ", "Pessoa jurídica"]]} />
          <Campo rotulo={tipo === "PF" ? "CPF" : "CNPJ"} name="documento" defaultValue={documento(cliente?.documento)} />
          <Campo rotulo="Preferências" name="preferencias" defaultValue={cliente?.preferencias} classe="sm:col-span-2" dica="Cor ou material que costuma pedir." />
          <Texto rotulo="Observações" name="observacoes" defaultValue={cliente?.observacoes} classe="sm:col-span-2" />
        </>}
      </Grade>
    </Formulario>
  );
}

export function EnderecoForm({ clienteId }: { clienteId: string }) {
  const [e, setE] = useState({ logradouro: "", bairro: "", cidade: "", uf: "" });
  const [aviso, setAviso] = useState("");
  const buscar = async (v: string) => {
    const cep = digitos(v);
    if (cep.length !== 8) return;
    setAviso("Buscando…");
    try {
      const r = await (await fetch(`https://viacep.com.br/ws/${cep}/json/`)).json();
      if (r.erro) return setAviso("CEP não encontrado. Preencha à mão.");
      setE({ logradouro: r.logradouro, bairro: r.bairro, cidade: r.localidade, uf: r.uf });
      setAviso("");
    } catch { setAviso("A busca de CEP não respondeu. Preencha à mão."); }
  };
  const c = (k: keyof typeof e) => ({ name: k, value: e[k], onChange: (x: React.ChangeEvent<HTMLInputElement>) => setE({ ...e, [k]: x.target.value }) });
  return (
    <Formulario acao={acaoEndereco} botao="Salvar endereço" ocultos={{ cliente: clienteId }}>
      <Grade>
        <Campo rotulo="CEP" name="cep" inputMode="numeric" maxLength={9} onChange={(x) => buscar(x.target.value)} dica={aviso || "Preenche o resto sozinho."} />
        <Campo rotulo="Apelido" name="apelido" placeholder="Casa, loja…" />
        <Campo rotulo="Rua" required {...c("logradouro")} classe="sm:col-span-2" />
        <Campo rotulo="Número" name="numero" /><Campo rotulo="Complemento" name="complemento" />
        <Campo rotulo="Bairro" {...c("bairro")} /><Campo rotulo="Cidade" required {...c("cidade")} />
        <Campo rotulo="UF" required maxLength={2} {...c("uf")} />
      </Grade>
    </Formulario>
  );
}
