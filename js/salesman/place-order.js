// Salesman portal — place order, packaging, and out-of-stock labels.
let currentPlaceOrderCustomer = null;

let placeOrderItems = [];

let placeOrderTargetOrder = null;

let placeOrderOpenOrders = [];

function openWalkInPlaceOrder() {
    if (window._assortmentOnlySeat === true) {
        alert('This account can only view the assortment. Orders cannot be placed.');
        return;
    }
    if (!canPlaceOpenOrder()) {
        alert('Open orders are placed from the Internal portal only.');
        return;
    }
    currentPlaceOrderCustomer = { id: null, walkIn: true, name: '' };
    placeOrderItems = [];
    const nameEl = document.getElementById('place-order-customer-name');
    if (nameEl) nameEl.textContent = 'Walk-in / open order';
    const shipEl = document.getElementById('place-order-shipping');
    const shipWrap = document.getElementById('place-order-shipping-wrap');
    if (shipWrap) shipWrap.classList.add('hidden');
    const walk = document.getElementById('place-order-walkin-fields');
    if (walk) walk.classList.remove('hidden');
    placeOrderTargetOrder = null;
    placeOrderOpenOrders = [];
    const targetWrap = document.getElementById('place-order-target-wrap');
    if (targetWrap) targetWrap.classList.add('hidden');
    ['po-walkin-name','po-walkin-company','po-walkin-email','po-walkin-phone','po-walkin-street','po-walkin-city','po-walkin-state','po-walkin-zip','po-walkin-commission'].forEach(function (id) {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    const totalEl = document.getElementById('place-order-total');
    if (totalEl) totalEl.textContent = '$0.00';
    const list = document.getElementById('place-order-items-list');
    if (list) list.innerHTML = '';
    const skipWrap = document.getElementById('po-skip-marshall-wrap');
    if (skipWrap) skipWrap.classList.toggle('hidden', !isJonathanActing());
    const skipCb = document.getElementById('po-skip-marshall');
    if (skipCb) skipCb.checked = false;
    const modal = document.getElementById('place-order-modal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
    }
}

function placeOrderDraftKey(customer) {
    const seat = (typeof getOperatingSalesmanEmail === 'function')
        ? String(getOperatingSalesmanEmail() || '').toLowerCase().trim()
        : '';
    const id = customer && customer.id ? String(customer.id) : '';
    if (!seat || !id) return '';
    return 'salesmanPlaceOrderDraft_' + seat + '_' + id;
}

function persistPlaceOrderDraft() {
    const customer = (currentPlaceOrderCustomer && typeof currentPlaceOrderCustomer === 'object')
        ? currentPlaceOrderCustomer
        : null;
    const key = placeOrderDraftKey(customer);
    if (!key) return;
    const notes = (document.getElementById('place-order-notes')?.value || '').trim();
    if (!placeOrderItems.length && !notes) {
        try { localStorage.removeItem(key); } catch (e) {}
        return;
    }
    const payload = {
        customerId: String(customer.id),
        notes: notes,
        items: (placeOrderItems || []).map(function (item) {
            return {
                name: item.name,
                displayName: item.displayName || '',
                quantity: item.quantity || 1,
                caseSize: item.caseSize || '',
                unitPrice: item.unitPrice,
                displayPrice: item.displayPrice || '',
                isMarketPrice: !!item.isMarketPrice
            };
        })
    };
    try { localStorage.setItem(key, JSON.stringify(payload)); } catch (e) {}
}

function loadPlaceOrderDraft(customer) {
    const key = placeOrderDraftKey(customer);
    if (!key) return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const data = JSON.parse(raw);
        if (!data || !Array.isArray(data.items)) return null;
        return data;
    } catch (e) {
        return null;
    }
}

function clearPlaceOrderDraft(customer) {
    const key = placeOrderDraftKey(customer);
    if (!key) return;
    try { localStorage.removeItem(key); } catch (e) {}
}

// TFTPP packaging helpers live in js/core/packaging.js

function togglePlaceOrderPackaging(index, field, on) {
    if (!placeOrderItems[index]) return;
    placeOrderItems[index][field] = !!on;
    if (typeof persistPlaceOrderDraft === 'function') persistPlaceOrderDraft();
}

async function placeOrderForCustomer(customerName) {
    if (window._assortmentOnlySeat === true ||
        (typeof salesmanSeatCanTransact === 'function' && !(await salesmanSeatCanTransact()))) {
        alert('This account can only view the assortment. Orders cannot be placed.');
        return;
    }
    const walk = document.getElementById('place-order-walkin-fields');
    if (walk) walk.classList.add('hidden');
    const shipWrap = document.getElementById('place-order-shipping-wrap');
    if (shipWrap) shipWrap.classList.remove('hidden');
    const targetWrapOpen = document.getElementById('place-order-target-wrap');
    if (targetWrapOpen) targetWrapOpen.classList.remove('hidden');
    // Prefer full customer object when available so shipping/email work
    let customerObj = null;
    if (typeof customerName === 'object' && customerName) {
        customerObj = customerName;
        currentPlaceOrderCustomer = customerName;
    } else {
        const nameStr = String(customerName || '').trim();
        currentPlaceOrderCustomer = nameStr;
        const pool = []
            .concat(window._salesmanCustomers || [])
            .concat((typeof myCustomers !== 'undefined' && Array.isArray(myCustomers)) ? myCustomers : [])
            .concat((typeof allCustomers !== 'undefined' && Array.isArray(allCustomers)) ? allCustomers : []);
        customerObj = pool.find(c =>
            (c.name || '').trim().toLowerCase() === nameStr.toLowerCase()
        ) || null;
        if (customerObj) currentPlaceOrderCustomer = customerObj;
    }

    placeOrderItems = [];
    window._placeOrderBrianPrices = {};
    const draft = loadPlaceOrderDraft(customerObj || currentPlaceOrderCustomer);
    const priceCustomer = (typeof currentPlaceOrderCustomer === 'object' && currentPlaceOrderCustomer)
        ? currentPlaceOrderCustomer
        : customerObj;
    if (priceCustomer && typeof loadBrianPlaceOrderPrices === 'function') {
       await loadBrianPlaceOrderPrices(priceCustomer);
    }
    if (typeof searchPlaceOrderProducts === 'function') searchPlaceOrderProducts();

    const displayName = (typeof currentPlaceOrderCustomer === 'object' && currentPlaceOrderCustomer)
        ? (currentPlaceOrderCustomer.name || customerName || '')
        : String(customerName || '');

    const nameEl = document.getElementById("place-order-customer-name");
    if (nameEl) nameEl.textContent = displayName;

    const shipEl = document.getElementById("place-order-shipping");
    if (shipEl) {
        const c = (typeof currentPlaceOrderCustomer === 'object' && currentPlaceOrderCustomer)
            ? currentPlaceOrderCustomer
            : customerObj;
        const formatted = (c && typeof formattedCustomerAddress === 'function')
            ? await formattedCustomerAddress(c, 'shipping')
            : '';
        shipEl.textContent = formatted
            || (c?.shipping_address || c?.shippingAddress || '').trim()
            || 'No shipping address on file';
    }

    const totalEl = document.getElementById("place-order-total");
    if (totalEl) totalEl.textContent = '$0.00';

    if (typeof searchPlaceOrderProducts === 'function') searchPlaceOrderProducts();

    const notesEl = document.getElementById("place-order-notes");
    if (notesEl) notesEl.value = (draft && draft.notes) ? draft.notes : "";
    if (draft && draft.items && draft.items.length) {
        placeOrderItems = draft.items.map(function (item) {
            return {
                name: item.name,
                displayName: item.displayName || item.name,
                quantity: item.quantity || 1,
                caseSize: item.caseSize || '',
                unitPrice: item.unitPrice,
                displayPrice: item.displayPrice || '',
                isMarketPrice: !!item.isMarketPrice
            };
        });
    }

    renderPlaceOrderItems();
    await loadPlaceOrderTargets(customerObj || currentPlaceOrderCustomer);

    const skipWrap = document.getElementById('po-skip-marshall-wrap');
    if (skipWrap) skipWrap.classList.toggle('hidden', !isJonathanActing());
    const skipCb = document.getElementById('po-skip-marshall');
    if (skipCb) skipCb.checked = false;

    const modal = document.getElementById("place-order-modal");
    if (modal) modal.classList.remove("hidden");
}

window.addEventListener('pagehide', function () {
    if (typeof persistPlaceOrderDraft === 'function') persistPlaceOrderDraft();
});

function hidePlaceOrderModal(opts) {
    if (!(opts && opts.discard)) persistPlaceOrderDraft();
    const modal = document.getElementById("place-order-modal");
    if (modal) {
        modal.classList.add("hidden");
        modal.style.display = '';
    }
    currentPlaceOrderCustomer = null;
    placeOrderItems = [];
    placeOrderTargetOrder = null;
    placeOrderOpenOrders = [];
}

async function loadPlaceOrderPhotos() {
    if (window._placeOrderPhotosLoaded) return;
    window._placeOrderPhotos = [];
    try {
        const { data, error } = await supabaseClient
            .from('product_images')
            .select('family_key, linked_family_key, scope, variant_name, is_card_hero, sort_order, storage_path')
            .order('sort_order', { ascending: true });
        if (error) throw error;
        window._placeOrderPhotos = data || [];
        window._placeOrderPhotosLoaded = true;
    } catch (err) {
        console.warn('loadPlaceOrderPhotos:', err);
    }
}

function placeOrderPhotoFamilyAlias(name) {
    const n = String(name || '')
        .toLowerCase()
        .replace(/[“”"]/g, '')
        .replace(/&/g, ' and ')
        .replace(/\s+/g, ' ')
        .trim();
    // Most-specific first — mirrors wholesale combined-group / gallery family ids
    if (/peanut butter.*rollio|pb[ -]?rollio/.test(n)) return 'pb-rollio';
    if (/phat.*rollio|rollio.*phat/.test(n)) return 'phat-rollio';
    if (/honey.*rollio/.test(n)) return 'honey-rollio';
    if (/vanilla.*rollio/.test(n)) return 'vanilla-rollio';
    if (/natural.*rollio/.test(n)) return 'natural-rollio';
    if (/regular.*rollio|(?:^| )rollio\b/.test(n)) return 'regular-rollio';
    if (/cheek slab/.test(n)) return 'cheek-slabs';
    if (/chunky.*cheek|cheek.*chunky/.test(n)) return 'chunky-bulk';
    if (/green line|monster green/.test(n)) return 'green-line';
    if (/bully cane/.test(n)) return 'bully-canes';
    if (/braided bully/.test(n)) return 'braided-bully';
    if (/euro bully/.test(n)) return 'euro-bully';
    if (/bully pieces/.test(n)) return 'bully-pieces';
    if (/beef jerky/.test(n)) return 'beef-jerky';
    if (/turkey jerky stuffed|elky jerky stuffed|venison.*stuffed buffalo|stuffed buffalo bone|peanut butter stuffed buffalo/.test(n)) {
        return 'jerky-jerky-stuffed-bones';
    }
    if (/turkey jerky/.test(n)) return 'turkey-jerky';
    if (/chicken jerky/.test(n)) return 'chicken-jerky';
    if (/elky training/.test(n)) return 'elky-training';
    if (/elky jerky|elky sticks/.test(n)) return 'elky-jerky';
    if (/venison/.test(n)) return 'venison-jerky';
    if (/hairy beef ear|hairy cow ear/.test(n)) return 'hairy-beef-ears';
    if (/buffalo ear|magna buffalo ear/.test(n)) return 'buffalo-ears';
    if (/pig ear/.test(n)) return 'pig-ears';
    if (/lamb ear/.test(n)) return 'lamb-ears';
    if (/rabbit ear|bunny ear/.test(n)) return 'rabbit-ears';
    if (/rabbit feet|bunny feet/.test(n)) return 'rabbit-feet';
    if (/cow ear/.test(n)) return 'cow-ears';
    if (/duck neck/.test(n)) return 'duck-necks';
    if (/duck head/.test(n)) return 'duck-heads';
    if (/duck feet|duck foot/.test(n)) return 'duck-and-goose-duck-feet';
    if (/goose neck/.test(n)) return 'duck-and-goose-goose-neck';
    if (/chicken feet/.test(n)) return 'chicken-feet';
    if (/ox tail|magna.*ox/.test(n)) return 'magna-ox';
    if (/super meaty beef tendon|beef tendon/.test(n)) return 'super-meaty-beef-tendons-bulk';
    if (/paddywack/.test(n)) return 'paddywack';
    if (/corium|collagen stick|beef wrapped/.test(n)) {
        return (/12/.test(n) ? '12-beef-wrapped-corium-sticks-bulk' : '6-beef-wrapped-corium-sticks-bulk');
    }
    if (/trachea/.test(n)) {
        if (/piece/.test(n)) return 'trachea-pieces';
        return (/12|10-13/.test(n) ? '10-13-beef-trachea' : '5-6-beef-trachea');
    }
    if (/beef lung|lung flip/.test(n)) return (/packaged|bag|oz/.test(n) ? 'packaged-items-beef-lung' : 'beef-beef-lung');
    if (/lamb lung/.test(n)) return 'lamb-lung';
    if (/buffalo horn/.test(n)) return 'buffalo-buffalo-horns';
    if (/rams horn|ram'?s horn/.test(n)) return 'horns-rams-horn';
    if (/buffalo knuckle|buffalo bone|meaty buffalo/.test(n)) return 'buffalo-knuckle';
    if (/femur/.test(n)) return 'femur';
    if (/hide donut|braided usa hide/.test(n)) return 'hide-donuts';
    if (/pressed ring/.test(n)) return 'pressed-ring';
    if (/pressed/.test(n)) return 'pressed-bones';
    if (/retriever/.test(n)) return (/vanilla/.test(n) ? 'retrievers-vanilla-flavored-retriever' : 'retrievers-usa-white-hide-retriever');
    if (/munchy|twisty/.test(n)) return 'twisty-q-s-and-natural-munchy-sticks-munch-stick';
    if (/buffalo bite/.test(n)) return 'buffalo-knuckle';
    return '';
}

function placeOrderPhotoRowForFamily(rows, family) {
    if (!family) return null;
    return rows.find(function (row) {
        return (row.family_key === family || row.linked_family_key === family) && row.is_card_hero;
    }) || rows.find(function (row) {
        return row.family_key === family || row.linked_family_key === family;
    }) || null;
}

function placeOrderPhotoFuzzyFamily(rows, productKey) {
    if (!productKey || !rows || !rows.length) return null;
    let best = null;
    let bestScore = 0;
    const seen = {};
    rows.forEach(function (row) {
        const family = String(row.family_key || '');
        if (!family || seen[family]) return;
        seen[family] = true;
        const label = family.replace(/-/g, ' ').replace(/\b(and|items|bulk|packaged)\b/g, ' ').replace(/\s+/g, ' ').trim();
        if (!label || label.length < 4) return;
        // Require the distinctive phrase to appear in the product name
        if (productKey.indexOf(label) === -1) {
            // Also try without leading category prefixes like "beef " / "duck and goose "
            const parts = label.split(' ').filter(Boolean);
            if (parts.length < 2) return;
            const tail = parts.slice(-2).join(' ');
            if (productKey.indexOf(tail) === -1) return;
            if (tail.length <= bestScore) return;
            bestScore = tail.length;
            best = family;
            return;
        }
        if (label.length > bestScore) {
            bestScore = label.length;
            best = family;
        }
    });
    return best;
}

function placeOrderPhotoUrl(name) {
    const product = String(name || '')
        .replace(/^\d+\s*pack,\s*/i, '')
        .replace(/^\d+(?:-\d+)?\s*["”]?\s*/i, '')
        .replace(/\bcollagen\b/ig, 'corium')
        .replace(/\s*\((?:bulk|display)\)\s*$/i, '')
        .trim();
    const slug = product.toLowerCase()
        .replace(/[“”"]/g, '')
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48);
    const key = product.toLowerCase().replace(/[“”"]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
    const alias = placeOrderPhotoFamilyAlias(name) || placeOrderPhotoFamilyAlias(product);
    const candidates = [];
    if (alias) candidates.push(alias);
    if (slug) candidates.push(slug);
    // Strip trailing packaging tokens that are not part of gallery family keys
    if (slug) {
        candidates.push(slug.replace(/-(?:bulk|display)$/i, ''));
    }
    const rows = window._placeOrderPhotos || [];
    let hit = null;
    for (let i = 0; i < candidates.length && !hit; i++) {
        hit = placeOrderPhotoRowForFamily(rows, candidates[i]);
    }
    if (!hit) {
        const fuzzy = placeOrderPhotoFuzzyFamily(rows, key);
        if (fuzzy) hit = placeOrderPhotoRowForFamily(rows, fuzzy);
    }
    if (!hit) {
        hit = rows.find(function (row) {
            const variant = String(row.variant_name || '').toLowerCase().replace(/[“”"]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
            return variant && variant === key;
        });
    }
    const path = hit && hit.storage_path;
    if (path && path !== 'COMING_SOON' && String(path).indexOf('COMING_SOON/') !== 0 && /\.(jpe?g|png|webp|gif)$/i.test(path)) {
        try {
            const pub = supabaseClient.storage.from('product-photos').getPublicUrl(path);
            if (pub && pub.data && pub.data.publicUrl) return pub.data.publicUrl;
        } catch (err) {}
    }
    // Local media fallbacks — same coverage wholesale catalog uses when gallery misses
    const rules = [
        { match: /thin green line/i, file: 'Green Line Bully Stick (Full picture).jpg' },
        { match: /regular green line/i, file: 'Green Line Reg Bully Stick.jpg' },
        { match: /green line|monster/i, file: 'Green Line Bully Stick (Full picture).jpg' },
        { match: /bully cane/i, file: 'Bully Canes .jpg' },
        { match: /braided bully/i, file: 'Braided Bully (Full Picture).jpg' },
        { match: /12.?[”"].*euro bully/i, file: 'Euro Bully Stick 12in .jpg' },
        { match: /euro bully/i, file: 'Euro Bully Stick 6 in. .jpg' },
        { match: /chicken jerky/i, file: 'Chicken Jerky (Full Shot).jpg' },
        { match: /turkey jerky stuffed|stuffed buffalo/i, file: 'Stuffed Buffalo Bone (End Shot).jpg' },
        { match: /turkey jerky/i, file: 'Turkey Jerky (Full Shot).jpg' },
        { match: /elky.*stuffed buffalo/i, file: 'Elk Jerky Stuffed Buffalo Bone (Close up of Jerky).jpg' },
        { match: /elky training/i, file: 'Jerky Squares Full Product shot.jpg' },
        { match: /elky jerky|elky sticks/i, file: 'Elky Sticks  (Full Shot).jpg' },
        { match: /beef jerky/i, file: 'Elky Sticks  (Full Shot).jpg' },
        { match: /hairy beef ear|hairy cow ear/i, file: 'Hairy Cow Ears (Full Product).jpg' },
        { match: /vanilla cow ear/i, file: 'Vanilla Cow Ear (Full Shot).jpg' },
        { match: /buffalo ear/i, file: 'Buffalo Ears (Full Product Shot).jpg' },
        { match: /pig ear/i, file: 'Pig Ear (Full Shot).jpg' },
        { match: /rabbit ear|bunny ear/i, file: 'Rabbitt ears (full product).jpg' },
        { match: /rabbit feet|bunny feet/i, file: 'Rabbit Feet (Full Product Shot).jpg' },
        { match: /cow ear/i, file: 'Vanilla Cow Ear (Full Shot).jpg' },
        { match: /peanut butter.*rollio/i, file: 'Peanut Butter Rollio (Full Shot).jpg' },
        { match: /honey smoked phat.*rollio|phat.*honey/i, file: 'Honey Smoked Phat Rollio (Full Shot).jpg' },
        { match: /vanilla phat.*rollio|phat.*vanilla/i, file: 'Vanilla Phat Rollio 6 in. .jpg' },
        { match: /phat.*rollio/i, file: 'Phat Rollio (Full Shot).jpg' },
        { match: /honey smoked.*rollio/i, file: 'Honey Smoked Rollio (Upright).jpg' },
        { match: /vanilla.*rollio/i, file: 'Vanilla Rollio.jpg' },
        { match: /rollio/i, file: 'Regular Rollio 12in. (Full Product).jpg' },
        { match: /cheek slab/i, file: 'Beef Cheek Slab (Full Shot).jpg' },
        { match: /chunky cheek/i, file: 'Chunky Chow Cheek Pieces.jpg' },
        { match: /duck neck/i, file: 'Duck Neck (full shot).jpg' },
        { match: /duck head/i, file: 'Duck heads (Full Shot).jpg' },
        { match: /duck feet|duck foot/i, file: 'Duck Feet (Multiple).jpg' },
        { match: /goose neck/i, file: 'Goose Neck (Full Shot).jpg' },
        { match: /chicken feet/i, file: 'Chicken Feet (full Shot).jpg' },
        { match: /super meaty beef tendon/i, file: 'Super Meaty Beef Tendons.jpg' },
        { match: /corium|collagen/i, file: 'Beef Wrapped Corium (Full Shot).jpg' },
        { match: /paddywack/i, file: 'Beef Tendon 6in. (Full Shot).jpg' },
        { match: /beef lung|lung flip/i, file: 'Beef Lung (Full Poduct).jpg' },
        { match: /lamb lung/i, file: 'Lamb Lung (Full Product).jpg' },
        { match: /trachea/i, file: 'Beef Trachea 12in (Full Product).jpg' },
        { match: /buffalo horn/i, file: 'Buffalo Horn.jpg' },
        { match: /rams horn|ram'?s horn/i, file: 'Rams Horn (Full Product).jpg' },
        { match: /buffalo knuckle|meaty buffalo bone/i, file: 'Buffalo End Bone (Full Product) .jpg' },
        { match: /femur/i, file: 'Large Femur Bone (Full Product).jpg' },
        { match: /hide donut|braided usa hide|pressed ring/i, file: 'Large Hide Ring (Full Product).jpg' }
    ];
    const raw = product;
    const rule = rules.find(function (item) { return item.match.test(raw); });
    return rule ? encodeURI('media/' + rule.file) : '';
}

function searchPlaceOrderProducts() {
    const searchEl = document.getElementById("place-order-product-search");
    const resultsEl = document.getElementById("place-order-product-results");
    if (!searchEl || !resultsEl) return;

    if (!window._placeOrderPhotosLoaded) loadPlaceOrderPhotos().then(searchPlaceOrderProducts);
    const term = (searchEl.value || "").toLowerCase().trim();
    const sheetMap = window._placeOrderBrianPrices || {};
    const sheetNames = Object.keys(sheetMap);
    if (!sheetNames.length) {
        const emptyMsg = currentPlaceOrderCustomer
            ? 'No products on this pricing sheet.'
            : 'Choose a customer first to see that salesman\'s items.';
        resultsEl.innerHTML = '<p class="p-3 text-sm text-[#6B4423]">' + emptyMsg + '</p>';
        resultsEl.classList.remove("hidden");
        return;
    }

    const hideCase = typeof isBrianAssignedCustomer === 'function'
        && isBrianAssignedCustomer(currentPlaceOrderCustomer);

    const brianCustomer = isBrianSeatCustomer(currentPlaceOrderCustomer);
    const rows = [];
    sheetNames.forEach(function (name) {
        // Brian place-order search is the loaded sheet only — never the full catalog.
        if (brianCustomer && !isBrianPlaceOrderProductAllowed(name)) return;
        const nick = (typeof salesmanDisplayName === 'function')
            ? salesmanDisplayName(name) : name;
        const hay = (name + ' ' + nick).toLowerCase();
        if (term && hay.indexOf(term) === -1) return;
        const catalog = (typeof PRODUCT_CATALOG !== 'undefined')
            ? PRODUCT_CATALOG.find(function (p) { return p && p.name === name; })
            : null;
        const packCats = (typeof brianPackCategories === 'function')
            ? (brianPackCategories(nick) || brianPackCategories(name))
            : null;
        let category = (packCats && packCats[0]) || (catalog && catalog.category) || '';
        const n = String(nick || name || '').toLowerCase();
        if (!category) {
            if (n.indexOf('bully') !== -1 || n.indexOf('thin green') !== -1) category = 'Bully Sticks';
            else if (n.indexOf('jerky') !== -1 || n.indexOf('elky') !== -1) category = 'Jerky';
            else if (n.indexOf('ear') !== -1) category = 'Ears';
            else if (n.indexOf('lung') !== -1 || n.indexOf('trachea') !== -1) category = 'Beef';
            else category = 'Other';
        }
        rows.push({
            name: name,
            nick: nick,
            category: category,
            caseSize: (catalog && catalog.caseSize) || '',
            unitPrice: Number(sheetMap[name])
        });
    });
    rows.sort(function (a, b) {
        const ca = String(a.category || 'Other').localeCompare(String(b.category || 'Other'));
        if (ca) return ca;
        return String(a.nick || a.name).localeCompare(String(b.nick || b.name));
    });

    if (!rows.length) {
        resultsEl.innerHTML = '<p class="p-3 text-sm text-[#6B4423]">No products found.</p>';
        resultsEl.classList.remove("hidden");
        return;
    }

    let lastCat = '';
    resultsEl.innerHTML = rows.map(function (p, idx) {
        const oos = typeof isSalesmanOos === 'function' && isSalesmanOos(p.name);
        const oosText = oos ? (salesmanOosLabel(p.name) || 'Out of stock') : '';
        const price = isFinite(p.unitPrice)
            ? ((typeof formatMoneyWithUnit === 'function')
                ? formatMoneyWithUnit(p.unitPrice, p.name).replace('/ea.', ' each')
                : ('$' + p.unitPrice.toFixed(2) + ' each'))
            : '';
        const qtyUnit = (typeof isSoldByThePound === 'function' && isSoldByThePound(p.name)) ? ' lbs' : '';
        const safeName = encodeURIComponent(p.name);
        const cat = p.category || 'Other';
        const header = (cat !== lastCat)
            ? '<div class="px-3 py-2 bg-[#1E4D2B] text-[#d4b78f] text-sm font-bold sticky top-0">' + escapeHtml(cat) + '</div>'
            : '';
        lastCat = cat;
        return header + (
            '<div class="px-3 py-2 border-b border-[#d4b78f] flex items-center gap-3">' +
            (placeOrderPhotoUrl(p.nick || p.name)
                ? '<img src="' + placeOrderPhotoUrl(p.nick || p.name) + '" alt="" loading="lazy" decoding="async" style="width:56px;height:56px;object-fit:contain;border-radius:8px;background:#f8f4eb;flex:0 0 auto;">'
                : '<div style="width:56px;height:56px;border-radius:8px;background:#e7e2d8;flex:0 0 auto;"></div>') +
            '<div class="flex-1 min-w-0">' +
            '<p class="text-sm font-semibold brand-green">' + escapeHtml(p.nick) + '</p>' +
            (hideCase || !p.caseSize ? '' : ('<p class="text-xs text-[#6B4423]">' + escapeHtml(p.caseSize) + '</p>')) +
            (oos ? ('<p class="text-xs font-semibold text-red-700">' + escapeHtml(oosText) + '</p>') : '') +
            '</div>' +
            '<p class="text-sm font-semibold brand-green whitespace-nowrap">' + escapeHtml(price) + '</p>' +
            '<input type="number" min="1" value="1" class="w-16 border-2 border-[#6B4423] rounded-lg px-2 py-1 text-sm" id="po-grid-qty-' + idx + '">' +
            (qtyUnit ? ('<span class="text-xs text-[#6B4423]">' + qtyUnit.trim() + '</span>') : '') +
            '<button type="button" class="px-3 py-1 text-xs font-semibold rounded-lg bg-[#1E4D2B] text-[#d4b78f]" ' +
            'onclick="addProductToPlaceOrderQty(decodeURIComponent(\'' + safeName + '\'), (document.getElementById(\'po-grid-qty-' + idx + '\')||{}).value)">' +
            (oos ? 'Add OOS' : 'Add') + '</button>' +
            '</div>'
        );
    }).join('');
    resultsEl.classList.remove("hidden");
}

function addProductToPlaceOrderQty(name, rawQty) {
    const qty = Math.max(1, parseInt(rawQty, 10) || 1);
    if (typeof addProductToPlaceOrder !== 'function') return;
    addProductToPlaceOrder(name);
    const last = placeOrderItems && placeOrderItems.find(function (i) { return i.name === name; });
    if (last && qty > 1) {
        last.quantity = (last.quantity || 1) + (qty - 1);
        if (typeof renderPlaceOrderItems === 'function') renderPlaceOrderItems();
    }
}

var salesmanOosMap = {};

function isSalesmanOos(name) {
    var row = salesmanOosMap[name];
    return !!(row && row.is_out_of_stock);
}

function formatOosDisplayDate(value) {
    var raw = String(value || '').slice(0, 10);
    var parts = raw.split('-');
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return raw;
    return parts[1] + '/' + parts[2] + '/' + String(parts[0]).slice(-2);
}

function salesmanOosLabel(name) {
    var row = salesmanOosMap[name];
    if (!row || !row.is_out_of_stock) return '';
    var eta = row.estimated_back_at ? String(row.estimated_back_at).slice(0, 10) : '';
    return eta ? ('Out of Stock: Expected in stock date ' + formatOosDisplayDate(eta)) : 'Out of Stock';
}

async function loadSalesmanOutOfStock() {
    salesmanOosMap = {};
    try {
        var { data, error } = await supabaseClient
            .from('product_stock_status')
            .select('product_name, is_out_of_stock, estimated_back_at')
            .eq('is_out_of_stock', true);
        if (error) throw error;
        (data || []).forEach(function (row) {
            salesmanOosMap[row.product_name] = row;
        });
    } catch (err) {
        console.warn('loadSalesmanOutOfStock:', err);
    }
}

const BRIAN_SEAT_EMAIL = 'donegaldogtreats@gmail.com';

function getOperatingSalesmanEmail() {
    try {
        const user = JSON.parse(localStorage.getItem('currentUser') || 'null') || {};
        const viewAs = String(user.viewAsSalesmanEmail || localStorage.getItem('viewAsSalesmanEmail') || '').toLowerCase().trim();
        if (viewAs) return viewAs;
        return String(user.email || '').toLowerCase().trim();
    } catch (e) {
        return '';
    }
}

function getOperatingSalesmanName() {
    try {
        const user = JSON.parse(localStorage.getItem('currentUser') || 'null') || {};
        const viewAs = String(user.viewAsSalesmanEmail || localStorage.getItem('viewAsSalesmanEmail') || '').toLowerCase().trim();
        const viewAsName = String(user.viewAsSalesmanName || localStorage.getItem('viewAsSalesmanName') || '').trim();
        if (viewAs && viewAsName) return viewAsName;
        if (viewAs === BRIAN_SEAT_EMAIL) return 'Brian Frohne';
        if (viewAs) return viewAsName || viewAs;
        return user.fullName || user.name || 'Salesman';
    } catch (e) {
        return 'Salesman';
    }
}

function isBrianAssignedCustomer(customer) {
    const email = String((customer && (customer.salesman_email || customer.salesmanEmail)) || '').toLowerCase().trim();
    const seat = getOperatingSalesmanEmail() || BRIAN_SEAT_EMAIL;
    return !!email && email === seat;
}

function isBrianSeatCustomer(customer) {
    const email = String((customer && (customer.salesman_email || customer.salesmanEmail)) || '').toLowerCase().trim();
    return email === BRIAN_SEAT_EMAIL;
}

function normalizeSheetProductName(name) {
    if (typeof normalizeProductName === 'function') return normalizeProductName(name);
    return String(name || '')
        .toLowerCase()
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/,/g, '')
        .replace(/\bcrunch\b/g, 'crunchy')
        .replace(/\bbunny\b/g, 'rabbit')
        .replace(/\b10-pack of /g, '10-pack ')
        .replace(/\s+/g, ' ')
        .trim();
}

function rememberBrianPlaceOrderAllowList(prices) {
    const keys = Object.keys(prices || {});
    window._brianPlaceOrderAllowedNames = new Set(keys.map(normalizeSheetProductName));
}

function clearBrianPlaceOrderAllowList() {
    window._brianPlaceOrderAllowedNames = null;
}

function isBrianPlaceOrderProductAllowed(name) {
    if (!isBrianSeatCustomer(currentPlaceOrderCustomer)) return true;
    const allowed = window._brianPlaceOrderAllowedNames;
    if (!allowed) return false;
    return allowed.has(normalizeSheetProductName(name));
}

function sheetNameForPlaceOrder(productName) {
    const sheetMap = window._placeOrderBrianPrices || {};
    if (!productName) return '';
    if (Object.prototype.hasOwnProperty.call(sheetMap, productName)) return productName;
    const want = normalizeSheetProductName(productName);
    return Object.keys(sheetMap).find(function (key) {
        return normalizeSheetProductName(key) === want;
    }) || '';
}

function salesmanDisplayName(catalogName) {
    const map = window._placeOrderDisplayNames || {};
    if (!catalogName) return '';
    let nick = String((map && map[catalogName]) || '').replace(/\s+/g, ' ').trim();
    if (!nick && map && typeof normalizeProductName === 'function') {
        const want = normalizeProductName(catalogName);
        Object.keys(map).some(function (key) {
            if (normalizeProductName(key) !== want) return false;
            nick = String(map[key] || '').replace(/\s+/g, ' ').trim();
            return !!nick;
        });
    }
    return nick || catalogName || '';
}

function orderLineDisplayName(item) {
    const nick = String((item && item.displayName) || '').replace(/\s+/g, ' ').trim();
    if (nick) return nick;
    const catalog = (item && (item.product || item.name)) || '';
    return salesmanDisplayName(catalog) || catalog || 'Item';
}

function resolvePlaceOrderPrice(product) {
    const name = product && product.name;
    const map = window._placeOrderBrianPrices;
    if (name && map && typeof map === 'object') {
        const raw = map[name];
        if (raw != null && raw !== '') {
            const n = Number(raw);
            if (!isNaN(n)) {
                return {
                    unitPrice: n,
                    isMarketPrice: !!(product && product.isMarketPrice),
                    displayPrice: (typeof withPriceUnit === 'function')
                        ? withPriceUnit(name, '$' + n.toFixed(2))
                        : ('$' + n.toFixed(2))
                };
            }
        }
    }
    if (product && product.isMarketPrice) {
        return { unitPrice: null, isMarketPrice: true, displayPrice: 'Market Price' };
    }
    return {
        unitPrice: Number(product && product.unitPrice),
        isMarketPrice: false,
        displayPrice: (typeof withPriceUnit === 'function')
            ? withPriceUnit(product && product.name, '$' + Number(product && product.unitPrice).toFixed(2))
            : ('$' + Number(product && product.unitPrice).toFixed(2))
    };
}

async function loadBrianPlaceOrderPrices(customer) {
    window._placeOrderBrianPrices = {};
    window._placeOrderDisplayNames = {};
    window._placeOrderHiddenPrices = {};
    clearBrianPlaceOrderAllowList();
    if (!customer || !customer.id) return;
    const salesmanEmail = String((customer.salesman_email || customer.salesmanEmail || getOperatingSalesmanEmail()) || '').toLowerCase().trim();
    if (!salesmanEmail) return;

    const brianCustomer = isBrianSeatCustomer(customer);
    let salesmanPrices = {};
    let assigned = [];
    let sheetLoaded = false;
    try {
        const { data: nickRow, error: sheetError } = await supabaseClient
            .from('salesman_price_sheets')
            .select('prices, display_names, hidden_prices')
            .eq('salesman_email', salesmanEmail)
            .maybeSingle();
        if (sheetError) throw sheetError;
        sheetLoaded = true;
        if (nickRow && nickRow.display_names && typeof nickRow.display_names === 'object') {
            window._placeOrderDisplayNames = nickRow.display_names;
        }
        window._placeOrderHiddenPrices = (nickRow && nickRow.hidden_prices && typeof nickRow.hidden_prices === 'object')
            ? nickRow.hidden_prices
            : {};
        if (nickRow && nickRow.prices && typeof nickRow.prices === 'object') {
            salesmanPrices = nickRow.prices;
        }
    } catch (err) {
        console.warn('place order display_names:', err);
    }

    if (brianCustomer && !sheetLoaded) {
        window._placeOrderBrianPrices = {};
        clearBrianPlaceOrderAllowList();
        return;
    }

    try {
        const { data: salesmanRow } = await supabaseClient
            .from('salesmen')
            .select('assigned_products')
            .eq('email', salesmanEmail)
            .maybeSingle();
        if (Array.isArray(salesmanRow && salesmanRow.assigned_products)) {
            assigned = salesmanRow.assigned_products;
        } else if (salesmanRow && typeof salesmanRow.assigned_products === 'string') {
            try { assigned = JSON.parse(salesmanRow.assigned_products); } catch (e) { assigned = []; }
        }
    } catch (err) {
        console.warn('place order assigned_products:', err);
    }

    const prices = Object.assign({}, salesmanPrices);
    try {
        const { data: custSheet } = await supabaseClient
            .from('customer_price_sheets')
            .select('prices')
            .eq('customer_id', customer.id)
            .maybeSingle();
        if (custSheet && custSheet.prices && typeof custSheet.prices === 'object') {
            const customerPrices = custSheet.prices;
            const byNorm = {};
            Object.keys(customerPrices).forEach(function (name) {
                if (customerPrices[name] == null || customerPrices[name] === '') return;
                const norm = String(name || '').toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
                if (norm && byNorm[norm] == null) byNorm[norm] = customerPrices[name];
            });
            Object.keys(prices).forEach(function (name) {
                if (customerPrices[name] != null && customerPrices[name] !== '') {
                    prices[name] = customerPrices[name];
                    return;
                }
                const norm = String(name || '').toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
                if (norm && byNorm[norm] != null) prices[name] = byNorm[norm];
            });
            // Brian's customers cannot gain products that are not already sheet keys.
            if (!brianCustomer) {
                assigned.forEach(function (name) {
                    if (!name || Object.prototype.hasOwnProperty.call(prices, name)) return;
                    if (custSheet.prices[name] == null || custSheet.prices[name] === '') return;
                    prices[name] = custSheet.prices[name];
                });
            }
        }
    } catch (err) {
        console.warn('loadBrianPlaceOrderPrices customer:', err);
    }

    if (brianCustomer) {
        const hidden = window._placeOrderHiddenPrices || {};
        Object.keys(prices).forEach(function (name) {
            const want = normalizeSheetProductName(name);
            const hit = Object.keys(hidden).some(function (key) {
                return normalizeSheetProductName(key) === want;
            });
            if (hit) delete prices[name];
        });
    } else {
        Object.keys(window._placeOrderHiddenPrices || {}).forEach(function (name) {
            delete prices[name];
        });
    }
    window._placeOrderBrianPrices = prices;
    if (brianCustomer) rememberBrianPlaceOrderAllowList(prices);
}

function addProductToPlaceOrder(productName) {
    if (isBrianSeatCustomer(currentPlaceOrderCustomer)) {
        if (!isBrianPlaceOrderProductAllowed(productName)) {
            alert('This item is not on your pricing sheet and cannot be ordered.');
            return;
        }
        productName = sheetNameForPlaceOrder(productName);
    }
    const sheetMap = window._placeOrderBrianPrices || {};
    if (!productName || !Object.prototype.hasOwnProperty.call(sheetMap, productName)) return;
    const catalogProduct = (typeof PRODUCT_CATALOG !== 'undefined')
        ? PRODUCT_CATALOG.find(function (p) { return p.name === productName; })
        : null;
    if (!catalogProduct && (sheetMap[productName] == null || sheetMap[productName] === '')) return;
    const product = catalogProduct || {
        name: productName,
        caseSize: '',
        unitPrice: Number(sheetMap[productName]),
        isMarketPrice: false
    };
    const existing = placeOrderItems.find(i => i.name === productName);
    if (existing) {
        existing.quantity += 1;
    } else {
        const priced = resolvePlaceOrderPrice(product);
        const line = {
            name: product.name,
            displayName: salesmanDisplayName(product.name),
            quantity: 1,
            caseSize: product.caseSize || "",
            unitPrice: priced.unitPrice,
            isMarketPrice: priced.isMarketPrice,
            displayPrice: priced.displayPrice
        };
        applyCustomerPackagingToItem(line, currentPlaceOrderCustomer);
        placeOrderItems.push(line);
    }

    renderPlaceOrderItems();
    if (typeof searchPlaceOrderProducts === 'function') searchPlaceOrderProducts();
}

function renderPlaceOrderItems(skipFocus) {
    const container = document.getElementById("place-order-items-list");
    if (!container) return;

    if (placeOrderItems.length === 0) {
        container.innerHTML = `<p class="text-sm text-[#6B4423]">No products added yet.</p>`;
        const totalElEmpty = document.getElementById("place-order-total");
        if (totalElEmpty) totalElEmpty.textContent = '$0.00';
        if (typeof updatePlaceOrderRuleNote === 'function') updatePlaceOrderRuleNote(0);
        if (typeof persistPlaceOrderDraft === 'function') persistPlaceOrderDraft();
        return;
    }

    const canEditPrice = canEditPlaceOrderPrice();

    function placeOrderItemCategory(item) {
        const catalog = (typeof PRODUCT_CATALOG !== 'undefined')
            ? PRODUCT_CATALOG.find(function (p) { return p && p.name === item.name; })
            : null;
        const raw = catalog && catalog.category ? String(catalog.category) : '';
        const first = raw.split(',')[0].trim();
        if (first) return first;
        const n = String(item.name || '').toLowerCase();
        if (n.indexOf('bully') !== -1) return 'Bully Sticks';
        if (n.indexOf('jerky') !== -1 || n.indexOf('elky') !== -1) return 'Jerky';
        if (n.indexOf('ear') !== -1) return 'Ears';
        return 'Other';
    }
    const grouped = {};
    placeOrderItems.forEach(function (item, index) {
        const cat = placeOrderItemCategory(item);
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push(index);
    });
    container.innerHTML = Object.keys(grouped).sort().map(function (cat) {
        const header = '<p class="text-xs font-bold text-[#d4b78f] bg-[#1E4D2B] rounded-lg px-2 py-1 mt-2 mb-1">' +
            escapeHtml(cat) + '</p>';
        const rows = grouped[cat].map(function (index) {
        const item = placeOrderItems[index];
        const priceVal = (item.unitPrice != null && item.unitPrice !== '')
            ? Number(item.unitPrice).toFixed(2)
            : '';
        const priceField = canEditPrice
            ? (`<label class="text-xs text-[#6B4423]">$</label>` +
               `<input type="number" step="0.01" min="0"` +
               ` value="${priceVal}" placeholder="0.00"` +
               ` class="place-order-price w-20 border-2 border-[#6B4423] rounded-lg px-2 py-1 text-sm text-center"` +
               ` onchange="updatePlaceOrderPrice(${index}, this.value)">`)
            : '';
        const hideCase = typeof isBrianAssignedCustomer === 'function'
            && isBrianAssignedCustomer(currentPlaceOrderCustomer);
        const qtyN = Number(item.quantity) || 0;
        const unitN = Number(item.unitPrice);
        const lineTotal = isFinite(unitN) ? (unitN * qtyN) : 0;
        const unitText = isFinite(unitN)
            ? ((typeof formatMoneyWithUnit === 'function')
                ? formatMoneyWithUnit(unitN, item.name).replace('/ea.', ' each')
                : ('$' + unitN.toFixed(2) + ' each'))
            : escapeHtml(item.displayPrice || '');
        const qtyWord = (typeof orderQuantityLabel === 'function') ? orderQuantityLabel(item.name) : 'Units';
        const lineText = isFinite(unitN) ? ('$' + lineTotal.toFixed(2)) : '';
        const sub = canEditPrice
            ? (hideCase ? '' : escapeHtml(item.caseSize || ''))
            : ((hideCase || !item.caseSize) ? unitText : (escapeHtml(item.caseSize || '') + ' · ' + unitText));
        return `
        <div class="py-2 border-b border-[#d4b78f]">
            <div class="flex justify-between items-start gap-2">
                <p class="text-sm font-semibold brand-green pr-2">${escapeHtml(item.displayName || salesmanDisplayName(item.name))}</p>
                <button type="button" onclick="removePlaceOrderItem(${index})"
                        class="text-red-600 text-sm px-1 py-0 hover:bg-red-50 rounded shrink-0">Remove</button>
            </div>
            <p class="text-xs text-[#6B4423]">${sub}</p>
            ${packagingNoteText(item) ? ('<p class="text-[11px] font-semibold text-[#6B4423] mt-1">' + escapeHtml(packagingNoteText(item)) + '</p>') : ''}
            ${(typeof isTftppCustomer === 'function' && isTftppCustomer(currentPlaceOrderCustomer)) ? (
                '<label class="text-[11px] text-[#6B4423] mr-2"><input type="checkbox" class="accent-[#1E4D2B]" ' +
                (item.needsUpcLabel ? 'checked ' : '') +
                'onchange="togglePlaceOrderPackaging(' + index + ', \'needsUpcLabel\', this.checked)"> UPC + Label</label>' +
                '<label class="text-[11px] text-[#6B4423]"><input type="checkbox" class="accent-[#1E4D2B]" ' +
                (item.needsCigarTag ? 'checked ' : '') +
                'onchange="togglePlaceOrderPackaging(' + index + ', \'needsCigarTag\', this.checked)"> Cigar Tag</label>'
            ) : ''}
            <div class="flex items-center justify-between gap-2 mt-2">
                <div class="flex items-center gap-2">
                    ${priceField}
                    <label class="text-xs text-[#6B4423]">${qtyWord === 'lbs' ? 'Lbs' : 'Units'}</label>
                    <input type="number"
                           min="1"
                           value="${item.quantity}"
                           class="place-order-qty w-16 border-2 border-[#6B4423] rounded-lg px-2 py-1 text-sm text-center"
                           onchange="updatePlaceOrderQty(${index}, this.value)">
                </div>
                <span class="text-sm font-bold brand-green whitespace-nowrap">${lineText}</span>
            </div>
        </div>`;
        }).join('');
        return header + rows;
    }).join('');

    let total = 0;
    placeOrderItems.forEach((item) => {
        if (item.isMarketPrice && (item.unitPrice == null || item.unitPrice === '')) return;
        const unit = parseFloat(item.unitPrice) || 0;
        const qty = parseInt(item.quantity, 10) || 0;
        total += unit * qty;
    });
    const totalEl = document.getElementById("place-order-total");
    if (totalEl) totalEl.textContent = '$' + total.toFixed(2);
    if (typeof updatePlaceOrderRuleNote === 'function') updatePlaceOrderRuleNote(total);

    if (!skipFocus) {
        const qtyInputs = container.querySelectorAll('input.place-order-qty');
        if (qtyInputs.length) {
            const last = qtyInputs[qtyInputs.length - 1];
            last.focus();
            last.select();
        }
    }

    if (typeof persistPlaceOrderDraft === 'function') persistPlaceOrderDraft();
}

function updatePlaceOrderQty(index, value) {
    const qty = parseInt(value, 10);
    if (isNaN(qty) || qty < 1) return;
    if (placeOrderItems[index]) {
        placeOrderItems[index].quantity = qty;
        renderPlaceOrderItems();
    }
}

function canEditPlaceOrderPrice() {
    const jonathanEmails = [
        'jackerman@donegalnatural.com',
        'jon.donegalnatural@gmail.com'
    ];
    const marshallEmail = 'marshallg@comcast.net';
    function emailOf(obj) {
        return String((obj && (obj.email || obj.username)) || '').toLowerCase().trim();
    }
    try {
        const user = JSON.parse(localStorage.getItem('currentUser') || 'null') || {};
        const email = emailOf(user);
        if (!user.isViewAs && (jonathanEmails.indexOf(email) !== -1 || email === marshallEmail)) {
            return true;
        }
        const original = JSON.parse(localStorage.getItem('originalAdminUser') || 'null');
        if (jonathanEmails.indexOf(emailOf(original)) !== -1) return true;
    } catch (e) {}
    return false;
}

function updatePlaceOrderPrice(index, value) {
    if (!canEditPlaceOrderPrice()) return;
    const item = placeOrderItems[index];
    if (!item) return;
    const raw = String(value || '').trim();
    if (raw === '') {
        item.unitPrice = null;
        item.displayPrice = item.isMarketPrice ? 'Market Price' : '$0.00';
    } else {
        const n = parseFloat(raw);
        if (isNaN(n) || n < 0) return;
        item.unitPrice = n;
        item.displayPrice = (typeof withPriceUnit === 'function')
            ? withPriceUnit(item.name, '$' + n.toFixed(2))
            : ('$' + n.toFixed(2));
    }
    renderPlaceOrderItems(true);
}

function removePlaceOrderItem(index) {
    placeOrderItems.splice(index, 1);
    renderPlaceOrderItems();
}

async function notifyMarshallProforma(order) {
    try {
        const res = await fetch(SUPABASE_URL + '/functions/v1/send-pro-forma-email', {
            method: 'POST',
            headers: await getEdgeFunctionHeaders(),
            body: JSON.stringify({
                skipMarshall: !!(order && order.skipMarshall && isJonathanActing()),
                orderId: order.orderId || order.id,
                customerName: order.customerName || order.customer_name || '',
                companyName: order.companyName || order.customer_company || '',
                customerEmail: order.customerEmail || order.customer_email || '',
                salesmanName: order.salesmanName || order.salesman_name || '',
                items: order.items || [],
                notes: order.notes || '',
                shippingCost: order.shippingCost ?? order.shipping_cost ?? 0,
                credit: order.credit ?? 0,
                submittedAt: order.submittedAt || order.submitted_at || new Date().toISOString(),
                source: order.source || 'wholesale',
                commissionRate: order.commissionRate || order.salesman_commission_percent || null,
                isAddOn: !!order.isAddOn,
                addOnItems: order.addOnItems || null,
                addOnNote: order.addOnNote || '',
                shippingDeclaration: order.shippingDeclaration || '',
                combinedTotal: order.combinedTotal,
                customerPhone: order.customerPhone || order.customer_phone || '',
                billingAddress: order.billingAddress || order.billing_address || '',
                shippingAddress: order.shippingAddress || order.shipping_address || '',
                isRevision: !!(order.isRevision || orderHasUpdateNote(order)),
                changeLog: order.changeLog || '',
                editedAt: order.editedAt || '',
                previousSubtotal: order.previousSubtotal,
                updatedSubtotal: order.updatedSubtotal,
                subjectPrefix: (order.isRevision || orderHasUpdateNote(order)) ? 'UPDATED ' : ''
            })
        });
        if (!res.ok) {
            const text = await res.text();
            console.error('Pro forma email failed:', res.status, text);
        }
    } catch (err) {
        console.error('Pro forma email error:', err);
    }
}

function hidePlaceOrderConfirmModal() {
    document.getElementById('place-order-confirm-dynamic')?.remove();
}

function isJonathanActing() {
    const jonathanEmails = {
        'jackerman@donegalnatural.com': true,
        'jon.donegalnatural@gmail.com': true
    };
    function emailOf(obj) {
        return String((obj && (obj.email || obj.username)) || '').toLowerCase().trim();
    }
    try {
        const user = JSON.parse(localStorage.getItem('currentUser') || 'null') || {};
        if (jonathanEmails[emailOf(user)]) return true;
        const original = JSON.parse(localStorage.getItem('originalAdminUser') || 'null') || window.originalAdminUser || {};
        if (jonathanEmails[emailOf(original)]) return true;
    } catch (e) {}
    return false;
}

function placeOrderCustomerRecord() {
    return (currentPlaceOrderCustomer && typeof currentPlaceOrderCustomer === 'object')
        ? currentPlaceOrderCustomer
        : null;
}

function placeOrderLocationText() {
    const customer = placeOrderCustomerRecord();
    if (customer && customer.walkIn) {
        return [
            document.getElementById('po-walkin-street')?.value,
            document.getElementById('po-walkin-city')?.value,
            document.getElementById('po-walkin-state')?.value,
            document.getElementById('po-walkin-zip')?.value
        ].filter(Boolean).join(' ');
    }
    if (!customer) return '';
    return [
        customer.shipping_address,
        customer.shippingAddress,
        customer.billing_address,
        customer.billingAddress,
        customer.territory
    ].filter(Boolean).join(' ');
}

function placeOrderItemsTotal(items) {
    let total = 0;
    (items || []).forEach(function (item) {
        if (item.isMarketPrice && (item.unitPrice == null || item.unitPrice === '')) return;
        const unit = parseFloat(item.unitPrice) || 0;
        const qty = parseInt(item.quantity, 10) || 0;
        total += unit * qty;
    });
    return total;
}

function orderCanReceiveAddOn(order) {
    const status = String((order && order.status) || 'submitted').toLowerCase();
    return status === 'submitted' || status === 'pending' || status === '' ||
        status === 'received' || status === 'processing' || status === 'approved';
}

function orderBelongsToPlaceCustomer(order, customer) {
    if (!order || !customer || customer.walkIn) return false;
    if (customer.id && order.customer_id && String(order.customer_id) === String(customer.id)) return true;
    const email = String(customer.email || '').toLowerCase().trim();
    const orderEmail = String(order.customer_email || '').toLowerCase().trim();
    if (!email || !orderEmail || email !== orderEmail) return false;
    const company = String(customer.company || '').toLowerCase().trim();
    const orderCompany = String(order.customer_company || '').toLowerCase().trim();
    return !company || !orderCompany || company === orderCompany;
}

function placeOrderInvoiceLabel(order) {
    if (!order) return '';
    if (typeof displayInvoiceNumber === 'function') return displayInvoiceNumber(order);
    return order.invoice_number || order.id || '';
}

async function loadPlaceOrderTargets(customer) {
    placeOrderTargetOrder = null;
    placeOrderOpenOrders = [];
    const select = document.getElementById('place-order-target');
    if (!select) return;
    select.innerHTML = '<option value="">A new order</option>';
    if (!customer || customer.walkIn || typeof supabaseClient === 'undefined') {
        updatePlaceOrderRuleNote(placeOrderItemsTotal(placeOrderItems));
        return;
    }
    try {
        let query = supabaseClient
            .from('orders')
            .select('id, invoice_number, customer_id, customer_email, customer_company, customer_name, salesman_email, status, items, notes, shipping_cost, submitted_at')
            .order('submitted_at', { ascending: false })
            .limit(80);
        if (customer.id) query = query.eq('customer_id', customer.id);
        else if (customer.email) query = query.eq('customer_email', String(customer.email).toLowerCase().trim());
        const { data, error } = await query;
        if (error) throw error;
        placeOrderOpenOrders = (data || []).filter(function (order) {
            return orderCanReceiveAddOn(order) && orderBelongsToPlaceCustomer(order, customer);
        });
        placeOrderOpenOrders.forEach(function (order) {
            const option = document.createElement('option');
            option.value = String(order.id);
            const total = placeOrderItemsTotal(order.items || []);
            option.textContent = 'Order #' + placeOrderInvoiceLabel(order) + ' · $' + total.toFixed(2);
            select.appendChild(option);
        });
    } catch (err) {
        console.warn('loadPlaceOrderTargets:', err);
    }
    updatePlaceOrderRuleNote(placeOrderItemsTotal(placeOrderItems));
}

function onPlaceOrderTargetChange() {
    const select = document.getElementById('place-order-target');
    const id = select ? String(select.value || '') : '';
    placeOrderTargetOrder = placeOrderOpenOrders.find(function (order) {
        return String(order.id) === id;
    }) || null;
    const note = document.getElementById('place-order-target-note');
    if (note) {
        note.textContent = placeOrderTargetOrder
            ? ('These items will be added to order #' + placeOrderInvoiceLabel(placeOrderTargetOrder) + '. Marshall gets a separate pro forma for the added items only.')
            : 'Choose an open order when the customer forgot an item. The add-on keeps that order number.';
    }
    updatePlaceOrderRuleNote(placeOrderItemsTotal(placeOrderItems));
}

function placeOrderCombinedTotal(addOnTotal) {
    const added = Number(addOnTotal) || 0;
    if (!placeOrderTargetOrder) return added;
    return placeOrderItemsTotal(placeOrderTargetOrder.items || []) + added;
}

function updatePlaceOrderRuleNote(addOnTotal) {
    const note = document.getElementById('place-order-rule-note');
    if (!note || typeof orderMinimumFor !== 'function') return;
    const customer = placeOrderCustomerRecord();
    const location = placeOrderLocationText();
    const combined = placeOrderCombinedTotal(addOnTotal);
    const minimum = orderMinimumFor(location, customer);
    const shipping = evaluateFreeShipping(combined, location, customer);
    const bits = [];
    if (placeOrderTargetOrder) {
        bits.push('Combined with order #' + placeOrderInvoiceLabel(placeOrderTargetOrder) + ': $' + combined.toFixed(2) + '.');
    }
    if (minimum > 0 && combined < minimum) {
        bits.push('$' + (minimum - combined).toFixed(2) + ' more to reach the $' + minimum.toFixed(2) + ' minimum.');
    } else if (minimum > 0) {
        bits.push('Minimum $' + minimum.toFixed(2) + ' met.');
    }
    bits.push(shipping.declaration + (shipping.free || shipping.half ? '' : (' — ' + shipping.reason)));
    note.textContent = bits.join(' ');
}

function placeOrderMeetsRules(addOnTotal) {
    const customer = placeOrderCustomerRecord();
    const location = placeOrderLocationText();
    const combined = placeOrderCombinedTotal(addOnTotal);
    if (typeof orderMeetsMinimum === 'function' && !orderMeetsMinimum(combined, location, customer)) {
        alert(minimumOrderMessage(combined, location, customer));
        return false;
    }
    return true;
}

function mergeAddOnItems(existing, added) {
    const next = (existing || []).map(function (item) {
        return Object.assign({}, item);
    });
    (added || []).forEach(function (item) {
        const name = String(item.product || item.name || '').trim().toLowerCase();
        const unit = Number(item.unitPrice);
        const hit = next.find(function (row) {
            return String(row.product || row.name || '').trim().toLowerCase() === name &&
                Number(row.unitPrice) === unit;
        });
        if (hit) hit.quantity = (parseInt(hit.quantity, 10) || 0) + (parseInt(item.quantity, 10) || 0);
        else next.push(item);
    });
    return next;
}

async function openPlaceOrderConfirmModal() {
    const wrap = document.getElementById('po-skip-marshall-wrap');
    if (wrap) wrap.classList.toggle('hidden', !isJonathanActing());
    const skipCb = document.getElementById('po-skip-marshall');
    if (skipCb) skipCb.checked = false;
    if (!placeOrderItems || placeOrderItems.length === 0) {
        alert('Please add at least one product to the order.');
        return;
    }
    if (!placeOrderMeetsRules(placeOrderItemsTotal(placeOrderItems))) return;

    const nameFromField =
        (document.getElementById('place-order-customer-name')?.textContent || '').trim() ||
        (document.getElementById('place-order-customer')?.value || '').trim() ||
        (typeof currentPlaceOrderCustomer === 'string' ? currentPlaceOrderCustomer : '') ||
        (currentPlaceOrderCustomer && currentPlaceOrderCustomer.name) ||
        '';

    if (!nameFromField) {
        alert('No customer selected.');
        return;
    }

    const customerObj = (currentPlaceOrderCustomer && typeof currentPlaceOrderCustomer === 'object')
        ? currentPlaceOrderCustomer
        : null;

    const isWalkIn = !!(customerObj && customerObj.walkIn);
    if (isWalkIn && !canPlaceOpenOrder()) {
        alert('Open orders are placed from the Internal portal only.');
        return;
    }
    const walkInName = (document.getElementById('po-walkin-name')?.value || '').trim();
    const walkInStreet = (document.getElementById('po-walkin-street')?.value || '').trim();
    const walkInCity = (document.getElementById('po-walkin-city')?.value || '').trim();
    const walkInState = (document.getElementById('po-walkin-state')?.value || '').trim().toUpperCase();
    const walkInZip = (document.getElementById('po-walkin-zip')?.value || '').trim();
    const walkInAddress = [
        walkInStreet,
        [[walkInCity, walkInState].filter(Boolean).join(', '), walkInZip].filter(Boolean).join(' ')
    ].filter(Boolean).join('\n');
    const confirmName = (isWalkIn && walkInName) ? walkInName : nameFromField;
    const shipText = (
        isWalkIn
            ? walkInAddress
            : ((customerObj && typeof formattedCustomerAddress === 'function')
                ? await formattedCustomerAddress(customerObj, 'shipping')
                : (customerObj?.shipping_address || customerObj?.shippingAddress || ''))
    ).trim() || 'No shipping address on file';

    let pricedTotal = 0;
    let hasMarket = false;
    let rows = '';
    const sheetOrder = ['Bully Sticks', 'Jerky', 'Ears', 'Cow Cheeks', 'Ox Tails', 'Rabbit', 'Duck and Goose', 'Beef', 'Lamb', 'Buffalo', 'Chicken', 'Braided', 'Pressed Bones', 'Retrievers', "Twisty Q's and Natural Munchy Sticks", "Binkey's", 'Other'];
    const grouped = {};
    placeOrderItems.forEach(function (item) {
        const key = item.product || item.name || orderLineDisplayName(item);
        const cats = (typeof brianPackCategories === 'function' && brianPackCategories(key)) || [];
        const cat = cats[0] || 'Other';
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push(item);
    });
    Object.keys(grouped).sort(function (a, b) {
        const ia = sheetOrder.indexOf(a);
        const ib = sheetOrder.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }).forEach(function (cat) {
        rows += `<p style="margin:10px 0 6px;font-size:12px;font-weight:800;letter-spacing:0.04em;color:#6B4423;">${escapeHtml(cat)}</p>`;
        grouped[cat].forEach(function (item) {
            const qty = item.quantity || 1;
            const isMarket = !!item.isMarketPrice;
            let lineLabel = item.displayPrice || '—';
            if (isMarket && (item.unitPrice == null || item.unitPrice === '')) {
                hasMarket = true;
                lineLabel = 'Market';
            } else {
                const unit = parseFloat(item.unitPrice) || 0;
                const line = unit * qty;
                pricedTotal += line;
                lineLabel = '$' + line.toFixed(2);
            }
            const unitText = (isMarket && (item.unitPrice == null || item.unitPrice === ''))
                ? 'Market'
                : ((typeof formatMoneyWithUnit === 'function')
                    ? formatMoneyWithUnit(parseFloat(item.unitPrice) || 0, item.name || item.product).replace('/ea.', ' ea')
                    : ('$' + (parseFloat(item.unitPrice) || 0).toFixed(2) + ' ea'));
            const qtyWord = (typeof orderQuantityLabel === 'function')
                ? orderQuantityLabel(item.name || item.product)
                : 'units';
            rows += `
            <div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;border-bottom:1px solid #f0e6d6;padding-bottom:8px;margin-bottom:8px;">
                <div style="min-width:0;flex:1;">
                    <p style="font-weight:600;color:#1E4D2B;margin:0;">${escapeHtml(orderLineDisplayName(item))}</p>
                    <p style="font-size:12px;color:#6B4423;margin:2px 0 0;">Qty ${qty} ${qtyWord}${item.caseSize ? ' · ' + escapeHtml(item.caseSize) : ''} · ${unitText}</p>
                    ${packagingNoteText(item) ? ('<p style="font-size:11px;font-weight:700;color:#6B4423;margin:2px 0 0;">' + escapeHtml(packagingNoteText(item)) + '</p>') : ''}
                </div>
                <p style="font-weight:600;color:#1E4D2B;margin:0;white-space:nowrap;">${lineLabel}</p>
            </div>
        `;
        });
    });

    document.getElementById('place-order-confirm-dynamic')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'place-order-confirm-dynamic';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;padding:16px;';
    overlay.innerHTML = `
        <div style="background:#fff;border:2px solid #6B4423;border-radius:16px;width:100%;max-width:32rem;max-height:90vh;overflow:auto;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:16px 20px;border-bottom:1px solid #d4b78f;">
                <h2 style="margin:0;font-size:1.25rem;font-weight:700;color:#1E4D2B;">Confirm Order</h2>
                <button type="button" onclick="hidePlaceOrderConfirmModal()" style="border:none;background:none;font-size:1.5rem;color:#6B4423;cursor:pointer;">&times;</button>
            </div>
            <div style="padding:16px 20px;">
                <p style="font-size:11px;font-weight:700;color:#6B4423;text-transform:uppercase;margin:0 0 4px;">Customer</p>
                <p style="margin:0 0 12px;color:#1E4D2B;font-weight:600;">${escapeHtml(confirmName)}</p>
                ${placeOrderTargetOrder ? ('<p style="margin:0 0 12px;padding:10px 12px;background:#fff4d6;border:2px solid #b45309;border-radius:12px;color:#7c2d12;font-weight:800;">ADD TO ORDER #' + escapeHtml(placeOrderInvoiceLabel(placeOrderTargetOrder)) + '</p>') : ''}
                <p style="font-size:11px;font-weight:700;color:#6B4423;text-transform:uppercase;margin:0 0 4px;">Shipping Address</p>
                <p style="margin:0 0 16px;color:#1E4D2B;white-space:pre-line;">${escapeHtml(shipText)}</p>
                <p style="font-size:11px;font-weight:700;color:#6B4423;text-transform:uppercase;margin:0 0 8px;">Items</p>
                <div style="margin-bottom:16px;">${rows}</div>
                <div style="display:flex;justify-content:space-between;background:#f8f4eb;border-radius:12px;padding:12px 16px;">
                    <span style="font-weight:600;color:#6B4423;">Order Total</span>
                    <span style="font-size:1.25rem;font-weight:700;color:#1E4D2B;">$${pricedTotal.toFixed(2)}</span>
                </div>
                ${hasMarket ? '<p style="font-size:12px;color:#c2410c;margin:8px 0 0;">Some items are market price and are not included in this total.</p>' : ''}
            </div>
            <div style="display:flex;gap:12px;padding:16px 20px;border-top:1px solid #d4b78f;">
                <button type="button" onclick="hidePlaceOrderConfirmModal()"
                    style="flex:1;padding:10px 16px;border:2px solid #6B4423;background:#fff;color:#6B4423;border-radius:12px;font-weight:600;cursor:pointer;">Go Back</button>
                <button type="button" onclick="confirmAndSubmitPlaceOrder()"
                    style="flex:1;padding:10px 16px;border:none;background:#1E4D2B;color:#d4b78f;border-radius:12px;font-weight:600;cursor:pointer;">Confirm &amp; Submit</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
}

async function confirmAndSubmitPlaceOrder() {
    if (window._placeOrderSubmitting) return;
    const seat = (typeof getOperatingSalesmanEmail === 'function' ? getOperatingSalesmanEmail() : '') || '';
    const user = (typeof getCurrentUser === 'function' ? getCurrentUser() : null) || {};
    const email = String(user.email || '').toLowerCase().trim();
    const isBrian = seat === 'donegaldogtreats@gmail.com' || email === 'donegaldogtreats@gmail.com';
    if (isBrian && !confirm('Did we attach payment information for this customer?\n\nYes submits the order. Cancel goes back.')) {
        return;
    }
    hidePlaceOrderConfirmModal();
    if (typeof submitPlaceOrder === 'function') {
        await submitPlaceOrder();
    }
}

async function submitPlaceOrder() {
    if (window._placeOrderSubmitting) return;
    if (window._assortmentOnlySeat === true ||
        (typeof salesmanSeatCanTransact === 'function' && !(await salesmanSeatCanTransact()))) {
        alert('This account can only view the assortment. Orders cannot be submitted.');
        return;
    }
    window._placeOrderSubmitting = true;
    try {
        const nameFromField =
            (document.getElementById("place-order-customer-name")?.textContent || "").trim() ||
            (document.getElementById("place-order-customer")?.value || "").trim() ||
            (typeof currentPlaceOrderCustomer === "string" ? currentPlaceOrderCustomer : "") ||
            (currentPlaceOrderCustomer && currentPlaceOrderCustomer.name) ||
            "";

        if (!nameFromField) {
            alert("No customer selected.");
            return;
        }

        if (!placeOrderItems || placeOrderItems.length === 0) {
            alert("Please add at least one product to the order.");
            return;
        }

        const user = getCurrentUser() || currentUser;
        if (!user) {
            alert("You must be logged in.");
            return;
        }

        const notesEl = document.getElementById("place-order-notes");
        const notes = notesEl ? notesEl.value.trim() : "";
        const paymentOnFile = !!(document.getElementById('po-payment-on-file') && document.getElementById('po-payment-on-file').checked);
        if (!paymentOnFile) {
            alert('Check Yes before submitting. Call the warehouse with the full payment details. Do not type the number here.');
            return;
        }

        const customerObj = (currentPlaceOrderCustomer && typeof currentPlaceOrderCustomer === "object")
            ? currentPlaceOrderCustomer
            : null;
        const isWalkIn = !!(customerObj && customerObj.walkIn);
        const walkInName = (document.getElementById('po-walkin-name')?.value || '').trim();
        const walkInCompany = (document.getElementById('po-walkin-company')?.value || '').trim();
        const walkInEmail = (document.getElementById('po-walkin-email')?.value || '').trim();
        const walkInPhone = (document.getElementById('po-walkin-phone')?.value || '').trim();
        const walkInStreet = (document.getElementById('po-walkin-street')?.value || '').trim();
        const walkInCity = (document.getElementById('po-walkin-city')?.value || '').trim();
        const walkInState = (document.getElementById('po-walkin-state')?.value || '').trim().toUpperCase();
        const walkInZip = (document.getElementById('po-walkin-zip')?.value || '').trim();
        const walkInAddress = [walkInStreet, [walkInCity, walkInState].filter(Boolean).join(', '), walkInZip].filter(Boolean).join(' ');
        const walkInCommissionRaw = (document.getElementById('po-walkin-commission')?.value || '').trim();
        let walkInCommission = null;
        if (walkInCommissionRaw !== '') {
            walkInCommission = parseFloat(walkInCommissionRaw);
            if (isNaN(walkInCommission) || walkInCommission < 0 || walkInCommission > 100) {
                alert('Commission must be between 0 and 100, or blank.');
                return;
            }
        }
        if (isWalkIn && !walkInName) {
            alert('Enter a customer name for this open order.');
            return;
        }

        const addedItems = placeOrderItems.map(item => ({
            product: item.name,
            displayName: item.displayName || salesmanDisplayName(item.name),
            category: ((typeof brianPackCategories === 'function' && brianPackCategories(item.name || item.product)) || [])[0] || 'Other',
            quantity: item.quantity || 1,
            caseSize: item.caseSize || "",
            unitPrice: item.unitPrice != null ? item.unitPrice : null,
            displayPrice: item.displayPrice || "",
            isMarketPrice: !!item.isMarketPrice,
            itemNumber: item.itemNumber || '',
            skuCode: item.skuCode || '',
            needsUpcLabel: !!item.needsUpcLabel,
            needsCigarTag: !!item.needsCigarTag
        }));
        if (!placeOrderMeetsRules(placeOrderItemsTotal(addedItems))) return;

        if (placeOrderTargetOrder) {
            await submitPlaceOrderAddOn({
                notes: notes,
                paymentOnFile: paymentOnFile,
                customerObj: customerObj,
                addedItems: addedItems
            });
            return;
        }

        const invoiceNumber = generateInvoiceNumber();

        const payload = {
            customer_id: isWalkIn ? null : (customerObj?.id || null),
            customer_name: isWalkIn ? walkInName : nameFromField,
            customer_email: isWalkIn ? (walkInEmail.toLowerCase() || null) : ((customerObj?.email || "").toLowerCase().trim() || null),
            customer_company: isWalkIn ? (walkInCompany || null) : (customerObj?.company || null),
            salesman_email: (typeof getOperatingSalesmanEmail === 'function' ? getOperatingSalesmanEmail() : (user.email || "")).toLowerCase().trim(),
            salesman_name: (typeof getOperatingSalesmanName === 'function' ? getOperatingSalesmanName() : null) || user.fullName || user.name || "Salesman",
            status: "submitted",
            source: "salesman",
            items: addedItems,
            notes: (notes || "Submitted via Salesman Portal") +
                (isWalkIn && walkInPhone ? ("\nPhone: " + walkInPhone) : "") +
                (isWalkIn && walkInAddress ? ("\nAddress: " + walkInAddress) : ""),
            shipping_cost: 0,
            submitted_at: new Date().toISOString(),
            invoice_number: invoiceNumber,
            salesman_commission_percent: isWalkIn
                ? walkInCommission
                : ((customerObj && customerObj.salesman_commission_percent != null && customerObj.salesman_commission_percent !== '')
                    ? Number(customerObj.salesman_commission_percent)
                    : null)
        };
        if (String(payload.salesman_email || '').toLowerCase().trim() !== 'jackerman@donegalnatural.com') {
            payload.portal_commission_rate = 5;
        }

        const { data, error } = await supabaseClient
            .from("orders")
            .insert([payload])
            .select('id, invoice_number')
            .single();

        if (error) throw error;

        const shortId = data?.invoice_number || invoiceNumber || data?.id;

        await notifyMarshallProforma({
            skipMarshall: !!(isJonathanActing() && document.getElementById('po-skip-marshall')?.checked),
            orderId: shortId,
            paymentOnFile: paymentOnFile,
            paymentLast4: '',
            customerName: payload.customer_name,
            companyName: payload.customer_company,
            customerEmail: payload.customer_email,
            salesmanName: payload.salesman_name,
            customerPhone: (currentPlaceOrderCustomer && currentPlaceOrderCustomer.phone) || '',
            billingAddress: (typeof formattedCustomerAddress === 'function' && currentPlaceOrderCustomer && typeof currentPlaceOrderCustomer === 'object')
                ? await formattedCustomerAddress(currentPlaceOrderCustomer, 'billing')
                : ((currentPlaceOrderCustomer && (currentPlaceOrderCustomer.billing_address || currentPlaceOrderCustomer.billingAddress)) || ''),
            shippingAddress: (typeof formattedCustomerAddress === 'function' && currentPlaceOrderCustomer && typeof currentPlaceOrderCustomer === 'object')
                ? await formattedCustomerAddress(currentPlaceOrderCustomer, 'shipping')
                : ((currentPlaceOrderCustomer && (currentPlaceOrderCustomer.shipping_address || currentPlaceOrderCustomer.shippingAddress)) || ''),
            items: payload.items,
            notes: payload.notes,
            shippingCost: payload.shipping_cost || 0,
            credit: 0,
            submittedAt: payload.submitted_at,
            source: payload.source,
            commissionRate: payload.salesman_commission_percent || null
        });

        clearPlaceOrderDraft(currentPlaceOrderCustomer);
        hidePlaceOrderModal({ discard: true });
        alert("Order submitted successfully for " + nameFromField + ".");

        if (typeof renderMyOrders === "function") {
            renderMyOrders();
        }
    } catch (err) {
        console.error(err);
        alert("Could not submit order.\n" + (err.message || ""));
    } finally {
        window._placeOrderSubmitting = false;
    }
}

window.openWalkInPlaceOrder = openWalkInPlaceOrder;
window.placeOrderDraftKey = placeOrderDraftKey;
window.persistPlaceOrderDraft = persistPlaceOrderDraft;
window.loadPlaceOrderDraft = loadPlaceOrderDraft;
window.clearPlaceOrderDraft = clearPlaceOrderDraft;
window.togglePlaceOrderPackaging = togglePlaceOrderPackaging;
window.placeOrderForCustomer = placeOrderForCustomer;
window.hidePlaceOrderModal = hidePlaceOrderModal;
window.loadPlaceOrderPhotos = loadPlaceOrderPhotos;
window.placeOrderPhotoFamilyAlias = placeOrderPhotoFamilyAlias;
window.placeOrderPhotoRowForFamily = placeOrderPhotoRowForFamily;
window.placeOrderPhotoFuzzyFamily = placeOrderPhotoFuzzyFamily;
window.placeOrderPhotoUrl = placeOrderPhotoUrl;
window.searchPlaceOrderProducts = searchPlaceOrderProducts;
window.addProductToPlaceOrderQty = addProductToPlaceOrderQty;
window.isSalesmanOos = isSalesmanOos;
window.formatOosDisplayDate = formatOosDisplayDate;
window.salesmanOosLabel = salesmanOosLabel;
window.loadSalesmanOutOfStock = loadSalesmanOutOfStock;
window.getOperatingSalesmanEmail = getOperatingSalesmanEmail;
window.getOperatingSalesmanName = getOperatingSalesmanName;
window.isBrianAssignedCustomer = isBrianAssignedCustomer;
window.salesmanDisplayName = salesmanDisplayName;
window.orderLineDisplayName = orderLineDisplayName;
window.resolvePlaceOrderPrice = resolvePlaceOrderPrice;
window.loadBrianPlaceOrderPrices = loadBrianPlaceOrderPrices;
window.addProductToPlaceOrder = addProductToPlaceOrder;
window.renderPlaceOrderItems = renderPlaceOrderItems;
window.updatePlaceOrderQty = updatePlaceOrderQty;
window.updatePlaceOrderPrice = updatePlaceOrderPrice;
window.removePlaceOrderItem = removePlaceOrderItem;
window.notifyMarshallProforma = notifyMarshallProforma;
window.hidePlaceOrderConfirmModal = hidePlaceOrderConfirmModal;
window.isJonathanActing = isJonathanActing;
async function submitPlaceOrderAddOn(details) {
    const target = placeOrderTargetOrder;
    if (!target || !target.id) {
        alert('Choose the order these items belong to.');
        return;
    }
    const { data: fresh, error: loadError } = await supabaseClient
        .from('orders')
        .select('id, invoice_number, customer_id, customer_email, customer_company, customer_name, salesman_email, salesman_name, status, items, notes, shipping_cost, credit, submitted_at, source, salesman_commission_percent')
        .eq('id', target.id)
        .maybeSingle();
    if (loadError) throw loadError;
    if (!fresh || !orderCanReceiveAddOn(fresh)) {
        alert('That order can no longer take added items.');
        return;
    }
    const addedItems = details.addedItems || [];
    const combinedItems = mergeAddOnItems(fresh.items || [], addedItems);
    const combinedTotal = placeOrderItemsTotal(combinedItems);
    const customer = details.customerObj || placeOrderCustomerRecord();
    const location = placeOrderLocationText();
    if (!orderMeetsMinimum(combinedTotal, location, customer)) {
        alert(minimumOrderMessage(combinedTotal, location, customer));
        return;
    }
    const shipping = evaluateFreeShipping(combinedTotal, location, customer);
    const invoiceLabel = placeOrderInvoiceLabel(fresh);
    const addOnNote = [
        'ADD THIS ITEM TO ORDER #' + invoiceLabel,
        'Do not pack or ship this as a separate order.',
        'Shipping already achieved: ' + shipping.declaration,
        'Combined order total: $' + combinedTotal.toFixed(2),
        details.notes ? ('Salesman note: ' + details.notes) : ''
    ].filter(Boolean).join('\n');
    const existingNotes = String(fresh.notes || '').trim();
    const notesToSave = existingNotes ? (existingNotes + '\n\n' + addOnNote) : addOnNote;
    const { data: updated, error: updateError } = await supabaseClient
        .from('orders')
        .update({ items: combinedItems, notes: notesToSave })
        .eq('id', fresh.id)
        .select('id, invoice_number');
    if (updateError) throw updateError;
    if (!updated || !updated.length) throw new Error('Could not add the items to that order.');

    await notifyMarshallProforma({
        skipMarshall: !!(isJonathanActing() && document.getElementById('po-skip-marshall')?.checked),
        orderId: invoiceLabel || fresh.id,
        paymentOnFile: !!details.paymentOnFile,
        customerName: fresh.customer_name,
        companyName: fresh.customer_company,
        customerEmail: fresh.customer_email,
        salesmanName: fresh.salesman_name,
        customerPhone: (customer && customer.phone) || '',
        billingAddress: (typeof formattedCustomerAddress === 'function' && customer)
            ? await formattedCustomerAddress(customer, 'billing')
            : ((customer && (customer.billing_address || customer.billingAddress)) || ''),
        shippingAddress: (typeof formattedCustomerAddress === 'function' && customer)
            ? await formattedCustomerAddress(customer, 'shipping')
            : ((customer && (customer.shipping_address || customer.shippingAddress)) || ''),
        items: addedItems,
        notes: addOnNote,
        shippingCost: fresh.shipping_cost || 0,
        credit: fresh.credit || 0,
        submittedAt: new Date().toISOString(),
        source: fresh.source || 'salesman',
        commissionRate: fresh.salesman_commission_percent || null,
        isAddOn: true,
        addOnItems: addedItems,
        addOnNote: addOnNote,
        shippingDeclaration: shipping.declaration,
        combinedTotal: combinedTotal
    });

    clearPlaceOrderDraft(currentPlaceOrderCustomer);
    hidePlaceOrderModal({ discard: true });
    alert('Added to order #' + invoiceLabel + '. Marshall was sent a pro forma for the added items.');
    if (typeof renderMyOrders === 'function') renderMyOrders();
}

window.submitPlaceOrderAddOn = submitPlaceOrderAddOn;
window.loadPlaceOrderTargets = loadPlaceOrderTargets;
window.onPlaceOrderTargetChange = onPlaceOrderTargetChange;
window.updatePlaceOrderRuleNote = updatePlaceOrderRuleNote;
window.openPlaceOrderConfirmModal = openPlaceOrderConfirmModal;
window.confirmAndSubmitPlaceOrder = confirmAndSubmitPlaceOrder;
window.submitPlaceOrder = submitPlaceOrder;
window.canEditPlaceOrderPrice = canEditPlaceOrderPrice;
