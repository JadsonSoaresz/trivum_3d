const FUSO = "America/Sao_Paulo";
const real = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const dinheiro = (centavos: number | null | undefined) =>
  centavos == null ? "–" : real.format((Math.round(centavos) || 0) / 100);
export const numero = (v: number, casas = 0) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: casas });
export const pct = (v: number, casas = 1) => `${numero(v, casas)}%`;
export const gramas = (g: number) => (Math.abs(g) >= 1000 ? `${numero(g / 1000, 2)} kg` : `${numero(g, 0)} g`);

export function duracao(min: number) {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  return h ? `${h}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}` : `${m} min`;
}

/** Data sem hora ("2026-01-31") não pode passar por fuso; instante, sim. */
export function data(v: string | Date | null | undefined) {
  if (!v) return "–";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v.split("-").reverse().join("/");
  return new Date(v).toLocaleDateString("pt-BR", { timeZone: FUSO });
}
export const dataHora = (v: string | Date) =>
  new Date(v).toLocaleString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

export const hojeISO = () => new Date().toLocaleDateString("en-CA", { timeZone: FUSO });
export function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
/** Mesmo dia nos meses seguintes; dia 31 vira o último dia do mês curto. */
export function somarMeses(iso: string, meses: number) {
  const [a, m, d] = iso.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m + meses, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + meses, Math.min(d, ultimo))).toISOString().slice(0, 10);
}
export const diasAte = (iso: string) => Math.round((Date.parse(iso) - Date.parse(hojeISO())) / 864e5);
export function prazoTexto(iso: string) {
  const d = diasAte(iso);
  if (d < 0) return `${-d} dia${d === -1 ? "" : "s"} de atraso`;
  return d === 0 ? "vence hoje" : d === 1 ? "vence amanhã" : `em ${d} dias`;
}

/** "1.234,56", "1234.56" e "1.500" (mil e quinhentos) são aceitos. */
export function lerNumero(v: string): number {
  let s = v.replace(/[R$\s%]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return s === "" ? NaN : Number(s);
}
/** Valor para preencher campo de formulário. */
export const campoNumero = (v: number | null | undefined, casas = 2) =>
  v == null ? "" : v.toLocaleString("pt-BR", { maximumFractionDigits: casas, useGrouping: false });
export const campoDinheiro = (c: number | null | undefined) =>
  c == null ? "" : (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });

/** "3h30", "3:30", "3,5h", "210 min" ou "3,5" (horas) em minutos. */
export function lerTempo(v: string): number {
  const s = v.trim().toLowerCase().replace(/\s+/g, "");
  let m = s.match(/^(\d+)(?:h|:)(\d{1,2})(?:m|min)?$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = s.match(/^([\d.,]+)(?:m|min)$/);
  if (m) return lerNumero(m[1]);
  return lerNumero(s.replace(/h$/, "")) * 60;
}
export const campoTempo = (min: number | null | undefined) => {
  if (min == null) return "";
  const m = Math.round(min);
  return m < 60 ? `${m}min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
};

export const digitos = (v: string) => v.replace(/\D/g, "");
export function telefone(v: string | null | undefined) {
  const d = digitos(v ?? "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return v ?? "";
}
export function documento(v: string | null | undefined) {
  const d = v ?? "";
  if (d.length === 11) return d.replace(/(.{3})(.{3})(.{3})(.{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(.{2})(.{3})(.{3})(.{4})(.{2})/, "$1.$2.$3/$4-$5");
  return d;
}
export function whatsapp(tel: string | null | undefined, texto?: string) {
  const d = digitos(tel ?? "");
  if (d.length < 10) return null;
  const n = d.length <= 11 ? `55${d}` : d;
  return `https://wa.me/${n}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
}

export function cpfValido(d: string) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  const dv = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    return ((s * 10) % 11) % 10;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}
/** Aceita também o CNPJ alfanumérico, emitido desde julho de 2026. */
export function cnpjValido(d: string) {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(d) || /^(.)\1+$/.test(d)) return false;
  const dv = (n: number) => {
    let s = 0, peso = 2;
    for (let i = n - 1; i >= 0; i--) {
      s += (d.charCodeAt(i) - 48) * peso;
      peso = peso === 9 ? 2 : peso + 1;
    }
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
}
export const limparDocumento = (v: string) => v.toUpperCase().replace(/[^0-9A-Z]/g, "");
