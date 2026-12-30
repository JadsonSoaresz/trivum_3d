"use client";
export default function Erro({ reset }: { reset: () => void }) { return <div className="py-16 text-center"><h1>Esta tela não abriu</h1><p className="mt-2 text-suave">Nada do que você salvou foi perdido. Tente carregar de novo.</p><button className="botao mt-5" onClick={reset}>Tentar de novo</button></div>; }
