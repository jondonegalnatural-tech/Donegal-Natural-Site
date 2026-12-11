export const SALESMAN_EMAIL = "jackerman@donegalnatural.com";
export const DIGEST_TO = [
  "jackerman@donegalnatural.com",
  "jon.donegalnatural@gmail.com",
] as const;
export const SUPABASE_PROJECT_ID = "kyzfdlzqlckrpdkavxei";
export const JON_MAILBOX = "jon.donegalnatural@gmail.com";

export type PortalOrder = {
  invoiceNumber: string;
  company: string;
  email: string;
  submittedAt: string;
  total: number;
};

export type QbInvoice = {
  number: string;
  sentAt: string;
  storeEmail: string;
  dear: string;
  total: number;
};

export type MatchRow = {
  kind: "same" | "differs";
  invoice: QbInvoice;
  order: PortalOrder;
  delta: number;
};

export type CompareResult = {
  matched: MatchRow[];
  invoicesOnly: QbInvoice[];
  ordersOnly: PortalOrder[];
};

function cents(n: number): number {
  return Math.round(n * 100);
}

function emailKey(value: string): string {
  return value.trim().toLowerCase();
}

function closestOrder(invoice: QbInvoice, orders: PortalOrder[]): PortalOrder | undefined {
  const sent = Date.parse(invoice.sentAt);
  let best: PortalOrder | undefined;
  let bestGap = Number.POSITIVE_INFINITY;
  for (const order of orders) {
    const gap = Math.abs(Date.parse(order.submittedAt) - sent);
    if (gap < bestGap) {
      best = order;
      bestGap = gap;
    }
  }
  return best;
}

export function compareOrders(orders: PortalOrder[], invoices: QbInvoice[]): CompareResult {
  const unusedOrders = orders.slice();
  const matched: MatchRow[] = [];
  const leftoverInvoices: QbInvoice[] = [];

  for (const invoice of invoices) {
    const key = emailKey(invoice.storeEmail);
    const sameEmail = key
      ? unusedOrders.filter((order) => emailKey(order.email) === key)
      : [];
    const exact = sameEmail.filter((order) => cents(order.total) === cents(invoice.total));
    const hit = closestOrder(invoice, exact);
    if (!hit) {
      leftoverInvoices.push(invoice);
      continue;
    }
    unusedOrders.splice(unusedOrders.indexOf(hit), 1);
    matched.push({ kind: "same", invoice, order: hit, delta: 0 });
  }

  const invoicesOnly: QbInvoice[] = [];
  for (const invoice of leftoverInvoices) {
    const key = emailKey(invoice.storeEmail);
    const sent = Date.parse(invoice.sentAt);
    const candidates = key
      ? unusedOrders.filter((order) => {
          if (emailKey(order.email) !== key) return false;
          if (!(order.total > 0)) return false;
          const gapDays = Math.abs(Date.parse(order.submittedAt) - sent) / 86400000;
          const ratio = Math.abs(invoice.total - order.total) / order.total;
          return gapDays <= 21 && ratio > 0 && ratio <= 0.2;
        })
      : [];
    candidates.sort((a, b) => Math.abs(invoice.total - a.total) - Math.abs(invoice.total - b.total));
    const hit = candidates[0];
    if (!hit) {
      invoicesOnly.push(invoice);
      continue;
    }
    unusedOrders.splice(unusedOrders.indexOf(hit), 1);
    matched.push({
      kind: "differs",
      invoice,
      order: hit,
      delta: Math.round((invoice.total - hit.total) * 100) / 100,
    });
  }

  return { matched, invoicesOnly, ordersOnly: unusedOrders };
}

export function money(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function shortDate(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
  }).format(new Date(t));
}

export function todayEt(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function formatReport(result: CompareResult, days: number): string {
  const same = result.matched.filter((row) => row.kind === "same");
  const differs = result.matched.filter((row) => row.kind === "differs");
  const lines: string[] = [
    "Jonathan website orders vs QuickBooks Customer Orders",
    `Window: last ${days} days. Website orders are salesman ${SALESMAN_EMAIL}.`,
    `QuickBooks invoices are from the Customer Orders label on ${JON_MAILBOX}.`,
    "",
    `Same total: ${same.length}`,
    `Total differs: ${differs.length}`,
    `Invoice with no website order: ${result.invoicesOnly.length}`,
    `Website order with no invoice: ${result.ordersOnly.length}`,
  ];

  const section = (title: string, rows: string[]) => {
    lines.push("", title);
    if (!rows.length) {
      lines.push("- None");
      return;
    }
    for (const row of rows) lines.push(`- ${row}`);
  };

  section(
    "Same total",
    same.map((row) =>
      `QB ${row.invoice.number} ${money(row.invoice.total)} ${shortDate(row.invoice.sentAt)} — ${row.order.invoiceNumber} ${row.order.company} ${money(row.order.total)}`),
  );
  section(
    "Total differs",
    differs.map((row) => {
      const direction = row.delta > 0 ? "higher" : "lower";
      return `QB ${row.invoice.number} ${money(row.invoice.total)} ${shortDate(row.invoice.sentAt)} — ${row.order.invoiceNumber} ${row.order.company} ${money(row.order.total)} (invoice is ${money(Math.abs(row.delta))} ${direction})`;
    }),
  );
  section(
    "QuickBooks invoice with no website order",
    result.invoicesOnly.map((invoice) => {
      const who = invoice.storeEmail || invoice.dear || "no store address on the email";
      return `QB ${invoice.number} ${money(invoice.total)} ${shortDate(invoice.sentAt)} ${who}`;
    }),
  );
  const missingOrders: string[] = [];
  for (const order of result.ordersOnly) {
    missingOrders.push(
      order.invoiceNumber + " " + money(order.total) + " " + shortDate(order.submittedAt) + " " + order.company,
    );
  }
  section("Website order with no QuickBooks invoice", missingOrders);
  return lines.join("\n");
}

export function storeEmail(to: string): string {
  const parts = to.split(/[;,]/).map((part) => part.trim().toLowerCase());
  const customer = parts.find((part) => part.includes("@") && part !== JON_MAILBOX);
  return customer || "";
}

export function parseInvoiceSnippet(subject: string, snippet: string, to: string, sentAt: string): QbInvoice | null {
  const decoded = snippet
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
  const numberMatch = subject.match(/Invoice\s+(\d+)/i) || decoded.match(/INVOICE\s+(\d+)/i);
  const amountMatch = decoded.match(/\$([0-9,]+\.\d{2})/);
  if (!numberMatch || !amountMatch) return null;
  const dearMatch = decoded.match(/Dear\s+([^,]+),/i);
  return {
    number: numberMatch[1],
    sentAt,
    storeEmail: storeEmail(to),
    dear: dearMatch ? dearMatch[1].trim() : "",
    total: Number(amountMatch[1].replace(/,/g, "")),
  };
}

type OrderRow = {
  invoice_number?: string | null;
  customer_company?: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  submitted_at?: string | null;
  items_total?: number | string | null;
  shipping_cost?: number | string | null;
  credit?: number | string | null;
};

function num(value: number | string | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function ordersFromRows(rows: OrderRow[]): PortalOrder[] {
  return rows
    .map((row) => ({
      invoiceNumber: String(row.invoice_number || "").trim(),
      company: String(row.customer_company || row.customer_name || "").trim(),
      email: String(row.customer_email || "").trim(),
      submittedAt: String(row.submitted_at || ""),
      total: Math.round((num(row.items_total) + num(row.shipping_cost) - num(row.credit)) * 100) / 100,
    }))
    .filter((order) => order.invoiceNumber);
}

export function rowsFromSqlPayload(payload: unknown): OrderRow[] {
  const raw = unwrapSql(payload);
  if (Array.isArray(raw)) return raw as OrderRow[];
  return [];
}

function unwrapSql(payload: unknown): unknown {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") {
    return arrayFromText(typeof payload === "string" ? payload : "");
  }
  const record = payload as Record<string, unknown>;
  if (Array.isArray(record.rows)) return record.rows;
  if (typeof record.result === "string") return arrayFromText(record.result);
  return [];
}

function arrayFromText(text: string): unknown[] {
  const tagged = text.match(/<untrusted-data-[^>]+>\s*(\[[\s\S]*?\])\s*<\/untrusted-data-/);
  const body = tagged ? tagged[1] : text;
  const start = body.indexOf("[");
  const end = body.lastIndexOf("]");
  if (start === -1 || end <= start) return [];
  try {
    const parsed = JSON.parse(body.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
