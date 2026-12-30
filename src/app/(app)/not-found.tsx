import Link from "next/link";
export default function NaoEncontrado() { return <div className="py-16 text-center"><h1>Não encontramos esta página</h1><p className="mt-2 text-suave">O item pode ter sido removido ou o endereço está errado.</p><Link href="/" className="botao mt-5">Ir para o painel</Link></div>; }
