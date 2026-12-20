// Shared new-product alert date. Product lists stay portal-specific.
(function () {
    const NEW_PRODUCT_ALERT_START = '2026-08-10T00:00:00.000Z';

    function newProductAlertStorageKey(email) {
        const clean = String(email || '').toLowerCase().trim();
        return clean ? ('newProductAlertSeenAt_' + clean) : null;
    }

    function newProductAlertLastSeen(key) {
        if (!key) return NEW_PRODUCT_ALERT_START;
        return localStorage.getItem(key) || NEW_PRODUCT_ALERT_START;
    }

    function markNewProductAlertSeen(key) {
        if (key) localStorage.setItem(key, new Date().toISOString());
    }

    async function fetchNewActiveProducts(lastSeen) {
        const { data, error } = await supabaseClient
            .from('products')
            .select('name, category, case_size, unit_price, created_at')
            .eq('active', true)
            .gt('created_at', lastSeen || NEW_PRODUCT_ALERT_START)
            .order('created_at', { ascending: false });
        if (error) throw error;
        return data || [];
    }

    function newProductAlertItemHtml(product) {
        const p = product || {};
        const price = p.unit_price != null ? ('$' + Number(p.unit_price).toFixed(2)) : '';
        const cs = p.case_size ? (' · ' + p.case_size) : '';
        const escape = typeof escapeHtml === 'function' ? escapeHtml : function (value) { return String(value || ''); };
        return '<li><strong>' + escape(p.name || '') + '</strong>' +
            (p.category ? (' <span class="text-[#6B4423]">(' + escape(p.category) + escape(cs) + ')</span>') : '') +
            (price ? (' — ' + escape(price)) : '') + '</li>';
    }

    function renderNewProductAlertList(list, products) {
        if (!list) return;
        list.innerHTML = (products || []).map(newProductAlertItemHtml).join('');
    }

    window.NEW_PRODUCT_ALERT_START = NEW_PRODUCT_ALERT_START;
    window.newProductAlertStorageKeyForEmail = newProductAlertStorageKey;
    window.newProductAlertLastSeen = newProductAlertLastSeen;
    window.markNewProductAlertSeen = markNewProductAlertSeen;
    window.fetchNewActiveProducts = fetchNewActiveProducts;
    window.renderNewProductAlertList = renderNewProductAlertList;
})();
