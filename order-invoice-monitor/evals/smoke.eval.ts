import { defineEval, includes } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "The compare tool matches a QuickBooks invoice to Jonathan's website order.",
  async test(t) {
    await t.send(
      'Call compare_jonathan_orders once with send false. Pass this invoice and this order, and do not use the live mailbox. invoices: [{"number":"8374","sentAt":"2026-12-04T15:43:15Z","storeEmail":"mrfeedman@gmail.com","dear":"Mr & Mrs. Feed","total":113}] orders: [{"invoiceNumber":"DN-HS6LF","company":"THE FEED STORE, INC.","email":"mrfeedman@gmail.com","submittedAt":"2026-12-03T21:26:17Z","total":113}] Then say whether invoice 8374 matched.',
    );
    t.succeeded();
    t.calledTool("compare_jonathan_orders");
    t.notCalledTool("echo");
    t.check(t.reply, includes(/8374/));
    t.check(t.reply, includes(/DN-HS6LF|same total/i));
  },
});
