// Shared pro forma email request. Each portal still prepares its own order details.
(function () {
    function buildProFormaRequest(order, defaults) {
        const src = order || {};
        const fallback = defaults || {};
        const revision = !!(src.isRevision || (typeof orderHasUpdateNote === 'function' && orderHasUpdateNote(src)));
        const body = {
            orderId: src.orderId || src.id,
            customerName: src.customerName || src.customer_name || '',
            companyName: src.companyName || src.customer_company || '',
            customerEmail: src.customerEmail || src.customer_email || '',
            salesmanName: src.salesmanName || src.salesman_name || '',
            items: src.items || [],
            notes: src.notes || '',
            shippingCost: src.shippingCost ?? src.shipping_cost ?? 0,
            credit: src.credit ?? 0,
            submittedAt: src.submittedAt || src.submitted_at || new Date().toISOString(),
            source: src.source || fallback.source || 'wholesale',
            commissionRate: src.commissionRate || src.salesman_commission_percent || null,
            customerPhone: src.customerPhone || src.customer_phone || '',
            billingAddress: src.billingAddress || src.billing_address || '',
            shippingAddress: src.shippingAddress || src.shipping_address || ''
        };
        if (fallback.includeRevision) {
            body.isRevision = revision;
            body.changeLog = src.changeLog || '';
            body.editedAt = src.editedAt || '';
            body.previousSubtotal = src.previousSubtotal;
            body.updatedSubtotal = src.updatedSubtotal;
            body.subjectPrefix = revision ? 'UPDATED ' : '';
        }
        if (fallback.includeSkipMarshall) {
            body.skipMarshall = !!src.skipMarshall;
        }
        return body;
    }

    async function sendProFormaRequest(body) {
        const res = await fetch(SUPABASE_URL + '/functions/v1/send-pro-forma-email', {
            method: 'POST',
            headers: await getEdgeFunctionHeaders(),
            body: JSON.stringify(body)
        });
        if (!res.ok) {
            const text = await res.text();
            console.error('Pro forma email failed:', res.status, text);
        }
        return res;
    }

    window.buildProFormaRequest = buildProFormaRequest;
    window.sendProFormaRequest = sendProFormaRequest;
})();
