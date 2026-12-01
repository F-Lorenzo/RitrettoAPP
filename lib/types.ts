import type { PaymentStatus } from "./domain/rules";

export type Plan = {
  id: string;
  code: string;
  name: string;
  kind: "credits" | "unlimited";
  credits: number | null;
  price: number;
  validity_months: number;
  sort_order: number;
  active: boolean;
};

export type EventType = { id: string; name: string; consumes_credit: boolean; active: boolean };

export type Balance = {
  subscription_id: string;
  company_id: string | null;
  group_id: string | null;
  holder_type: "company" | "group";
  holder_name: string;
  plan_id: string;
  plan_code: string;
  plan_name: string;
  plan_kind: "credits" | "unlimited";
  start_date: string;
  end_date: string;
  status: string;
  effective_status: string;
  days_left: number;
  plan_credits: number | null;
  granted: number;
  carried_used: number;
  used: number;
  reserved: number;
  total_credits: number | null;
  available: number | null;
  price: number;
  paid: number;
  payment_status: PaymentStatus;
  upgraded_from_id: string | null;
  notes: string | null;
  created_at: string;
};

export type ActionResult = { ok: boolean; message?: string; canForce?: boolean } | null;
