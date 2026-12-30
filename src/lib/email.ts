import "server-only";

export const enderecoPublico = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

export async function enviarEmail(para: string, assunto: string, texto: string) {
  if (!process.env.SMTP_URL) {
    console.log(`\n[e-mail não configurado] Para: ${para}\n${assunto}\n${texto}\n`);
    return;
  }
  const { createTransport } = await import("nodemailer");
  await createTransport(process.env.SMTP_URL).sendMail({ from: process.env.SMTP_REMETENTE, to: para, subject: assunto, text: texto });
}
