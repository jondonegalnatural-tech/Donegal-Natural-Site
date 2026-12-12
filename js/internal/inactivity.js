// Internal portal list of accounts deactivated after 90 days without a sign-in.

function formatInactivityWhen(value) {
    if (!value) return 'Never';
    var date = new Date(value);
    if (isNaN(date.getTime())) return 'Never';
    return date.toLocaleString();
}

async function updateInactivityBadge() {
    var badge = document.getElementById('inactivity-badge');
    if (!badge || typeof supabaseClient === 'undefined' || !supabaseClient) return;
    var result = await supabaseClient
        .from('customers')
        .select('id', { count: 'exact', head: true })
        .eq('inactive_reason', 'inactivity');
    if (result.error) {
        console.warn('inactivity badge:', result.error.message);
        return;
    }
    var count = result.count || 0;
    badge.textContent = String(count);
    badge.classList.toggle('hidden', count === 0);
}

async function loadInactivityAccounts() {
    var list = document.getElementById('inactivity-account-list');
    var requestsEl = document.getElementById('inactivity-request-list');
    if (!list) return;
    list.innerHTML = '<p class="text-sm text-[#6B4423]">Loading…</p>';
    if (requestsEl) requestsEl.innerHTML = '';
    try {
        if (window.accountInactivity && window.accountInactivity.sweep) {
            await window.accountInactivity.sweep();
        }
        var accountsRes = await supabaseClient
            .from('customers')
            .select('id, name, company, email, salesman_email, created_at, last_login_at, deactivated_at, status, inactive_reason')
            .eq('inactive_reason', 'inactivity')
            .order('deactivated_at', { ascending: true });
        if (accountsRes.error) throw accountsRes.error;
        var requestsRes = await supabaseClient
            .from('account_reactivation_requests')
            .select('id, customer_id, email, company, customer_name, salesman_email, source, status, created_at')
            .eq('status', 'pending')
            .order('created_at', { ascending: false });
        if (requestsRes.error) throw requestsRes.error;

        var accounts = accountsRes.data || [];
        var requests = requestsRes.data || [];
        var pendingByCustomer = {};
        requests.forEach(function (row) {
            pendingByCustomer[String(row.customer_id)] = row;
        });

        if (requestsEl) {
            if (!requests.length) {
                requestsEl.innerHTML = '<p class="text-sm text-[#6B4423]">No reactivation requests waiting.</p>';
            } else {
                requestsEl.innerHTML = requests.map(function (row) {
                    var label = row.company || row.customer_name || row.email || 'Store';
                    var via = row.source === 'inquiry' ? 'New inquiry' : 'Signed in and requested approval';
                    return '<div class="border-2 border-[#c2410c] rounded-2xl p-4 bg-orange-50">' +
                        '<p class="font-bold text-[#1E4D2B]">' + escapeHtml(label) + '</p>' +
                        '<p class="text-sm text-[#6B4423]">' + escapeHtml(row.customer_name || '') + ' · ' + escapeHtml(row.email || '') + '</p>' +
                        '<p class="text-sm text-[#6B4423] mt-1">' + escapeHtml(via) + ' · ' + escapeHtml(formatInactivityWhen(row.created_at)) + '</p>' +
                        '<p class="text-sm text-[#6B4423]">Salesman: ' + escapeHtml(row.salesman_email || 'Unassigned') + '</p>' +
                        '<button type="button" class="mt-3 px-4 py-2 rounded-xl font-semibold text-sm" style="background:#1E4D2B;color:#d4b78f;border:2px solid #6B4423;" onclick="approveInactivityAccount(\'' + String(row.customer_id) + '\')">Approve reactivation</button>' +
                        '</div>';
                }).join('');
            }
        }

        if (!accounts.length) {
            list.innerHTML = '<p class="text-sm text-[#6B4423]">No accounts are inactive. A store is listed only after 90 days from its account date or pricing approval, whichever is later.</p>';
        } else {
            list.innerHTML = accounts.map(function (row) {
                var label = row.company || row.name || row.email || 'Store';
                var waiting = pendingByCustomer[String(row.id)] ? ' · reactivation requested' : '';
                return '<div class="border-2 border-[#6B4423] rounded-2xl p-4 bg-white">' +
                    '<p class="font-bold text-[#1E4D2B]">' + escapeHtml(label) + '</p>' +
                    '<p class="text-sm text-[#6B4423]">' + escapeHtml(row.name || '') + ' · ' + escapeHtml(row.email || '') + '</p>' +
                    '<p class="text-sm text-[#6B4423] mt-1">Account created: ' + escapeHtml(formatInactivityWhen(row.created_at)) + '</p>' +
                    '<p class="text-sm text-[#6B4423]">Last sign-in: ' + escapeHtml(formatInactivityWhen(row.last_login_at)) + '</p>' +
                    '<p class="text-sm text-[#6B4423]">Deactivated: ' + escapeHtml(formatInactivityWhen(row.deactivated_at)) + escapeHtml(waiting) + '</p>' +
                    '<p class="text-sm text-[#6B4423]">Salesman: ' + escapeHtml(row.salesman_email || 'Unassigned') + '</p>' +
                    '<button type="button" class="mt-3 px-4 py-2 rounded-xl font-semibold text-sm" style="background:#1E4D2B;color:#d4b78f;border:2px solid #6B4423;" onclick="approveInactivityAccount(\'' + String(row.id) + '\')">Approve reactivation</button>' +
                    '</div>';
            }).join('');
        }
        await updateInactivityBadge();
    } catch (err) {
        console.error(err);
        list.innerHTML = '<p class="text-sm text-red-700">Could not load inactive accounts.</p>';
    }
}

async function approveInactivityAccount(customerId) {
    if (!customerId) return;
    if (!confirm('Approve reactivation and set this account back to Active?')) return;
    var result = await supabaseClient.rpc('approve_account_reactivation', { p_customer_id: customerId });
    if (result.error) {
        alert('Could not approve reactivation.\n' + (result.error.message || ''));
        return;
    }
    if (typeof loadCustomers === 'function') await loadCustomers();
    await loadInactivityAccounts();
}

window.updateInactivityBadge = updateInactivityBadge;
window.loadInactivityAccounts = loadInactivityAccounts;
window.approveInactivityAccount = approveInactivityAccount;
