// Multi-location stores: group "Dog Gone Holistic - Brandon" with the other
// Dog Gone Holistic locations, and put that store's own address on invoices.

const STORE_LOCATION_BLOCK = {
    supply: 1, supplies: 1, and: 1, pet: 1, pets: 1, healthy: 1, market: 1,
    bakery: 1, grooming: 1, inc: 1, llc: 1, company: 1, foods: 1, food: 1,
    boutique: 1, spa: 1, hospital: 1, natural: 1, naturals: 1
};

const CONSUMER_EMAIL_DOMAINS = {
    'gmail.com': 1, 'yahoo.com': 1, 'hotmail.com': 1, 'outlook.com': 1,
    'aol.com': 1, 'icloud.com': 1, 'me.com': 1, 'live.com': 1, 'msn.com': 1,
    'comcast.net': 1, 'verizon.net': 1, 'bellsouth.net': 1, 'att.net': 1,
    'sbcglobal.net': 1, 'ymail.com': 1, 'proton.me': 1, 'protonmail.com': 1
};

function normalizeStoreKey(value) {
    return String(value || '')
        .toLowerCase()
        .replace(/[’‘]/g, "'")
        .replace(/'/g, '')
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function splitStoreLabel(company) {
    const raw = String(company || '').trim();
    if (!raw) return null;
    const match = raw.match(/^(.*?)\s+[-—–]\s*(.+)$/) || raw.match(/^(.*?)\s*[-—–]\s+(.+)$/);
    if (!match) return null;
    const brand = String(match[1] || '').trim();
    const location = String(match[2] || '').trim();
    if (!brand || !location) return null;
    if (normalizeStoreKey(brand).split(' ').length < 2) return null;
    return { brand: brand, location: location };
}

function remainderAllowed(companyKey, brandKey) {
    if (!brandKey || !companyKey) return false;
    if (companyKey === brandKey) return true;
    if (companyKey.indexOf(brandKey + ' ') !== 0) return false;
    const first = companyKey.slice(brandKey.length + 1).split(' ')[0];
    return !STORE_LOCATION_BLOCK[first];
}

function leadingOriginal(company, brandKey) {
    const words = String(company || '').trim().split(/\s+/);
    const acc = [];
    for (let i = 0; i < words.length; i++) {
        if (/^[-—–]$/.test(words[i])) break;
        acc.push(words[i]);
        if (normalizeStoreKey(acc.join(' ')) === brandKey) return acc.join(' ');
    }
    return acc.join(' ');
}

function trailingOriginal(company, brandKey) {
    const words = String(company || '').trim().split(/\s+/);
    let key = '';
    let i = 0;
    for (; i < words.length; i++) {
        if (/^[-—–]$/.test(words[i])) {
            i += 1;
            break;
        }
        key = normalizeStoreKey((key ? key + ' ' : '') + words[i]);
        if (key === brandKey) {
            i += 1;
            break;
        }
        if (brandKey.indexOf(key) !== 0) return '';
    }
    while (i < words.length && /^[-—–]$/.test(words[i])) i += 1;
    return words.slice(i).join(' ').trim();
}

function customerEmailDomain(customer) {
    const email = String((customer && customer.email) || '').toLowerCase().trim();
    const at = email.lastIndexOf('@');
    if (at < 0) return '';
    const domain = email.slice(at + 1);
    if (!domain || CONSUMER_EMAIL_DOMAINS[domain]) return '';
    return domain;
}

function cleanLocation(location) {
    let words = String(location || '').trim().split(/\s+/).filter(Boolean);
    if (words.length > 1 && STORE_LOCATION_BLOCK[normalizeStoreKey(words[0])]) {
        words = words.slice(1);
        while (words.length && /^[-—–]$/.test(words[0])) words = words.slice(1);
    }
    return words.join(' ').trim();
}

function commonWordPrefix(a, b) {
    const aw = String(a || '').split(' ');
    const bw = String(b || '').split(' ');
    const out = [];
    for (let i = 0; i < aw.length && i < bw.length; i++) {
        if (!aw[i] || aw[i] !== bw[i]) break;
        out.push(aw[i]);
    }
    return out.join(' ');
}

function buildStoreBrandIndex(customers) {
    const rows = [];
    (customers || []).forEach(function (c) {
        const company = String((c && (c.company || c.customer_company || c.name)) || '').trim();
        if (!company) return;
        const split = splitStoreLabel(company);
        rows.push({
            company: company,
            key: normalizeStoreKey(split ? split.brand : company),
            fullKey: normalizeStoreKey(company),
            split: split
        });
    });

    const labels = {};
    function remember(key, label) {
        if (!key || !label) return;
        if (!labels[key] || String(label).length < String(labels[key]).length) labels[key] = label;
    }

    const dashCount = {};
    rows.forEach(function (row) {
        if (!row.split) return;
        const key = normalizeStoreKey(row.split.brand);
        if (key.split(' ').length < 2) return;
        dashCount[key] = (dashCount[key] || 0) + 1;
        remember(key, row.split.brand);
    });

    const prefixes = {};
    for (let i = 0; i < rows.length; i++) {
        for (let j = i + 1; j < rows.length; j++) {
            const prefix = commonWordPrefix(rows[i].fullKey, rows[j].fullKey);
            if (prefix.split(' ').length < 2) continue;
            if (!remainderAllowed(rows[i].fullKey, prefix) || !remainderAllowed(rows[j].fullKey, prefix)) continue;
            const left = rows[i].fullKey.slice(prefix.length).trim();
            const right = rows[j].fullKey.slice(prefix.length).trim();
            if (left === right) continue;
            prefixes[prefix] = true;
        }
    }

    const keys = {};
    const forceKeys = {};
    Object.keys(dashCount).forEach(function (key) {
        if (dashCount[key] >= 2) keys[key] = labels[key];
    });
    Object.keys(prefixes).forEach(function (key) {
        if (!labels[key]) {
            const sample = rows.find(function (row) {
                return row.fullKey === key || row.fullKey.indexOf(key + ' ') === 0;
            });
            labels[key] = sample ? leadingOriginal(sample.company, key) : key;
        }
        keys[key] = labels[key];
    });

    // Same company email domain, such as @barklife.com, is one business.
    const domainGroups = {};
    (customers || []).forEach(function (customer) {
        const domain = customerEmailDomain(customer);
        const company = String((customer && (customer.company || customer.name)) || '').trim();
        if (!domain || !company) return;
        if (!domainGroups[domain]) domainGroups[domain] = [];
        domainGroups[domain].push(company);
    });
    Object.keys(domainGroups).forEach(function (domain) {
        const names = domainGroups[domain];
        if (names.length < 2) return;
        let prefix = normalizeStoreKey(names[0]);
        for (let i = 1; i < names.length; i++) {
            prefix = commonWordPrefix(prefix, normalizeStoreKey(names[i]));
        }
        if (prefix.split(' ').length < 2) return;
        const differentLine = names.some(function (name) {
            const key = normalizeStoreKey(name);
            if (key === prefix || key.indexOf(prefix + ' ') !== 0) return key !== prefix;
            const first = key.slice(prefix.length + 1).split(' ')[0];
            return first === 'supply' || first === 'supplies' || first === 'and';
        });
        if (differentLine) return;
        const sample = names.slice().sort(function (a, b) {
            return a.length - b.length;
        })[0];
        remember(prefix, leadingOriginal(sample, prefix));
        keys[prefix] = labels[prefix];
        forceKeys[prefix] = true;
    });

    return Object.keys(keys).map(function (key) {
        return { key: key, label: keys[key], force: !!forceKeys[key] };
    }).sort(function (a, b) {
        return b.key.length - a.key.length;
    });
}

function storeIdentity(customer, brands) {
    const company = String((customer && (customer.company || customer.customer_company)) || '').trim();
    const contact = String((customer && (customer.name || customer.customer_name || customer.customer)) || '').trim();
    const source = company || contact;
    const fullKey = normalizeStoreKey(source);
    const split = splitStoreLabel(source);
    let brandKey = split ? normalizeStoreKey(split.brand) : fullKey;
    let location = split ? split.location : '';

    let match = (brands || []).find(function (brand) {
        if (brandKey === brand.key || fullKey === brand.key) return true;
        if (fullKey.indexOf(brand.key + ' ') !== 0) return false;
        return brand.force || remainderAllowed(fullKey, brand.key);
    });
    if (match) {
        const forced = (brands || []).find(function (brand) {
            return brand.force && (fullKey === brand.key || fullKey.indexOf(brand.key + ' ') === 0);
        });
        if (forced) match = forced;
    }

    if (match && (fullKey === match.key || brandKey === match.key || match.force || remainderAllowed(fullKey, match.key))) {
        brandKey = match.key;
        if (split && normalizeStoreKey(split.brand) === match.key) location = split.location;
        else if (fullKey === match.key) location = '';
        else location = trailingOriginal(source, match.key);
        if (match.force) location = cleanLocation(location);
    }

    let brand = source;
    if (match && normalizeStoreKey(match.label) === brandKey) brand = match.label;
    else if (split && normalizeStoreKey(split.brand) === brandKey) brand = split.brand;
    else brand = leadingOriginal(source, brandKey) || source;

    let person = contact;
    const slashAt = person.lastIndexOf('/');
    if (slashAt >= 0) person = person.slice(slashAt + 1).trim();

    return {
        brand: brand,
        location: location,
        contact: person,
        brandKey: normalizeStoreKey(brand),
        locationKey: normalizeStoreKey(location),
        contactKey: normalizeStoreKey(contact)
    };
}

function storeContactLine(identity) {
    const contact = identity && identity.contact;
    if (!contact) return '';
    const key = normalizeStoreKey(contact);
    if (!key || key === identity.brandKey) return '';
    if (key === normalizeStoreKey((identity.brand || '') + ' ' + (identity.location || ''))) return '';
    if (identity.brandKey && key.indexOf(identity.brandKey) === 0) return '';
    return contact;
}

function storeListLabel(customer, brands) {
    const identity = storeIdentity(customer, brands);
    const main = identity.location ? (identity.brand + ' — ' + identity.location) : identity.brand;
    const contact = storeContactLine(identity);
    return contact ? (main + ' · ' + contact) : (main || contact || '');
}

function compareStores(a, b, brands) {
    const left = storeIdentity(a, brands);
    const right = storeIdentity(b, brands);
    const byBrand = left.brandKey.localeCompare(right.brandKey);
    if (byBrand) return byBrand;
    const byLocation = left.locationKey.localeCompare(right.locationKey);
    if (byLocation) return byLocation;
    return left.contactKey.localeCompare(right.contactKey);
}

function sortStores(list, brandPool) {
    const brands = buildStoreBrandIndex(brandPool || list || []);
    return (list || []).slice().sort(function (a, b) {
        return compareStores(a, b, brands);
    });
}

function stripAddressPrefix(text, hints) {
    let raw = String(text || '').replace(/\r\n/g, '\n').trim();
    const ordered = (hints || []).filter(Boolean).slice().sort(function (a, b) {
        return String(b).length - String(a).length;
    });
    ordered.forEach(function (hint) {
        const hintKey = normalizeStoreKey(hint);
        const rawKey = normalizeStoreKey(raw);
        if (!hintKey || rawKey.indexOf(hintKey) !== 0) return;
        raw = trailingOriginal(raw.replace(/\n/g, ' '), hintKey);
    });
    return String(raw || '').replace(/^[-—–,\s]+/, '').trim();
}

function cleanAddressLines(text, hints) {
    const stripped = stripAddressPrefix(text, hints);
    if (!stripped) return [];
    return stripped.split('\n').map(function (line) {
        return line.trim();
    }).filter(Boolean);
}

function structuredShipLines(row) {
    if (!row) return [];
    const street = String(row.address_line1 || '').trim();
    const city = [row.city, row.state].filter(Boolean).join(', ');
    const cityZip = (city + (row.zip ? ' ' + String(row.zip).trim() : '')).trim();
    return [street, cityZip].filter(Boolean);
}

async function customerShipLines(customerId) {
    if (!customerId || typeof supabaseClient === 'undefined' || !supabaseClient) return [];
    if (!window._customerShipById) {
        window._customerShipById = {};
        try {
            const { data, error } = await supabaseClient
                .from('customer_shipping_addresses')
                .select('customer_id, address_line1, city, state, zip, is_default');
            if (!error) {
                (data || []).forEach(function (row) {
                    const id = String(row.customer_id);
                    const prev = window._customerShipById[id];
                    if (!prev || row.is_default) window._customerShipById[id] = row;
                });
            }
        } catch (err) {
            console.warn('customer shipping addresses:', err);
        }
    }
    return structuredShipLines(window._customerShipById[String(customerId)]);
}

function findInvoiceCustomer(order, pool) {
    const rows = pool || [];
    const id = order && (order.customerId || order.customer_id);
    if (id) {
        const byId = rows.find(function (c) { return c && String(c.id) === String(id); });
        if (byId) return byId;
    }
    const email = String((order && (order.customerEmail || order.customer_email)) || '').trim().toLowerCase();
    if (email) {
        const byEmail = rows.filter(function (c) {
            return String((c && c.email) || '').trim().toLowerCase() === email;
        });
        if (byEmail.length === 1) return byEmail[0];
    }
    const name = String((order && (order.customer || order.customer_name)) || '').trim().toLowerCase();
    if (name) {
        const byName = rows.filter(function (c) {
            return String((c && c.name) || '').trim().toLowerCase() === name;
        });
        if (byName.length === 1) return byName[0];
    }
    return null;
}

async function resolveInvoiceCustomer(order) {
    const pool = []
        .concat((typeof allCustomers !== 'undefined' && allCustomers) ? allCustomers : [])
        .concat(window._salesmanCustomers || []);
    const found = findInvoiceCustomer(order, pool);
    if (found) return found;
    if (typeof supabaseClient === 'undefined' || !supabaseClient) return null;
    const id = order && (order.customerId || order.customer_id);
    if (id) {
        const { data } = await supabaseClient.from('customers').select('*').eq('id', id).maybeSingle();
        if (data) return data;
    }
    const email = String((order && (order.customerEmail || order.customer_email)) || '').trim();
    if (email) {
        const { data } = await supabaseClient.from('customers').select('*').ilike('email', email).limit(2);
        if (data && data.length === 1) return data[0];
    }
    return null;
}

function invoiceHtmlLines(lines) {
    return (lines || []).filter(Boolean).map(function (line) {
        return '<p style="white-space:pre-line;margin:0;">' + escapeHtml(line) + '</p>';
    }).join('');
}

async function fillInvoiceBillShip(order, customer) {
    const billEl = document.getElementById('inv-bill-to');
    const shipEl = document.getElementById('inv-ship-to');
    if (!billEl && !shipEl) return;
    const row = customer || null;
    const pool = []
        .concat((typeof allCustomers !== 'undefined' && allCustomers) ? allCustomers : [])
        .concat(window._salesmanCustomers || [])
        .concat(row ? [row] : []);
    const brands = buildStoreBrandIndex(pool);
    const identity = storeIdentity(row || {
        company: (order && (order.customerCompany || order.customer_company)) || '',
        name: (order && (order.customer || order.customer_name)) || ''
    }, brands);
    const label = identity.location ? (identity.brand + ' — ' + identity.location) : (identity.brand || '—');
    const contact = storeContactLine(identity);
    const phoneRaw = (row && (row.phone || row.customer_phone)) || (order && (order.customerPhone || order.customer_phone)) || '';
    const phone = phoneRaw
        ? (typeof formatPhoneDisplay === 'function' ? formatPhoneDisplay(phoneRaw) : phoneRaw)
        : '';
    const email = (order && (order.customerEmail || order.customer_email)) || (row && row.email) || '';
    const hints = [identity.brand, identity.location, label, row && row.company, row && row.name, identity.contact];
    const billingText = (row && (row.billingAddress || row.billing_address)) || '';
    const shippingText = (row && (row.shippingAddress || row.shipping_address)) || '';
    const structured = await customerShipLines(row && row.id);
    const billingLines = cleanAddressLines(billingText, hints);
    const shippingLines = structured.length ? structured : cleanAddressLines(shippingText, hints);
    const sameAddress = normalizeStoreKey(billingText) && normalizeStoreKey(billingText) === normalizeStoreKey(shippingText);
    const billAddress = (sameAddress && structured.length) ? structured : (billingLines.length ? billingLines : shippingLines);
    const billLines = [label, contact, phone || email].concat(billAddress).filter(Boolean);
    const shipLines = [label].concat(shippingLines).filter(Boolean);
    if (billEl) billEl.innerHTML = invoiceHtmlLines(billLines) || '—';
    if (shipEl) shipEl.innerHTML = invoiceHtmlLines(shipLines) || '—';
}

async function formattedCustomerAddress(customer, which) {
    if (!customer) return '';
    const brands = buildStoreBrandIndex([customer]);
    const identity = storeIdentity(customer, brands);
    const hints = [identity.brand, identity.location, customer.company, customer.name];
    if (which !== 'billing') {
        const structured = await customerShipLines(customer.id);
        if (structured.length) return structured.join('\n');
    }
    const text = which === 'billing'
        ? (customer.billingAddress || customer.billing_address || customer.shippingAddress || customer.shipping_address || '')
        : (customer.shippingAddress || customer.shipping_address || customer.billingAddress || customer.billing_address || '');
    return cleanAddressLines(text, hints).join('\n');
}
