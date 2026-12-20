import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import nodemailer from "npm:nodemailer@6.9.15";
import { PDFDocument, StandardFonts, rgb } from "https://esm.sh/pdf-lib@1.17.1";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function formatPhone(value: unknown) {
  const d = String(value || "").replace(/\D/g, "");
  let ten = d;
  if (d.length === 11 && d.charAt(0) === "1") ten = d.slice(1);
  if (ten.length === 10) {
    return "(" + ten.slice(0, 3) + ") " + ten.slice(3, 6) + "-" + ten.slice(6);
  }
  return String(value || "").trim();
}

function wrapLines(value: unknown, width = 40, maxLines = 4) {
  const words = String(value || "")
    .replace(/[\r\n\t]+/g, " ")
    .split(" ")
    .filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const next = cur ? cur + " " + word : word;
    if (next.length > width && cur) {
      lines.push(cur);
      cur = word;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

function isTftppOrder(order: Record<string, any>, customerRow: Record<string, any> | null) {
  const blob = [
    order?.customer_company,
    order?.customer_name,
    customerRow?.company,
    customerRow?.name,
  ].join(" ").toLowerCase();
  return blob.indexOf("that fish that pet") !== -1;
}

function packKey(name: unknown) {
  return String(name || "")
    .toLowerCase()
    .replace(/[\u2018\u2019\u201A\u201B']/g, "")
    .replace(/[\u201C\u201D\u201E\u201F\u2033\u2036"]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const TFTPP_PACKAGING: Record<string, { itemNumber: string; sku: string; upcCode: string; upc: boolean; cigar: boolean }> = {
  "super meaty beef tendons (bulk)": { itemNumber: "299669", sku: "SMBT", upcCode: "016925578821", upc: false, cigar: false },
  "super meaty beef tendons": { itemNumber: "299669", sku: "SMBT", upcCode: "016925578821", upc: false, cigar: false },
  "10-12 peanut butter rollio (bulk)": { itemNumber: "299672", sku: "NPBROLL10", upcCode: "016925632226", upc: true, cigar: false },
  "peanut butter stuffed rollio cheek chew 10-12in": { itemNumber: "299672", sku: "NPBROLL10", upcCode: "016925632226", upc: true, cigar: false },
  "16oz. bag of beef lung": { itemNumber: "299676", sku: "16LUNG", upcCode: "016925450165", upc: true, cigar: false },
  "beef lung 16oz. bag": { itemNumber: "299676", sku: "16LUNG", upcCode: "016925450165", upc: true, cigar: false },
  "32-36 bully cane": { itemNumber: "302291", sku: "GRC36", upcCode: "", upc: false, cigar: true },
  "bully cane 32-36in": { itemNumber: "302291", sku: "GRC36", upcCode: "", upc: false, cigar: true },
  "6 regular green line bully sticks (bulk)": { itemNumber: "302667", sku: "GRPZ6", upcCode: "016925026674", upc: false, cigar: true },
  "green line bully stick 6in": { itemNumber: "302667", sku: "GRPZ6", upcCode: "016925026674", upc: false, cigar: true },
  "12 thick green line bully sticks (bulk)": { itemNumber: "302686", sku: "grth12", upcCode: "016925026865", upc: false, cigar: true },
  "thick green line bully stick 12in": { itemNumber: "302686", sku: "grth12", upcCode: "016925026865", upc: false, cigar: true },
  "10-12 regular rollio (bulk)": { itemNumber: "302687", sku: "ROLL", upcCode: "016925026872", upc: true, cigar: false },
  "rollio rolled cow cheek 10in": { itemNumber: "302687", sku: "ROLL", upcCode: "016925026872", upc: true, cigar: false },
  "10-12 honey smoked rollio (bulk)": { itemNumber: "302688", sku: "ROLLHS", upcCode: "016925026889", upc: true, cigar: false },
  "honey smoked rollio rolled cow cheek 10in": { itemNumber: "302688", sku: "ROLLHS", upcCode: "016925026889", upc: true, cigar: false },
  "5-6 honey smoked rollio (bulk)": { itemNumber: "302690", sku: "5ROLLH", upcCode: "016925026902", upc: true, cigar: false },
  "honey smoked rollio rolled cow cheek 5in": { itemNumber: "302690", sku: "5ROLLH", upcCode: "016925026902", upc: true, cigar: false },
  "10-12 phat honey smoked rollio (bulk)": { itemNumber: "299671", sku: "PH10HS", upcCode: "016925120006", upc: true, cigar: false },
  "5-6 regular rollio (bulk)": { itemNumber: "302689", sku: "5ROLL", upcCode: "016925026896", upc: true, cigar: false },
  "5-6 phat rollio (bulk)": { itemNumber: "302691", sku: "PH5", upcCode: "016925026919", upc: true, cigar: false },
  "10-12 phat rollio (bulk)": { itemNumber: "302692", sku: "PH10", upcCode: "016925026926", upc: true, cigar: false },
  "6 regular green line bully stick 6in": { itemNumber: "302667", sku: "GRPZ6", upcCode: "016925026674", upc: false, cigar: true },
  "12 regular green line bully sticks (bulk)": { itemNumber: "302684", sku: "GRPZ12", upcCode: "016925026841", upc: false, cigar: true },
  "6 thick green line bully sticks (bulk)": { itemNumber: "302685", sku: "grth6", upcCode: "016925026858", upc: false, cigar: true },
};

function lookupTftpp(name: unknown) {
  const key = packKey(name);
  if (TFTPP_PACKAGING[key]) return TFTPP_PACKAGING[key];
  const names = Object.keys(TFTPP_PACKAGING);
  for (let i = 0; i < names.length; i++) {
    if (key.indexOf(names[i]) !== -1 || names[i].indexOf(key) !== -1) return TFTPP_PACKAGING[names[i]];
  }
  return null;
}

function packagingBits(item: Record<string, unknown>) {
  const row = lookupTftpp(item.displayName || item.display_name || item.product || item.name);
  const itemNumber = String(item.itemNumber || item.item_number || row?.itemNumber || "").trim();
  const sku = String(item.skuCode || item.sku_code || item.sku || row?.sku || "").trim();
  const upc = String(item.upcCode || item.upc_code || row?.upcCode || "").trim();
  const needsUpc = item.needsUpcLabel === true || item.needs_upc_label === true || !!row?.upc;
  const needsCigar = item.needsCigarTag === true || item.needs_cigar_tag === true || !!row?.cigar;
  const useRow = !!row;
  const bits: string[] = [];
  if (itemNumber) bits.push("#" + itemNumber);
  if (sku) bits.push(sku);
  if (upc) bits.push("UPC " + upc);
  return {
    bits: bits.join("  "),
    needsUpc: useRow ? !!row.upc : needsUpc,
    needsCigar: useRow ? !!row.cigar : needsCigar,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const jwt = (req.headers.get("Authorization") || "")
      .replace(/^Bearer\s+/i, "")
      .trim();
    if (!jwt) return json(401, { error: "Not signed in" });

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!supabaseUrl || !anonKey || !serviceKey) {
      return json(500, { error: "Supabase secrets are not configured" });
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser(jwt);
    if (userError || !userData?.user) return json(401, { error: "Invalid session" });

    const { data: profile, error: profileError } = await userClient
      .from("profiles")
      .select("email, role")
      .eq("id", userData.user.id)
      .single();
    if (profileError || !profile) return json(403, { error: "Profile not found" });

    const role = String(profile.role || "").toLowerCase();
    if (!["admin", "salesman", "customer"].includes(role)) {
      return json(403, { error: "Role not allowed" });
    }

    const body = await req.json();
    const requestedOrderId = String(body?.orderId || "").trim();
    if (!requestedOrderId || requestedOrderId.length > 100) {
      return json(400, { error: "Valid orderId required" });
    }

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const selectFields =
      "id, invoice_number, customer_id, customer_name, customer_email, customer_company, salesman_email, salesman_name, status, source, items, notes, shipping_cost, credit, submitted_at, updated_at, salesman_commission_percent";

    let order: Record<string, any> | null = null;
    const byInvoice = await adminClient
      .from("orders")
      .select(selectFields)
      .eq("invoice_number", requestedOrderId)
      .maybeSingle();
    if (!byInvoice.error && byInvoice.data) order = byInvoice.data;

    if (
      !order &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedOrderId)
    ) {
      const byId = await adminClient
        .from("orders")
        .select(selectFields)
        .eq("id", requestedOrderId)
        .maybeSingle();
      if (!byId.error && byId.data) order = byId.data;
    }
    if (!order) return json(404, { error: "Order not found" });

    const callerEmail = String(profile.email || userData.user.email || "").toLowerCase();
    if (role === "customer" && String(order.customer_email || "").toLowerCase() !== callerEmail) {
      return json(403, { error: "Order does not belong to this customer" });
    }
    if (role === "salesman" && String(order.salesman_email || "").toLowerCase() !== callerEmail) {
      return json(403, { error: "Order does not belong to this salesman" });
    }

    let customerRow: Record<string, any> | null = null;
    if (order.customer_id) {
      const byCustId = await adminClient
        .from("customers")
        .select("id, name, company, email, phone, billing_address, shipping_address")
        .eq("id", order.customer_id)
        .maybeSingle();
      if (!byCustId.error && byCustId.data) customerRow = byCustId.data;
    }
    if (!customerRow && order.customer_email) {
      const byEmail = await adminClient
        .from("customers")
        .select("id, name, company, email, phone, billing_address, shipping_address")
        .ilike("email", String(order.customer_email));
      const rows = byEmail.data || [];
      const companyKey = String(order.customer_company || "").trim().toLowerCase();
      const nameKey = String(order.customer_name || "").trim().toLowerCase();
      customerRow =
        rows.find((row) => String(row.company || "").trim().toLowerCase() === companyKey) ||
        rows.find((row) => String(row.name || "").trim().toLowerCase() === nameKey) ||
        rows[0] ||
        null;
    }

    const billName = String(order.customer_name || customerRow?.name || "").trim();
    const billCompany = String(order.customer_company || customerRow?.company || "").trim();
    const phone = formatPhone(
      body?.customerPhone || body?.customer_phone || customerRow?.phone || ""
    );
    const billingAddress = String(
      body?.billingAddress ||
        body?.billing_address ||
        customerRow?.billing_address ||
        customerRow?.shipping_address ||
        ""
    ).trim();
    const shippingAddress = String(
      body?.shippingAddress ||
        body?.shipping_address ||
        customerRow?.shipping_address ||
        customerRow?.billing_address ||
        ""
    ).trim();

    const isAddOn = body?.isAddOn === true || body?.is_add_on === true;
    const addOnItems = Array.isArray(body?.addOnItems) ? body.addOnItems : (Array.isArray(body?.add_on_items) ? body.add_on_items : []);
    const items = (isAddOn && addOnItems.length)
      ? addOnItems.slice(0, 200)
      : (Array.isArray(order.items) ? order.items.slice(0, 200) : []);
    if (!items.length) return json(400, { error: "Order has no items" });
    const addOnNote = String(body?.addOnNote || body?.add_on_note || "").trim();
    const shippingDeclaration = String(body?.shippingDeclaration || body?.shipping_declaration || "").trim();
    const combinedTotal = Number(body?.combinedTotal ?? body?.combined_total);

    const showPack = isTftppOrder(order, customerRow);

    const pdfDoc = await PDFDocument.create();
    let page = pdfDoc.addPage([612, 792]);
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    let y = 742;

    const clean = (value: unknown, max = 120) =>
      String(value || "")
        .replace(/[\r\n\t]+/g, " ")
        .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
        .replace(/[\u201C\u201D\u201E\u201F\u2033\u2036]/g, '"')
        .replace(/\u2192/g, "->")
        .replace(/[\u2013\u2014]/g, "-")
        .replace(/[^\x20-\xff]/g, "")
        .slice(0, max);
    const draw = (value: unknown, x: number, size = 10, strong = false) => {
      page.drawText(clean(value), {
        x,
        y,
        size,
        font: strong ? bold : font,
        color: rgb(0.12, 0.12, 0.12),
      });
    };
    const newPage = () => {
      page = pdfDoc.addPage([612, 792]);
      y = 742;
    };
    const drawPackBadge = (needsUpc: boolean, needsCigar: boolean) => {
      if (!needsUpc && !needsCigar) return;
      const label = needsUpc ? "UPC + LABEL" : "CIGAR TAG";
      const w = needsUpc ? 78 : 70;
      const x = 335;
      page.drawRectangle({
        x,
        y: y - 2,
        width: w,
        height: 12,
        color: needsUpc ? rgb(0.96, 0.77, 0.09) : rgb(0.18, 0.62, 0.27),
      });
      page.drawText(label, {
        x: x + 6,
        y: y + 1,
        size: 7,
        font: bold,
        color: needsUpc ? rgb(0.12, 0.12, 0.12) : rgb(1, 1, 1),
      });
    };
    const drawColumns = () => {
      draw("Qty", 50, 10, true);
      draw("Product", 90, 10, true);
      if (showPack) draw("Packaging", 335, 10, true);
      else draw("Case", 335, 10, true);
      draw("Unit $", 430, 10, true);
      draw("Line $", 505, 10, true);
      y -= 16;
    };

    draw("DONEGAL NATURAL DOG TREATS", 50, 16, true);
    y -= 22;
    draw("Pro Forma Invoice", 50, 13, true);
    y -= 26;
    draw(`Order #: ${order.invoice_number || order.id}`, 50, 11, true);
    y -= 16;
    draw(`Date: ${new Date(order.submitted_at || Date.now()).toLocaleString()}`, 50);
    y -= 22;
    if (isAddOn) {
      page.drawRectangle({
        x: 46,
        y: y - 28,
        width: 520,
        height: 42,
        color: rgb(0.72, 0.11, 0.11),
      });
      page.drawText("ADD THIS ITEM TO THE ORDER ABOVE", {
        x: 58,
        y: y - 8,
        size: 14,
        font: bold,
        color: rgb(1, 1, 1),
      });
      page.drawText("Do not pack or ship this as a separate order.", {
        x: 58,
        y: y - 24,
        size: 10,
        font: bold,
        color: rgb(1, 1, 1),
      });
      y -= 52;
    }

    draw("BILL TO", 50, 11, true);
    draw("SHIP TO", 320, 11, true);
    y -= 15;

    const companyShown = billCompany && billCompany.toLowerCase() !== billName.toLowerCase();
    const billCol = [
      billCompany || billName || "-",
      companyShown ? billName : "",
      phone,
      ...wrapLines(billingAddress),
    ].filter(Boolean);
    const shipCol = [
      billCompany || billName || "-",
      companyShown ? billName : "",
      ...wrapLines(shippingAddress),
    ].filter(Boolean);
    const partyRows = Math.max(billCol.length, shipCol.length);
    for (let i = 0; i < partyRows; i++) {
      if (billCol[i]) draw(billCol[i], 50);
      if (shipCol[i]) draw(shipCol[i], 320);
      y -= 14;
    }
    if (order.customer_email) {
      draw(order.customer_email, 50);
      y -= 14;
    }
    if (order.salesman_name) {
      draw(`Salesman: ${order.salesman_name}`, 50);
      y -= 14;
    }
    y -= 14;

    const sheetOrder = ["Bully Sticks", "Jerky", "Ears", "Cow Cheeks", "Ox Tails", "Rabbit", "Duck and Goose", "Beef", "Lamb", "Buffalo", "Chicken", "Braided", "Pressed Bones", "Retrievers", "Twisty Q's and Natural Munchy Sticks", "Binkey's", "Other"];
    const grouped: Record<string, any[]> = {};
    for (const item of items) {
      const cat = String(item.category || "Other");
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(item);
    }
    const cats = Object.keys(grouped).sort((a, b) => {
      const ia = sheetOrder.indexOf(a);
      const ib = sheetOrder.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    let subtotal = 0;
    for (const cat of cats) {
      if (y < 110) newPage();
      draw(cat, 50, 11, true);
      y -= 16;
      drawColumns();
      for (const item of grouped[cat]) {
        if (y < 88) {
          newPage();
          draw(cat, 50, 11, true);
          y -= 16;
          drawColumns();
        }
        const quantity = Math.max(0, Number(item.quantity) || 0);
        const unit = Math.max(0, Number(item.unitPrice ?? item.unit_price) || 0);
        const lineTotal = quantity * unit;
        subtotal += lineTotal;
        const pack = showPack ? packagingBits(item) : { bits: "", needsUpc: false, needsCigar: false };
        const caseSize = String(item.caseSize || item.case_size || "").trim();
        draw(quantity, 50);
        draw(item.displayName || item.display_name || item.product || item.name || "Item", 90, 10, true);
        if (showPack) drawPackBadge(pack.needsUpc, pack.needsCigar);
        else draw(caseSize || "-", 335);
        draw(unit.toFixed(2), 430);
        draw(lineTotal.toFixed(2), 505);
        y -= 12;
        if (showPack) {
          const detail = [pack.bits, caseSize].filter(Boolean).join("   ");
          if (detail) {
            draw(detail, 90, 8);
            y -= 14;
          } else {
            y -= 4;
          }
        } else {
          y -= 4;
        }
      }
      y -= 8;
    }

    if (y < 135) newPage();
    y -= 8;
    const shipping = Math.max(0, Number(order.shipping_cost) || 0);
    const credit = Math.max(0, Number(order.credit) || 0);
    const total = subtotal + shipping - credit;
    draw(`Subtotal: $${subtotal.toFixed(2)}`, 400, 11);
    y -= 15;
    draw(`Shipping: $${shipping.toFixed(2)}`, 400, 11);
    y -= 15;
    if (credit) {
      draw(`Credit: -$${credit.toFixed(2)}`, 400, 11);
      y -= 15;
    }
    draw(`Total: $${total.toFixed(2)}`, 400, 12, true);
    y -= 26;
    if (isAddOn && shippingDeclaration) {
      draw("Shipping already achieved: " + shippingDeclaration, 50, 12, true);
      y -= 16;
    }
    if (isAddOn && Number.isFinite(combinedTotal)) {
      draw("Combined order total: $" + combinedTotal.toFixed(2), 50, 11, true);
      y -= 16;
    }
    const notesToDraw = isAddOn ? (addOnNote || order.notes) : order.notes;
    if (notesToDraw) {
      draw("Notes:", 50, 10, true);
      y -= 14;
      const noteLines = wrapLines(notesToDraw, 88, 8);
      for (const line of noteLines) {
        if (y < 70) newPage();
        draw(line, 50, 10, isAddOn);
        y -= 13;
      }
      y -= 6;
    }
    const paymentOnFile = body?.paymentOnFile === true || body?.payment_on_file === true;
    const paymentLine = paymentOnFile
      ? "PAYMENT METHOD ON FILE. Salesman will provide full payment details."
      : "PAYMENT METHOD NOT ON FILE";
    if (y < 80) newPage();
    draw(paymentLine, 50, 11, true);

    const pdfBytes = await pdfDoc.save();
    const pdfBase64 = btoa(String.fromCharCode(...pdfBytes));

    const smtpHost = Deno.env.get("SMTP_HOST") || "smtp.gmail.com";
    const smtpPort = Number(Deno.env.get("SMTP_PORT") || "587");
    const smtpUser = Deno.env.get("SMTP_USER") || "";
    const smtpPass = Deno.env.get("SMTP_PASS") || "";
    const smtpFrom = Deno.env.get("SMTP_FROM") || "noreply@donegalnatural.com";
    if (!smtpUser || !smtpPass) return json(500, { error: "SMTP is not configured" });

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass },
      tls: { minVersion: "TLSv1.2" },
    });

    const who = clean(order.customer_company || order.customer_name || "Customer", 80);
    const orderLabel = clean(order.invoice_number || order.id, 80);
    const isAdminTestStore =
      String(order.customer_email || "").toLowerCase() === "jackerman@donegalnatural.com" ||
      String(order.customer_company || "").toLowerCase().includes("admin test store");
    const callerIsJonathan =
      callerEmail === "jackerman@donegalnatural.com" ||
      callerEmail === "jon.donegalnatural@gmail.com";
    const skipMarshall = callerIsJonathan && !!(body && (body.skipMarshall === true || body.skip_marshall === true));
    const recipients = (isAdminTestStore || skipMarshall)
      ? "jackerman@donegalnatural.com"
      : "marshallg@comcast.net, jackerman@donegalnatural.com";

    await transporter.sendMail({
      from: `Donegal Natural <${smtpFrom}>`,
      to: recipients,
      subject: `${isAdminTestStore ? "[TEST] " : ""}${isAddOn ? "ADD TO ORDER - " : ""}Donegal Natural Portal - Pro Forma Invoice - ${who} - Order #${orderLabel}`,
      text: `${isAddOn ? "ADD THIS ITEM TO ORDER #" + orderLabel + ". Do not pack or ship this as a separate order.\n" : ""}Pro Forma Invoice for Order #${orderLabel}\nCustomer: ${who}\nTotal: $${total.toFixed(2)}\n${isAddOn && shippingDeclaration ? "Shipping already achieved: " + shippingDeclaration + "\n" : ""}${paymentLine}`,
      attachments: [
        {
          filename: `ProForma-${orderLabel.replace(/[^a-zA-Z0-9._-]/g, "_")}.pdf`,
          content: pdfBase64,
          encoding: "base64",
          contentType: "application/pdf",
        },
      ],
    });

    return json(200, { ok: true });
  } catch (error) {
    console.error("send-pro-forma-email error", error);
    return json(500, { error: error instanceof Error ? error.message : "Send failed" });
  }
});