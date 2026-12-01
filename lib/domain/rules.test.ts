import { describe, expect, it } from "vitest";
import {
  cancellationOutcome,
  isLateCancellation,
  paymentStatus,
  subscriptionAlerts,
  subscriptionEndDate,
  upgradeQuote,
} from "./rules";

describe("cancelación 24 hs", () => {
  const starts = new Date("2026-12-10T13:00:00Z");
  it("exactamente 24 hs antes todavía es gratis", () => {
    expect(isLateCancellation(starts, new Date("2026-12-09T13:00:00Z"))).toBe(false);
  });
  it("un segundo después ya es tardía", () => {
    expect(isLateCancellation(starts, new Date("2026-12-09T13:00:01Z"))).toBe(true);
  });
  it("desde lista de espera nunca descuenta", () => {
    expect(cancellationOutcome("waitlisted", starts, new Date("2026-12-10T12:00:00Z"))).toBe("cancelled");
    expect(cancellationOutcome("confirmed", starts, new Date("2026-12-10T12:00:00Z"))).toBe("late_cancelled");
  });
});

describe("estado de pago", () => {
  it("pagado / parcial / pendiente", () => {
    expect(paymentStatus(1000, 1000)).toBe("paid");
    expect(paymentStatus(1000, 300)).toBe("partial");
    expect(paymentStatus(1000, 0)).toBe("pending");
    expect(paymentStatus(0, 0)).toBe("paid");
  });
});

describe("upgrade", () => {
  it("ejemplo: Platino con 4 usados → RB1 paga 600 y le quedan 8", () => {
    expect(upgradeQuote({ oldPrice: 400, newPrice: 1000, newCredits: 12, used: 4, granted: 0 })).toEqual({
      suggestedPrice: 600,
      carried: 4,
      available: 8,
    });
  });
  it("los regalos no se pierden al hacer upgrade", () => {
    expect(upgradeQuote({ oldPrice: 400, newPrice: 1000, newCredits: 12, used: 4, granted: 2 }).available).toBe(10);
  });
  it("a MED queda ilimitado", () => {
    expect(upgradeQuote({ oldPrice: 400, newPrice: 2000, newCredits: null, used: 4, granted: 0 }).available).toBeNull();
  });
});

describe("alertas", () => {
  const base = {
    plan_kind: "credits" as const,
    total_credits: 12,
    available: 6,
    days_left: 200,
    effective_status: "active",
    payment_status: "paid" as const,
  };
  it("sin alertas", () => expect(subscriptionAlerts(base)).toEqual([]));
  it("sin saldo", () => expect(subscriptionAlerts({ ...base, available: 0 })).toEqual(["sin_saldo"]));
  it("poco saldo (≤25 %)", () => expect(subscriptionAlerts({ ...base, available: 3 })).toEqual(["poco_saldo"]));
  it("poco saldo (queda 1)", () =>
    expect(subscriptionAlerts({ ...base, total_credits: 2, available: 1 })).toEqual(["poco_saldo"]));
  it("por vencer e impaga", () =>
    expect(subscriptionAlerts({ ...base, days_left: 10, payment_status: "pending" })).toEqual([
      "por_vencer",
      "impaga",
    ]));
  it("MED nunca se queda sin saldo", () =>
    expect(
      subscriptionAlerts({ ...base, plan_kind: "unlimited", total_credits: null, available: null }),
    ).toEqual([]));
  it("vencida", () => expect(subscriptionAlerts({ ...base, effective_status: "expired" })).toEqual(["vencida"]));
});

describe("vigencia", () => {
  it("12 meses inclusive", () => expect(subscriptionEndDate("2026-12-01", 12)).toBe("2027-11-30"));
  it("fin de mes", () => expect(subscriptionEndDate("2027-01-31", 1)).toBe("2027-02-27"));
});
