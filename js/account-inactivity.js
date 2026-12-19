// Badge for how long a store has gone without a sign-in.
// The account stays Active. The label is the tier reached: 30, 60, 90, 180, or 365.
(function () {
    var TIERS = [365, 180, 90, 60, 30];

    function field(customer, snake, camel) {
        if (!customer) return null;
        if (customer[snake]) return customer[snake];
        if (customer[camel]) return customer[camel];
        return null;
    }

    function storeInactivityTier(customer) {
        var last = field(customer, 'last_login_at', 'lastLoginAt');
        var created = field(customer, 'created_at', 'createdAt');
        var approved = field(customer, 'pricing_approved_at', 'pricingApprovedAt');
        var anchor = null;
        if (last) {
            anchor = new Date(last);
        } else {
            var times = [created, approved].map(function (value) {
                var ms = value ? new Date(value).getTime() : 0;
                return ms && !isNaN(ms) ? ms : 0;
            }).filter(function (ms) { return ms > 0; });
            if (!times.length) return null;
            anchor = new Date(Math.max.apply(null, times));
        }
        if (!anchor || isNaN(anchor.getTime())) return null;
        var days = Math.floor((Date.now() - anchor.getTime()) / 86400000);
        for (var i = 0; i < TIERS.length; i++) {
            if (days >= TIERS[i]) return TIERS[i];
        }
        return null;
    }

    function storeInactivityBadgeHtml(customer) {
        var tier = storeInactivityTier(customer);
        if (!tier) return '';
        return '<span style="display:inline-block;background:#fff7ed;color:#c2410c;border:1.5px solid #c2410c;font-size:0.7rem;font-weight:700;padding:0.15rem 0.5rem;border-radius:999px;margin-left:0.4rem;vertical-align:middle;white-space:nowrap;">' +
            tier + ' days inactive</span>';
    }

    window.storeInactivityTier = storeInactivityTier;
    window.storeInactivityBadgeHtml = storeInactivityBadgeHtml;
})();
