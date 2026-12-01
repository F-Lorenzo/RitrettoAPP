const TZ = "America/Argentina/Buenos_Aires";

export function fmtDateTime(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: TZ,
  }).format(new Date(value));
}

export function fmtDate(value: string | null | undefined) {
  if (!value) return "—";
  // Fechas "YYYY-MM-DD" se muestran tal cual (sin corrimiento de zona).
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-");
    return `${d}/${m}/${y}`;
  }
  return new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeZone: TZ }).format(new Date(value));
}

export function fmtMoney(value: number | string | null | undefined) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(
    Number(value ?? 0),
  );
}

/** "2026-12-10T13:00" (hora local AR) → ISO con offset -03:00 */
export function localInputToIso(value: string) {
  return new Date(`${value}:00-03:00`).toISOString();
}

/** ISO → valor para <input type="datetime-local"> en hora AR */
export function isoToLocalInput(value: string) {
  const d = new Date(new Date(value).getTime() - 3 * 3600 * 1000);
  return d.toISOString().slice(0, 16);
}

export const REGISTRATION_STATUS: Record<string, { label: string; tone: Tone }> = {
  confirmed: { label: "Confirmado", tone: "blue" },
  waitlisted: { label: "En espera", tone: "amber" },
  cancelled: { label: "Canceló", tone: "gray" },
  late_cancelled: { label: "Canceló tarde", tone: "red" },
  attended: { label: "Asistió", tone: "green" },
  no_show: { label: "Ausente", tone: "red" },
};

export const EVENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: "Borrador", tone: "gray" },
  open: { label: "Abierto", tone: "green" },
  closed: { label: "Cerrado", tone: "blue" },
  cancelled: { label: "Cancelado", tone: "red" },
};

export const PAYMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  paid: { label: "Pagado", tone: "green" },
  partial: { label: "Pago parcial", tone: "amber" },
  pending: { label: "Impago", tone: "red" },
};

export const SUBSCRIPTION_STATUS: Record<string, { label: string; tone: Tone }> = {
  active: { label: "Activa", tone: "green" },
  expired: { label: "Vencida", tone: "red" },
  upgraded: { label: "Upgradeada", tone: "gray" },
  cancelled: { label: "Cancelada", tone: "gray" },
};

export const ALERT_LABEL: Record<string, { label: string; tone: Tone }> = {
  sin_saldo: { label: "Sin saldo", tone: "red" },
  poco_saldo: { label: "Poco saldo", tone: "amber" },
  por_vencer: { label: "Por vencer", tone: "amber" },
  vencida: { label: "Vencida", tone: "red" },
  impaga: { label: "Impaga", tone: "red" },
  pago_parcial: { label: "Pago parcial", tone: "amber" },
};

export type Tone = "gray" | "green" | "blue" | "amber" | "red";
