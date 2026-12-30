export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { banco } = await import("./lib/db");
    const { iniciarTarefas } = await import("./lib/backup");
    // Abre o banco já na partida: a primeira criação leva alguns segundos e ninguém deve esperar por ela na tela.
    await banco();
    iniciarTarefas();
  }
}
