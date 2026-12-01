// Reglas de negocio puras (espejo de las funciones SQL) para mostrar en la UI.

export const LATE_CANCEL_HOURS = 24;

export type RegistrationStatus =
  | "confirmed"
  | "waitlisted"
  | "cancelled"
  | "late_cancelled"
  | "attended"
  | "no_show";

/** Estados que descuentan un encuentro (si el tipo de evento cuenta). */
export const CHARGED_STATUSES: RegistrationStatus[] = ["attended", "no_show", "late_cancelled"];
/** Estados que ocupan un lugar del cupo. */
export const OCCUPYING_STATUSES: RegistrationStatus[] = ["confirmed", "attended", "no_show"];

export function isLateCancellation(startsAt: Date, now: Date = new Date()): boolean {
  return now.getTime() > startsAt.getTime() - LATE_CANCEL_HOURS * 3600 * 1000;
}

export function cancellationOutcome(
  status: RegistrationStatus,
  startsAt: Date,
  now: Date = new Date(),
): "cancelled" | "late_cancelled" {
  if (status === "waitlisted") return "cancelled";
  return isLateCancellation(startsAt, now) ? "late_cancelled" : "cancelled";
}

export type PaymentStatus = "paid" | "partial" | "pending";

export function paymentStatus(price: number, paid: number): PaymentStatus {
  if (paid >= price) return "paid";
  if (paid > 0) return "partial";
  return "pending";
}

export type BalanceInput = {
  plan_kind: "credits" | "unlimited";
  total_credits: number | null;
  available: number | null;
  days_left: number;
  effective_status: string;
  payment_status: PaymentStatus;
};

export type Alert = "sin_saldo" | "poco_saldo" | "por_vencer" | "vencida" | "impaga" | "pago_parcial";

export const EXPIRY_WARNING_DAYS = 30;

/** Alertas que el panel muestra para una suscripción. */
export function subscriptionAlerts(b: BalanceInput): Alert[] {
  const alerts: Alert[] = [];
  if (b.effective_status === "expired") {
    alerts.push("vencida");
  } else if (b.effective_status === "active") {
    if (b.plan_kind === "credits" && b.available !== null && b.total_credits) {
      if (b.available <= 0) alerts.push("sin_saldo");
      else if (b.available <= 1 || b.available / b.total_credits <= 0.25) alerts.push("poco_saldo");
    }
    if (b.days_left <= EXPIRY_WARNING_DAYS) alerts.push("por_vencer");
  }
  if (b.payment_status === "pending") alerts.push("impaga");
  if (b.payment_status === "partial") alerts.push("pago_parcial");
  return alerts;
}

/**
 * Upgrade: paga la diferencia de precio y arrastra lo usado (descontando regalos).
 * Ej.: Platino (4, $400) con 4 usados → RB1 (12, $1000): paga 600 y le quedan 8.
 */
export function upgradeQuote(opts: {
  oldPrice: number;
  newPrice: number;
  newCredits: number | null;
  used: number;
  granted: number;
}) {
  const carried = Math.max(opts.used - opts.granted, 0);
  return {
    suggestedPrice: Math.max(opts.newPrice - opts.oldPrice, 0),
    carried,
    available: opts.newCredits === null ? null : opts.newCredits - carried,
  };
}

/** Fin de vigencia: un día antes de cumplir N meses (inclusive). */
export function subscriptionEndDate(start: string, months: number): string {
  const [y, m, d] = start.split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1 + months, d));
  // Si el día no existe en el mes destino (ej. 31), JS desborda; Postgres recorta al último día.
  if (end.getUTCDate() !== d) end.setUTCDate(0);
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}
