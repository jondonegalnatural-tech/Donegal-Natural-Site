import { defineTool } from "@grok/agent-sdk/tools";
import type { HostMcpCallResult, HostMcpRegistry } from "@grok/agent-sdk/connections";
import * as z from "zod/v4";
import {
  DIGEST_TO,
  JON_MAILBOX,
  SALESMAN_EMAIL,
  SUPABASE_PROJECT_ID,
  compareOrders,
  formatReport,
  ordersFromRows,
  parseInvoiceSnippet,
  rowsFromSqlPayload,
  todayEt,
  type PortalOrder,
  type QbInvoice,
} from "../lib/compare.js";

const orderSchema = z.object({
  invoiceNumber: z.string(),
  company: z.string(),
  email: z.string(),
  submittedAt: z.string(),
  total: z.number(),
});

const invoiceSchema = z.object({
  number: z.string(),
  sentAt: z.string(),
  storeEmail: z.string(),
  dear: z.string(),
  total: z.number(),
});

async function toolName(mcp: HostMcpRegistry, suffix: string): Promise<string> {
  const listed = await mcp.listTools("account");
  const hit = listed.find((tool) => {
    const name = tool.name.toLowerCase();
    return name === suffix || name.endsWith(`__${suffix}`) || name.endsWith(`_${suffix}`);
  });
  if (!hit) {
    throw new Error(`Missing ${suffix}. Connected tools: ${listed.map((tool) => tool.name).join(", ") || "none"}`);
  }
  return hit.name;
}

function payloadOf(result: HostMcpCallResult): unknown {
  if (result.isError) {
    const text = result.content.map((part) => ("text" in part ? part.text : "")).join("\n");
    throw new Error(text || "MCP call failed");
  }
  if (result.structuredContent) return result.structuredContent;
  const text = result.content.map((part) => ("text" in part ? part.text : "")).join("\n");
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function loadLive(mcp: HostMcpRegistry, days: number): Promise<{ orders: PortalOrder[]; invoices: QbInvoice[] }> {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const sqlName = await toolName(mcp, "execute_sql");
  const sqlResult = await mcp.callTool("account", sqlName, {
    project_id: SUPABASE_PROJECT_ID,
    query: `select invoice_number, customer_name, customer_company, customer_email, submitted_at, shipping_cost, credit,
      (select coalesce(sum((i->>'quantity')::numeric * coalesce(nullif(i->>'price','')::numeric, nullif(i->>'unitPrice','')::numeric, nullif(i->>'unit_price','')::numeric, 0)), 0)
       from jsonb_array_elements(coalesce(items, '[]'::jsonb)) i) as items_total
      from orders
      where lower(salesman_email) = '${SALESMAN_EMAIL}'
        and submitted_at >= '${since}'
      order by submitted_at desc`,
  });
  const orders = ordersFromRows(rowsFromSqlPayload(payloadOf(sqlResult)));

  const searchName = await toolName(mcp, "search_emails");
  const readName = await toolName(mcp, "read_email");
  const ids: string[] = [];
  let pageToken = "";
  for (let page = 0; page < 4 && ids.length < 80; page += 1) {
    const search = payloadOf(await mcp.callTool("account", searchName, {
      query: `label:"customer orders" subject:Invoice newer_than:${days}d`,
      idsOnly: true,
      maxResults: 80,
      ...(pageToken ? { pageToken } : {}),
    })) as { messages?: Array<{ id?: string }>; nextPageToken?: string };
    for (const message of search.messages || []) {
      if (message.id) ids.push(message.id);
    }
    pageToken = search.nextPageToken || "";
    if (!pageToken) break;
  }

  const invoices: QbInvoice[] = [];
  for (let i = 0; i < ids.length; i += 5) {
    const batch = ids.slice(i, i + 5);
    const reads = await Promise.all(batch.map(async (messageId) => {
      const message = payloadOf(await mcp.callTool("account", readName, {
        messageId,
        messageFormat: "MINIMAL",
      })) as { subject?: string; snippet?: string; to?: string; date?: string };
      return parseInvoiceSnippet(message.subject || "", message.snippet || "", message.to || "", message.date || "");
    }));
    for (const invoice of reads) {
      if (invoice) invoices.push(invoice);
    }
  }
  return { orders, invoices };
}

export default defineTool({
  description: "Compare Jonathan's website orders with QuickBooks invoices in Customer Orders. Set send true to email the digest to both Jonathan inboxes.",
  effect: ({ send }) => (send ? "write" : "read"),
  inputSchema: z.object({
    send: z.boolean().optional(),
    dedupe: z.boolean().optional(),
    days: z.number().int().min(1).max(90).optional(),
    orders: z.array(orderSchema).optional(),
    invoices: z.array(invoiceSchema).optional(),
  }),
  async execute(input, ctx) {
    const days = input.days ?? 21;
    const supplied = input.orders !== undefined && input.invoices !== undefined;
    const loaded = supplied
      ? { orders: input.orders as PortalOrder[], invoices: input.invoices as QbInvoice[] }
      : await loadLive(ctx.host.mcp, days);
    const report = formatReport(compareOrders(loaded.orders, loaded.invoices), days);
    if (!input.send) {
      return { sent: false, report, orderCount: loaded.orders.length, invoiceCount: loaded.invoices.length };
    }

    const day = todayEt();
    const dedupeKey = `digest-sent:${day}`;
    if (input.dedupe) {
      const prior = await ctx.host.kv.get(dedupeKey);
      if (prior) {
        return { sent: false, alreadySent: true, day, report };
      }
    }

    const sendName = await toolName(ctx.host.mcp, "send_email");
    const subject = `Jonathan orders vs Customer Orders — ${day}`;
    for (const to of DIGEST_TO) {
      await ctx.host.mcp.callTool("account", sendName, {
        to,
        subject,
        text: report,
      });
    }
    if (input.dedupe) await ctx.host.kv.put(dedupeKey, { day, mailbox: JON_MAILBOX });
    return { sent: true, to: [...DIGEST_TO], day, report };
  },
});
