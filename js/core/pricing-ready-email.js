// Shared pricing-ready letter and send rules for admin and salesman.
(function () {
    const BLOCKED_INTERNAL_EMAILS = [
        'jackerman@donegalnatural.com',
        'support@donegalnatural.com',
        'orders@donegalnatural.com',
        'inquiry@donegalnatural.com',
        'billing@donegalnatural.com',
        'info@donegalnatural.com',
        'noreply@donegalnatural.com'
    ];

    function isBlockedInternalEmail(email) {
        const e = String(email || '').toLowerCase().trim();
        if (!e || e.indexOf('@') === -1) return true;
        return BLOCKED_INTERNAL_EMAILS.indexOf(e) !== -1;
    }

    async function logPricingReadyEmail(entry) {
        if (typeof logPortalEmail === 'function') {
            await logPortalEmail(entry);
            return;
        }
        try {
            const user = JSON.parse(localStorage.getItem('currentUser') || '{}');
            const row = {
                email_type: entry.email_type || 'pricing_ready',
                status: entry.status || 'sent',
                to_email: String(entry.to_email || '').toLowerCase().trim(),
                to_name: entry.to_name || '',
                subject: entry.subject || '',
                body_preview: String(entry.body_preview || '').slice(0, 500),
                error: entry.error || null,
                related_customer_id: entry.related_customer_id || null,
                store_names: entry.store_names || '',
                sent_by_email: user.email || user.username || '',
                sent_at: entry.status === 'sent' ? new Date().toISOString() : null
            };
            const client = window.supabaseClient;
            if (!client) return;
            const { error } = await client.from('email_log').insert(row);
            if (error) console.warn('email_log insert:', error.message);
        } catch (e) {
            console.warn('email_log insert:', e);
        }
    }

    async function notifyCustomerPricingReady(customer) {
        const email = String((customer && customer.email) || '').toLowerCase().trim();
        const name = (customer && (customer.name || customer.company)) || 'there';
        const company = (customer && (customer.company || customer.name)) || '';
        if (!email || email.indexOf('@') === -1) return;
        if (isBlockedInternalEmail(email)) return;

        let storeNames = [];
        try {
            const { data: storeRows } = await supabaseClient
                .from('customers')
                .select('name, company, email, pricing_approved_at')
                .ilike('email', email)
                .not('pricing_approved_at', 'is', null);
            const seen = {};
            (storeRows || []).forEach(function (row) {
                const label = String(row.company || row.name || '').trim();
                if (!label) return;
                const key = label.toLowerCase();
                if (seen[key]) return;
                seen[key] = true;
                storeNames.push(label);
            });
        } catch (e) {
            storeNames = [];
        }
        if (!storeNames.length && company) storeNames = [company];
        const storeLine = storeNames.join(', ');
        const storeHtml = storeNames.map(function (s) { return escapeHtml(s); }).join(', ');
        const multi = storeNames.length > 1;

        const subject = 'Your Donegal Natural wholesale pricing is ready';
        const text =
            'Hello ' + name + ',\n\n' +
            'Your wholesale pricing is now viewable in your Donegal Natural account.\n\n' +
            (multi
                ? ('Stores on this login: ' + storeLine + '.\n\n')
                : (storeLine ? ('Store: ' + storeLine + '.\n\n') : '')) +
            'Sign in at https://www.donegalnaturaldogtreats.com/login-portal.html\n' +
            (multi
                ? 'After you sign in, use Ordering as and Change, then Active Store on Account, to switch locations. Each store has its own prices.\n\n'
                : 'Open the wholesale portal to see case sizes and prices.\n\n') +
            'Questions: support@donegalnatural.com\n\n' +
            'Thank you,\nDonegal Natural Dog Treats';
        const html =
            '<div style="font-family:Arial,sans-serif;color:#3b2a1a;line-height:1.5">' +
            '<p style="font-size:16px;font-weight:700;color:#1E4D2B;margin:0 0 12px">Donegal Natural Dog Treats</p>' +
            '<p>Hello ' + escapeHtml(name) + ',</p>' +
            '<p>Your wholesale pricing is now viewable in your Donegal Natural account.</p>' +
            (storeHtml
                ? ('<p>' + (multi ? 'Stores on this login: ' : 'Store: ') + '<strong>' + storeHtml + '</strong>.</p>')
                : '') +
            '<p>Sign in at <a href="https://www.donegalnaturaldogtreats.com/login-portal.html">the wholesale login</a>.</p>' +
            (multi
                ? '<p>After you sign in, use <strong>Ordering as</strong> and <strong>Change</strong>, then <strong>Active Store</strong> on Account, to switch locations. Each store has its own prices.</p>'
                : '<p>Open the wholesale portal to see case sizes and prices.</p>') +
            '<p>Questions: <a href="mailto:support@donegalnatural.com">support@donegalnatural.com</a></p>' +
            '<p>Thank you,<br>Donegal Natural Dog Treats</p>' +
            '</div>';

        const logBase = {
            email_type: 'pricing_ready',
            to_email: email,
            to_name: name,
            subject: subject,
            store_names: storeLine,
            related_customer_id: customer && customer.id ? customer.id : null
        };

        try {
            const fnRes = await fetch(SUPABASE_URL + '/functions/v1/send-customer-email', {
                method: 'POST',
                headers: await getEdgeFunctionHeaders(),
                body: JSON.stringify({ to: email, subject: subject, html: html, text: text })
            });
            const fnText = await fnRes.text();
            let fnData = null;
            try { fnData = JSON.parse(fnText); } catch (e) { fnData = { error: fnText || 'Empty response' }; }
            const ok = fnRes.ok && !(fnData && fnData.error);
            await logPricingReadyEmail(Object.assign({}, logBase, {
                status: ok ? 'sent' : 'failed',
                error: ok ? null : ((fnData && fnData.error) || ('HTTP ' + fnRes.status))
            }));
            if (!ok) console.warn('pricing ready email:', fnRes.status, fnText);
        } catch (err) {
            const message = err && err.message ? err.message : String(err);
            console.warn('pricing ready email:', message);
            await logPricingReadyEmail(Object.assign({}, logBase, {
                status: 'failed',
                error: message
            }));
        }
    }

    window.BLOCKED_INTERNAL_EMAILS = BLOCKED_INTERNAL_EMAILS;
    window.isBlockedInternalEmail = isBlockedInternalEmail;
    window.notifyCustomerPricingReady = notifyCustomerPricingReady;
})();
