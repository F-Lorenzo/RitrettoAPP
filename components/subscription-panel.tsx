import { ActionForm, InlineAction, SubmitButton } from "@/components/forms";
import { Badge, Card, Details, Empty, Field, Input, Select, StatusBadge, Table, Td, Th } from "@/components/ui";
import { ALERT_LABEL, PAYMENT_STATUS, SUBSCRIPTION_STATUS, fmtDate, fmtDateTime, fmtMoney } from "@/lib/format";
import { subscriptionAlerts, upgradeQuote } from "@/lib/domain/rules";
import type { Balance, Plan } from "@/lib/types";
import type { createClient } from "@/lib/supabase/server";
import {
  addGrant,
  addPayment,
  cancelSubscription,
  createSubscription,
  deleteGrant,
  deletePayment,
  upgradeSubscription,
} from "@/app/(admin)/suscripciones/actions";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export function BalanceSummary({ b }: { b: Balance }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
      <div>
        <span className="text-stone-500">Plan </span>
        <span className="font-semibold">{b.plan_name}</span>
      </div>
      <div>
        <span className="text-stone-500">Usados </span>
        <span className="font-semibold">{b.used}</span>
        {b.total_credits !== null && <span className="text-stone-500"> / {b.total_credits}</span>}
      </div>
      <div>
        <span className="text-stone-500">Reservados </span>
        <span className="font-semibold">{b.reserved}</span>
      </div>
      <div>
        <span className="text-stone-500">Disponibles </span>
        <span className={b.available !== null && b.available <= 0 ? "font-semibold text-rose-700" : "font-semibold"}>
          {b.available === null ? "Ilimitado" : b.available}
        </span>
      </div>
      <div>
        <span className="text-stone-500">Vence </span>
        <span className="font-semibold">{fmtDate(b.end_date)}</span>
      </div>
      <StatusBadge map={PAYMENT_STATUS} value={b.payment_status} />
      {subscriptionAlerts(b)
        .filter((a) => a !== "impaga" && a !== "pago_parcial")
        .map((a) => (
          <StatusBadge key={a} map={ALERT_LABEL} value={a} />
        ))}
    </div>
  );
}

export async function SubscriptionPanel({
  supabase,
  holderType,
  holderId,
}: {
  supabase: Supabase;
  holderType: "company" | "group";
  holderId: string;
}) {
  const column = holderType === "company" ? "company_id" : "group_id";
  const [{ data: balances }, { data: plans }] = await Promise.all([
    supabase.from("subscription_balances").select("*").eq(column, holderId).order("start_date", { ascending: false }),
    supabase.from("plans").select("*").eq("active", true).order("sort_order"),
  ]);
  const subs = (balances ?? []) as Balance[];
  const planList = (plans ?? []) as Plan[];
  const ids = subs.map((s) => s.subscription_id);

  const [{ data: payments }, { data: grants }] = ids.length
    ? await Promise.all([
        supabase.from("payments").select("*").in("subscription_id", ids).order("paid_on", { ascending: false }),
        supabase.from("credit_grants").select("*").in("subscription_id", ids).order("created_at", { ascending: false }),
      ])
    : [{ data: [] }, { data: [] }];

  const current = subs.find((s) => s.effective_status === "active");
  const today = new Date().toISOString().slice(0, 10);

  return (
    <Card title="Suscripción">
      <div className="space-y-4">
        {current ? <BalanceSummary b={current} /> : <p className="text-sm text-stone-500">No tiene una suscripción vigente.</p>}

        <Details summary="+ Nueva suscripción">
          <ActionForm action={createSubscription} className="grid gap-3 sm:grid-cols-3">
            <input type="hidden" name="holder_type" value={holderType} />
            <input type="hidden" name="holder_id" value={holderId} />
            <Field label="Plan">
              <Select name="plan_id" required>
                {planList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.kind === "unlimited" ? "ilimitado" : `${p.credits} encuentros`} — {fmtMoney(p.price)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Fecha de compra">
              <Input type="date" name="start_date" defaultValue={today} required />
            </Field>
            <Field label="Precio" hint="Vacío = precio del plan">
              <Input name="price" inputMode="decimal" />
            </Field>
            <Field label="Pago inicial">
              <Input name="amount_paid" inputMode="decimal" placeholder="0" />
            </Field>
            <Field label="Medio de pago">
              <Input name="method" placeholder="Transferencia, efectivo…" />
            </Field>
            <Field label="Notas">
              <Input name="notes" />
            </Field>
            <div className="sm:col-span-3">
              <SubmitButton>Crear suscripción</SubmitButton>
            </div>
          </ActionForm>
        </Details>

        {subs.length === 0 ? (
          <Empty>Sin suscripciones.</Empty>
        ) : (
          subs.map((s) => {
            const subPayments = (payments ?? []).filter((p) => p.subscription_id === s.subscription_id);
            const subGrants = (grants ?? []).filter((g) => g.subscription_id === s.subscription_id);
            const isActive = s.status === "active";
            return (
              <div key={s.subscription_id} className="rounded-lg border border-stone-200 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{s.plan_name}</span>
                    <StatusBadge map={SUBSCRIPTION_STATUS} value={s.effective_status} />
                    <span className="text-xs text-stone-500">
                      {fmtDate(s.start_date)} → {fmtDate(s.end_date)}
                    </span>
                  </div>
                  <div className="text-xs text-stone-500">
                    {s.plan_kind === "unlimited"
                      ? `Ilimitado · ${s.used} usados`
                      : `${s.plan_credits} del plan + ${s.granted} regalados · ${s.used} usados${s.carried_used ? ` (${s.carried_used} arrastrados)` : ""} · ${s.reserved} reservados · ${s.available} disponibles`}
                  </div>
                </div>
                <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
                  <span>
                    Pagado {fmtMoney(s.paid)} de {fmtMoney(s.price)}
                  </span>
                  <StatusBadge map={PAYMENT_STATUS} value={s.payment_status} />
                  {s.notes && <span className="text-xs text-stone-500">{s.notes}</span>}
                </div>

                <div className="grid gap-3 lg:grid-cols-2">
                  <div>
                    <h3 className="mb-1 text-xs font-semibold uppercase text-stone-500">Pagos</h3>
                    {subPayments.length === 0 ? (
                      <p className="text-xs text-stone-500">Sin pagos.</p>
                    ) : (
                      <ul className="space-y-1 text-sm">
                        {subPayments.map((p) => (
                          <li key={p.id} className="flex items-center justify-between gap-2">
                            <span>
                              {fmtDate(p.paid_on)} · {fmtMoney(p.amount)} {p.method && <span className="text-stone-500">· {p.method}</span>}
                            </span>
                            <InlineAction action={deletePayment} fields={{ id: p.id }} label="✕" variant="ghost" confirm="¿Eliminar este pago?" />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <h3 className="mb-1 text-xs font-semibold uppercase text-stone-500">Regalos</h3>
                    {subGrants.length === 0 ? (
                      <p className="text-xs text-stone-500">Sin regalos.</p>
                    ) : (
                      <ul className="space-y-1 text-sm">
                        {subGrants.map((g) => (
                          <li key={g.id} className="flex items-center justify-between gap-2">
                            <span>
                              <Badge tone="amber">+{g.quantity}</Badge> {g.reason}{" "}
                              <span className="text-stone-500">
                                · autorizó {g.authorized_by} · {fmtDateTime(g.created_at)}
                              </span>
                            </span>
                            <InlineAction action={deleteGrant} fields={{ id: g.id }} label="✕" variant="ghost" confirm="¿Eliminar este regalo?" />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid gap-2 lg:grid-cols-3">
                  <Details summary="Registrar pago">
                    <ActionForm action={addPayment} className="space-y-2">
                      <input type="hidden" name="subscription_id" value={s.subscription_id} />
                      <Field label="Monto">
                        <Input name="amount" inputMode="decimal" required defaultValue={Math.max(s.price - s.paid, 0) || ""} />
                      </Field>
                      <Field label="Fecha">
                        <Input type="date" name="paid_on" defaultValue={today} />
                      </Field>
                      <Field label="Medio">
                        <Input name="method" />
                      </Field>
                      <SubmitButton size="sm">Guardar pago</SubmitButton>
                    </ActionForm>
                  </Details>
                  {isActive && s.plan_kind === "credits" && (
                    <Details summary="🎁 Regalar encuentros">
                      <ActionForm action={addGrant} className="space-y-2">
                        <input type="hidden" name="subscription_id" value={s.subscription_id} />
                        <Field label="Cantidad">
                          <Input name="quantity" type="number" min={1} defaultValue={1} required />
                        </Field>
                        <Field label="Motivo">
                          <Input name="reason" required />
                        </Field>
                        <Field label="Autorizado por">
                          <Input name="authorized_by" defaultValue="Claudio" />
                        </Field>
                        <SubmitButton size="sm">Regalar</SubmitButton>
                      </ActionForm>
                    </Details>
                  )}
                  {isActive && (
                    <Details summary="⬆ Upgrade de plan">
                      <ActionForm action={upgradeSubscription} className="space-y-2">
                        <input type="hidden" name="subscription_id" value={s.subscription_id} />
                        <Field label="Nuevo plan">
                          <Select name="plan_id" required>
                            {planList
                              .filter((p) => p.id !== s.plan_id)
                              .map((p) => {
                                const oldPlan = planList.find((x) => x.id === s.plan_id);
                                const q = upgradeQuote({
                                  oldPrice: Number(oldPlan?.price ?? 0),
                                  newPrice: Number(p.price),
                                  newCredits: p.credits,
                                  used: s.used,
                                  granted: s.granted,
                                });
                                return (
                                  <option key={p.id} value={p.id}>
                                    {p.name}: paga {fmtMoney(q.suggestedPrice)} · quedan {q.available === null ? "ilimitados" : q.available}
                                  </option>
                                );
                              })}
                          </Select>
                        </Field>
                        <Field label="Precio de la diferencia" hint="Vacío = precio nuevo − precio actual">
                          <Input name="price" inputMode="decimal" />
                        </Field>
                        <Field label="Pagado ahora">
                          <Input name="amount_paid" inputMode="decimal" />
                        </Field>
                        <Field label="Medio">
                          <Input name="method" />
                        </Field>
                        <p className="text-xs text-stone-500">Arranca 12 meses nuevos desde hoy y arrastra lo ya usado.</p>
                        <SubmitButton size="sm" confirm="¿Confirmás el upgrade?">
                          Hacer upgrade
                        </SubmitButton>
                      </ActionForm>
                    </Details>
                  )}
                </div>
                {isActive && (
                  <div className="mt-2 text-right">
                    <InlineAction action={cancelSubscription} fields={{ id: s.subscription_id }} label="Dar de baja" variant="danger" confirm="¿Dar de baja esta suscripción?" />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </Card>
  );
}

export function BalancesTable({ rows }: { rows: Balance[] }) {
  if (rows.length === 0) return <Empty>Nada para mostrar.</Empty>;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Titular</Th>
          <Th>Plan</Th>
          <Th>Usados</Th>
          <Th>Disponibles</Th>
          <Th>Vence</Th>
          <Th>Pago</Th>
          <Th>Alertas</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((b) => (
          <tr key={b.subscription_id}>
            <Td>
              <a
                className="font-medium text-amber-900 hover:underline"
                href={b.holder_type === "company" ? `/empresas/${b.company_id}` : `/grupos/${b.group_id}`}
              >
                {b.holder_name}
              </a>
              {b.holder_type === "group" && <span className="ml-1 text-xs text-stone-500">(grupo)</span>}
            </Td>
            <Td>{b.plan_name}</Td>
            <Td>
              {b.used}
              {b.total_credits !== null && <span className="text-stone-500"> / {b.total_credits}</span>}
            </Td>
            <Td className={b.available !== null && b.available <= 0 ? "font-semibold text-rose-700" : ""}>
              {b.available === null ? "∞" : b.available}
              {b.reserved > 0 && <span className="ml-1 text-xs text-stone-500">({b.reserved} reserv.)</span>}
            </Td>
            <Td>
              {fmtDate(b.end_date)}
              {b.effective_status === "active" && <span className="ml-1 text-xs text-stone-500">({b.days_left} d)</span>}
            </Td>
            <Td>
              <StatusBadge map={PAYMENT_STATUS} value={b.payment_status} />
              <div className="text-xs text-stone-500">
                {fmtMoney(b.paid)} / {fmtMoney(b.price)}
              </div>
            </Td>
            <Td>
              <div className="flex flex-wrap gap-1">
                {subscriptionAlerts(b).map((a) => (
                  <StatusBadge key={a} map={ALERT_LABEL} value={a} />
                ))}
              </div>
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
