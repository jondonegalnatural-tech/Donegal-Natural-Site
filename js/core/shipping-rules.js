// Shared minimum-order and shipping rules for every portal.
// Change a cutoff here and the customer, salesman, and admin screens all follow it.

const WEST_OF_MISSISSIPPI_STATES = [
    'WA', 'OR', 'CA', 'NV', 'ID', 'MT', 'WY', 'UT', 'AZ', 'NM', 'CO',
    'ND', 'SD', 'NE', 'KS', 'OK', 'TX', 'MN', 'IA', 'MO', 'AR', 'LA',
    'AK', 'HI',
    'WASHINGTON', 'OREGON', 'CALIFORNIA', 'NEVADA', 'IDAHO', 'MONTANA',
    'WYOMING', 'UTAH', 'ARIZONA', 'NEW MEXICO', 'COLORADO',
    'NORTH DAKOTA', 'SOUTH DAKOTA', 'NEBRASKA', 'KANSAS', 'OKLAHOMA', 'TEXAS',
    'MINNESOTA', 'IOWA', 'MISSOURI', 'ARKANSAS', 'LOUISIANA',
    'ALASKA', 'HAWAII'
];

const MID_ATLANTIC_650_STATES = [
    'MD', 'NY', 'NJ', 'OH', 'WV',
    'MARYLAND', 'NEW YORK', 'NEW JERSEY', 'OHIO', 'WEST VIRGINIA'
];

const PA_UNDER_MINIMUM_COMPANIES = [
    'woof n tails',
    'woof n tails llc',
    'pet hq',
    'the feed store',
    'the feed store inc',
    'waggin wheels',
    'waggin wheels pet supply',
    'lukes pet supply',
    'hanoverdale agway',
    'lehmans',
    'lehmans feed store'
];

const BUCKIN_FREE_SHIPPING_AT = 1500;

function normalizeRuleName(value) {
    return String(value || '')
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function isPennsylvaniaLocation(text) {
    const t = (text || '').toUpperCase();
    return (
        t.includes('PENNSYLVANIA') ||
        t.includes(', PA') ||
        t.includes(' PA ') ||
        t.endsWith(' PA') ||
        t.includes(' PA,')
    );
}

function isFloridaLocation(text) {
    const t = (text || '').toUpperCase();
    return (
        t.includes('FLORIDA') ||
        t.includes(', FL') ||
        t.includes(' FL ') ||
        t.endsWith(' FL') ||
        t.includes(' FL,')
    );
}

function isWestOfMississippiLocation(text) {
    const t = (text || '').toUpperCase();
    return WEST_OF_MISSISSIPPI_STATES.some(function (state) {
        if (state.length === 2) {
            return (
                t.includes(', ' + state) ||
                t.includes(' ' + state + ' ') ||
                t.endsWith(' ' + state) ||
                t.includes(' ' + state + ',')
            );
        }
        return t.includes(state);
    });
}

function isMidAtlantic650Location(text) {
    const t = (text || '').toUpperCase();
    return MID_ATLANTIC_650_STATES.some(function (state) {
        if (state.length === 2) {
            return (
                t.includes(', ' + state) ||
                t.includes(' ' + state + ' ') ||
                t.endsWith(' ' + state) ||
                t.includes(' ' + state + ',')
            );
        }
        return t.includes(state);
    });
}

function customerRuleNames(customer) {
    if (!customer || typeof customer !== 'object') return [];
    return [customer.company, customer.name, customer.customer_company, customer.customer_name]
        .map(normalizeRuleName)
        .filter(Boolean);
}

function isBuckinCustomer(customer) {
    return customerRuleNames(customer).some(function (name) {
        return name.indexOf('buckin') !== -1;
    });
}

function isPennsylvaniaMinimumException(customer) {
    const names = customerRuleNames(customer);
    return names.some(function (name) {
        return PA_UNDER_MINIMUM_COMPANIES.some(function (allowed) {
            return name === allowed || name.indexOf(allowed) !== -1;
        });
    });
}

function actorCanBypassOrderMinimum() {
    try {
        const user = JSON.parse(localStorage.getItem('currentUser') || 'null') || {};
        const original = JSON.parse(localStorage.getItem('originalAdminUser') || 'null') || {};
        const emails = [user.email, user.username, original.email, original.username]
            .map(function (value) { return String(value || '').toLowerCase().trim(); });
        return emails.some(function (email) {
            return email === 'jackerman@donegalnatural.com' ||
                email === 'jon.donegalnatural@gmail.com';
        });
    } catch (e) {
        return false;
    }
}

function shippingZoneFor(locationText, customer) {
    const loc = locationText || '';
    if (isPennsylvaniaLocation(loc)) {
        return {
            key: 'pa',
            label: 'Pennsylvania',
            minimum: 200,
            halfAt: null,
            freeAt: 200
        };
    }
    if (isFloridaLocation(loc)) {
        return {
            key: 'fl',
            label: 'Florida',
            minimum: 250,
            halfAt: 250,
            freeAt: 400
        };
    }
    if (isWestOfMississippiLocation(loc)) {
        return {
            key: 'west',
            label: 'west of the Mississippi',
            minimum: 250,
            halfAt: 250,
            freeAt: isBuckinCustomer(customer) ? BUCKIN_FREE_SHIPPING_AT : 2000
        };
    }
    return {
        key: 'east',
        label: 'east of the Mississippi',
        minimum: 250,
        halfAt: 250,
        freeAt: 1500
    };
}

function orderMinimumFor(locationText, customer) {
    if (actorCanBypassOrderMinimum()) return 0;
    const zone = shippingZoneFor(locationText, customer);
    if (zone.key === 'pa' && isPennsylvaniaMinimumException(customer)) return 0;
    return zone.minimum;
}

function evaluateFreeShipping(subtotal, locationText, customer) {
    const amount = Number(subtotal) || 0;
    const zone = shippingZoneFor(locationText, customer);
    const free = amount >= zone.freeAt;
    const half = !free && zone.halfAt != null && amount >= zone.halfAt;
    const remainingToFree = Math.max(0, zone.freeAt - amount);
    const nextAt = half || zone.halfAt == null ? zone.freeAt : zone.halfAt;
    const remainingToNext = Math.max(0, nextAt - amount);
    let reason;
    if (free) {
        reason = 'Free shipping: $' + zone.freeAt.toLocaleString() + '+ in ' + zone.label;
    } else if (half) {
        reason = 'Half freight unlocked in ' + zone.label;
    } else if (zone.halfAt != null) {
        reason = 'Half freight at $' + zone.halfAt.toFixed(2) + ' in ' + zone.label;
    } else {
        reason = 'Free shipping at $' + zone.freeAt.toFixed(2) + ' in ' + zone.label;
    }
    return {
        free: free,
        half: half,
        threshold: free || half ? zone.freeAt : nextAt,
        freeAt: zone.freeAt,
        halfAt: zone.halfAt,
        minimum: zone.minimum,
        zoneLabel: zone.label,
        remaining: remainingToNext,
        remainingToFree: remainingToFree,
        reason: reason,
        declaration: free
            ? 'Free shipping'
            : (half ? 'Half freight' : 'Shipping charged')
    };
}

function shippingPolicyText(locationText, customer) {
    const loc = locationText || '';
    if (!loc) return 'Add a shipping address to see your shipping policy.';
    const zone = shippingZoneFor(loc, customer);
    const minimum = orderMinimumFor(loc, customer);
    let text;
    if (zone.key === 'pa') {
        text = 'Your location: <strong>Pennsylvania</strong>. Minimum order <strong>$200.00</strong>. Free shipping on orders of <strong>$200.00+</strong>.';
        if (isPennsylvaniaMinimumException(customer) && !actorCanBypassOrderMinimum()) {
            text += ' This store may place an order under $200.00.';
        }
    } else if (zone.halfAt != null) {
        const halfTop = (zone.freeAt - 0.01).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        text = 'Your region: <strong>' + zone.label + '</strong>. Minimum order <strong>$' + zone.minimum.toFixed(2) + '</strong>. Half freight <strong>$' + zone.halfAt.toFixed(0) + '–$' + halfTop + '</strong>. Free shipping <strong>$' + zone.freeAt.toLocaleString() + '+</strong>.';
    } else {
        text = 'Your region: <strong>' + zone.label + '</strong>.';
    }
    if (minimum === 0 && actorCanBypassOrderMinimum()) {
        text += ' Jonathan can place an order for any dollar amount.';
    }
    return text;
}

function shippingLegendRows() {
    return [
        { region: 'Pennsylvania', rule: '$200 minimum · $200+ Free' },
        { region: 'Florida', rule: '$250 minimum · $250–$399.99 half freight · $400+ Free' },
        { region: 'East of Mississippi', rule: '$250 minimum · $250–$1,499.99 half freight · $1,500+ Free' },
        { region: 'West of Mississippi', rule: '$250 minimum · $250–$1,999.99 half freight · $2,000+ Free' },
        { region: 'Buckin Good Antler Chews', rule: 'West of the Mississippi · free shipping at $1,500+' }
    ];
}

function renderFreeShippingLegend() {
    const body = document.getElementById('free-shipping-legend-body');
    if (!body) return;
    body.innerHTML = shippingLegendRows().map(function (row, index) {
        const shade = index % 2 === 1 ? ' bg-[#f8f4eb]' : '';
        return '<tr class="border-t border-[#d4b78f]' + shade + '">' +
            '<td class="p-3 font-semibold">' + row.region + '</td>' +
            '<td class="p-3">' + row.rule + '</td>' +
            '</tr>';
    }).join('');
}

function orderMeetsMinimum(subtotal, locationText, customer) {
    return (Number(subtotal) || 0) + 0.0001 >= orderMinimumFor(locationText, customer);
}

function minimumOrderMessage(subtotal, locationText, customer) {
    const minimum = orderMinimumFor(locationText, customer);
    const left = Math.max(0, minimum - (Number(subtotal) || 0));
    return 'This order must total at least $' + minimum.toFixed(2) + '.\nAdd $' + left.toFixed(2) + ' more to submit.';
}

if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', renderFreeShippingLegend);
}

window.WEST_OF_MISSISSIPPI_STATES = WEST_OF_MISSISSIPPI_STATES;
window.isPennsylvaniaLocation = isPennsylvaniaLocation;
window.isFloridaLocation = isFloridaLocation;
window.isWestOfMississippiLocation = isWestOfMississippiLocation;
window.isMidAtlantic650Location = isMidAtlantic650Location;
window.isBuckinCustomer = isBuckinCustomer;
window.isPennsylvaniaMinimumException = isPennsylvaniaMinimumException;
window.actorCanBypassOrderMinimum = actorCanBypassOrderMinimum;
window.shippingZoneFor = shippingZoneFor;
window.orderMinimumFor = orderMinimumFor;
window.evaluateFreeShipping = evaluateFreeShipping;
window.shippingPolicyText = shippingPolicyText;
window.renderFreeShippingLegend = renderFreeShippingLegend;
window.orderMeetsMinimum = orderMeetsMinimum;
window.minimumOrderMessage = minimumOrderMessage;
