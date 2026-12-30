import Link from "next/link";
export const metadata = { title: "Como os dados são usados" };
export default function Pagina() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-5 py-10">
      <h1>Como os dados são usados</h1>
      <p>A empresa que usa o Trivum 3D decide quais dados de clientes cadastra e responde por eles. O sistema guarda esses dados só para fazer orçamentos, produzir, entregar e cobrar pedidos.</p>
      <h2>O que fica guardado</h2>
      <ul className="list-disc space-y-1 pl-5"><li>De quem usa o sistema: nome, e-mail e senha em formato que não pode ser lido.</li><li>De clientes: nome, CPF ou CNPJ, telefone, e-mail, endereços, preferências e histórico de pedidos.</li><li>Registro de quem abriu, exportou ou removeu os dados de cada cliente.</li></ul>
      <h2>Quem vê</h2>
      <p>Cada empresa só acessa os próprios dados. Dentro da empresa, todos os usuários veem as mesmas informações. Os clientes não entram no sistema. Ao buscar um endereço, somente o CEP é enviado ao serviço público ViaCEP.</p>
      <h2>Seus direitos</h2>
      <p>O cliente pode pedir à empresa uma cópia dos dados, a correção ou a exclusão. Na exclusão, os dados pessoais são removidos e o histórico de pedidos continua sem identificar a pessoa. As cópias de segurança são apagadas depois de 30 dias.</p>
      <p><Link href="/" className="link">Voltar ao sistema</Link></p>
    </main>
  );
}
