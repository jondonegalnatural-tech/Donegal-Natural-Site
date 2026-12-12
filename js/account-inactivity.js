// 90-day inactivity: sweep, login prompt, and staff notice.
(function () {
    function client() {
        if (window.supabaseClient) return window.supabaseClient;
        if (typeof supabaseClient !== 'undefined') return supabaseClient;
        return null;
    }

    function isEnabled(status) {
        var s = String(status || '').toLowerCase();
        return s === 'active' || s === 'approved';
    }

    function isInactivityRow(row) {
        return !!row && row.inactive_reason === 'inactivity' && !isEnabled(row.status);
    }

    function loginIsBlocked(rows) {
        var list = rows || [];
        if (!list.length) return false;
        var blocked = list.filter(isInactivityRow);
        var open = list.filter(function (row) { return isEnabled(row.status); });
        return blocked.length > 0 && open.length === 0;
    }

    function storeLabel(row) {
        return (row && (row.company || row.name || row.email)) || 'Store';
    }

    function escapeText(value) {
        return String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    async function sweep() {
        var db = client();
        if (!db || !db.rpc) return;
        var res = await db.rpc('deactivate_stale_approved_customers');
        if (res.error) console.warn('inactivity sweep:', res.error.message || res.error);
    }

    async function requestReactivation() {
        var db = client();
        if (!db || !db.rpc) throw new Error('Not signed in');
        var res = await db.rpc('request_account_reactivation');
        if (res.error) throw res.error;
        return Number(res.data) || 0;
    }

    async function notify(opts) {
        var db = client();
        if (!db) return;
        var sessionRes = await db.auth.getSession();
        if (!sessionRes.data || !sessionRes.data.session || !sessionRes.data.session.access_token) return;
        if (typeof getEdgeFunctionHeaders !== 'function') return;
        var stores = (opts && opts.stores) || [];
        var source = opts && opts.source;
        var lines = stores.map(function (row) {
            return [
                storeLabel(row),
                row.name && row.company ? ('Contact: ' + row.name) : '',
                row.email ? ('Email: ' + row.email) : '',
                row.salesman_email ? ('Salesman: ' + row.salesman_email) : '',
                row.last_login_at ? ('Last sign-in: ' + row.last_login_at) : 'Last sign-in: never'
            ].filter(Boolean).join('\n');
        }).join('\n\n');
        var subject = source === 'inquiry'
            ? 'Inactive account accepted on a new inquiry'
            : 'Reactivation requested after 90 days inactive';
        var intro = source === 'inquiry'
            ? 'An account deactivated after 90 days from its creation date, with no sign-in since then, was accepted on a new wholesale inquiry. The store is Active again.'
            : 'A customer signed in after their account was deactivated for inactivity and asked for reactivation approval. The account stays inactive until it is approved on the Inactive accounts list.';
        var text = intro + '\n\n' + lines + '\n';
        var recipients = ['support@donegalnatural.com', 'inquiry@donegalnatural.com'];
        stores.forEach(function (row) {
            var salesman = String((row && row.salesman_email) || '').toLowerCase().trim();
            if (salesman.indexOf('@') !== -1 && recipients.indexOf(salesman) === -1) {
                recipients.push(salesman);
            }
        });
        for (var i = 0; i < recipients.length; i++) {
            try {
                await fetch(SUPABASE_URL + '/functions/v1/send-customer-email', {
                    method: 'POST',
                    headers: await getEdgeFunctionHeaders(),
                    body: JSON.stringify({
                        to: recipients[i],
                        subject: subject,
                        text: text,
                        html: '<div style="font-family:Arial,sans-serif;white-space:pre-wrap;color:#3b2a1a;">' + escapeText(text) + '</div>'
                    })
                });
            } catch (err) {
                console.warn('inactivity notice:', err && err.message ? err.message : err);
            }
        }
    }

    function ensurePrompt() {
        var existing = document.getElementById('inactivity-login-prompt');
        if (existing) return existing;
        var wrap = document.createElement('div');
        wrap.id = 'inactivity-login-prompt';
        wrap.setAttribute('role', 'dialog');
        wrap.setAttribute('aria-modal', 'true');
        wrap.style.cssText = 'position:fixed;inset:0;z-index:80;background:rgba(30,20,10,0.55);display:none;align-items:center;justify-content:center;padding:1rem;';
        wrap.innerHTML =
            '<div style="background:#fff;border:3px solid #6B4423;border-radius:24px;max-width:28rem;width:100%;padding:1.5rem;">' +
                '<p style="margin:0 0 0.35rem;font-size:1.25rem;font-weight:700;color:#1E4D2B;">Account deactivated</p>' +
                '<p data-message style="margin:0 0 0.75rem;color:#6B4423;line-height:1.45;">Your account has been deactivated due to inactivity. Request reactivation approval, or cancel.</p>' +
                '<p data-stores style="margin:0 0 1rem;font-weight:700;color:#1E4D2B;"></p>' +
                '<div data-actions style="display:flex;flex-wrap:wrap;gap:0.5rem;">' +
                    '<button type="button" data-request style="flex:1;min-width:12rem;background:#1E4D2B;color:#d4b78f;border:2px solid #6B4423;border-radius:12px;padding:0.75rem 1rem;font-weight:700;cursor:pointer;">Request reactivation approval</button>' +
                    '<button type="button" data-cancel style="flex:1;min-width:8rem;background:#fff;color:#6B4423;border:2px solid #6B4423;border-radius:12px;padding:0.75rem 1rem;font-weight:700;cursor:pointer;">Cancel</button>' +
                '</div>' +
            '</div>';
        document.body.appendChild(wrap);
        return wrap;
    }

    function showPrompt(stores, handlers) {
        var panel = ensurePrompt();
        var message = panel.querySelector('[data-message]');
        var names = panel.querySelector('[data-stores]');
        var actions = panel.querySelector('[data-actions]');
        message.textContent = 'Your account has been deactivated due to inactivity. Request reactivation approval, or cancel.';
        names.textContent = (stores || []).map(storeLabel).join(', ');
        actions.innerHTML =
            '<button type="button" data-request style="flex:1;min-width:12rem;background:#1E4D2B;color:#d4b78f;border:2px solid #6B4423;border-radius:12px;padding:0.75rem 1rem;font-weight:700;cursor:pointer;">Request reactivation approval</button>' +
            '<button type="button" data-cancel style="flex:1;min-width:8rem;background:#fff;color:#6B4423;border:2px solid #6B4423;border-radius:12px;padding:0.75rem 1rem;font-weight:700;cursor:pointer;">Cancel</button>';
        actions.querySelector('[data-request]').onclick = function () {
            if (handlers && handlers.onRequest) handlers.onRequest(panel);
        };
        actions.querySelector('[data-cancel]').onclick = function () {
            if (handlers && handlers.onCancel) handlers.onCancel(panel);
        };
        panel.style.display = 'flex';
    }

    function showPromptResult(panel, text) {
        var message = panel.querySelector('[data-message]');
        var actions = panel.querySelector('[data-actions]');
        if (message) message.textContent = text;
        if (actions) {
            actions.innerHTML = '<button type="button" data-close style="flex:1;background:#1E4D2B;color:#d4b78f;border:2px solid #6B4423;border-radius:12px;padding:0.75rem 1rem;font-weight:700;cursor:pointer;">Close</button>';
        }
    }

    function hidePrompt() {
        var panel = document.getElementById('inactivity-login-prompt');
        if (panel) panel.style.display = 'none';
    }

    window.accountInactivity = {
        sweep: sweep,
        isInactivityRow: isInactivityRow,
        loginIsBlocked: loginIsBlocked,
        requestReactivation: requestReactivation,
        notify: notify,
        showPrompt: showPrompt,
        showPromptResult: showPromptResult,
        hidePrompt: hidePrompt
    };
})();
