// Admin customer pricing editor: bulk % and individual prices from Needs Pricing Approval.
(function () {
    function customerById(customerId) {
        return (typeof allCustomers !== 'undefined' ? allCustomers : []).find(function (c) {
            return String(c.id) === String(customerId);
        }) || null;
    }

    function salesmanEmailOf(customer) {
        return String((customer && (customer.salesmanEmail || customer.salesman_email)) || '').toLowerCase().trim();
    }

    function numericPrice(raw) {
        if (raw == null || raw === '') return null;
        const text = String(raw).trim();
        if (!text || /market/i.test(text)) return null;
        const n = Number(text);
        if (!isFinite(n) || n < 0) return null;
        return Math.round(n * 100) / 100;
    }

    function displayName(name) {
        if (typeof salesmanSheetDisplayName === 'function') return salesmanSheetDisplayName(name);
        const nick = (window._adminCustomerPricingDisplayNames || {})[name];
        return String(nick || name || '').trim() || name;
    }

    function categoryFor(name) {
        const catalog = (typeof PRODUCT_CATALOG !== 'undefined' ? PRODUCT_CATALOG : []).find(function (p) {
            return p && p.name === name;
        }) || null;
        if (typeof priceSheetDisplayCategories === 'function') {
            const cats = priceSheetDisplayCategories(name, catalog);
            if (cats && cats.length) return cats[0];
        }
        return (catalog && catalog.category) || 'Other';
    }

    function caseSizeFor(name) {
        const catalog = (typeof PRODUCT_CATALOG !== 'undefined' ? PRODUCT_CATALOG : []).find(function (p) {
            return p && p.name === name;
        });
        return (catalog && catalog.caseSize) || '';
    }

    function setEditorStatus(text, isError) {
        const el = document.getElementById('admin-cp-status');
        if (!el) return;
        el.textContent = text || '';
        el.classList.toggle('text-red-700', !!isError);
        el.classList.toggle('text-[#6B4423]', !isError);
    }

    function collectAdminCustomerPrices() {
        const prices = Object.assign({}, window._adminCustomerPricingDraft || {});
        document.querySelectorAll('#admin-customer-pricing-list .admin-cp-price').forEach(function (inp) {
            const name = decodeURIComponent(inp.getAttribute('data-name') || '');
            if (!name) return;
            const n = numericPrice(inp.value);
            if (n == null) return;
            prices[name] = n;
        });
        return prices;
    }

    function pricesDifferFromBase(prices, base) {
        const names = {};
        Object.keys(prices || {}).forEach(function (n) { names[n] = true; });
        Object.keys(base || {}).forEach(function (n) { names[n] = true; });
        return Object.keys(names).some(function (name) {
            const a = numericPrice(prices && prices[name]);
            const b = numericPrice(base && base[name]);
            if (a == null && b == null) return false;
            if (a == null || b == null) return true;
            return Math.abs(a - b) > 0.001;
        });
    }

    async function loadAdminCustomerPricingSource(customer) {
        const salesmanEmail = salesmanEmailOf(customer);
        let basePrices = {};
        let hidden = {};
        let displayNames = {};
        let sourceLabel = '';

        if (salesmanEmail) {
            const { data: salesSheet, error: salesErr } = await supabaseClient
                .from('salesman_price_sheets')
                .select('prices, hidden_prices, display_names, salesman_name')
                .eq('salesman_email', salesmanEmail)
                .maybeSingle();
            if (salesErr) throw salesErr;
            if (salesSheet && salesSheet.prices && typeof salesSheet.prices === 'object') {
                basePrices = Object.assign({}, salesSheet.prices);
                hidden = (salesSheet.hidden_prices && typeof salesSheet.hidden_prices === 'object')
                    ? salesSheet.hidden_prices
                    : {};
                displayNames = (salesSheet.display_names && typeof salesSheet.display_names === 'object')
                    ? salesSheet.display_names
                    : {};
                sourceLabel = 'Salesman sheet' + (salesSheet.salesman_name ? ' (' + salesSheet.salesman_name + ')' : '');
            }
        }

        const { data: custSheet, error: custErr } = await supabaseClient
            .from('customer_price_sheets')
            .select('prices, display_names, salesman_email')
            .eq('customer_id', customer.id)
            .maybeSingle();
        if (custErr) throw custErr;

        let prices = {};
        if (custSheet && custSheet.prices && typeof custSheet.prices === 'object' && Object.keys(custSheet.prices).length) {
            prices = Object.assign({}, custSheet.prices);
            sourceLabel = 'Customer sheet';
            if (custSheet.display_names && typeof custSheet.display_names === 'object') {
                displayNames = Object.assign({}, displayNames, custSheet.display_names);
            }
        } else {
            Object.keys(basePrices).forEach(function (name) {
                if (hidden[name]) return;
                prices[name] = basePrices[name];
            });
        }

        const draft = {};
        Object.keys(prices).forEach(function (name) {
            const n = numericPrice(prices[name]);
            if (n == null) return;
            draft[name] = n;
        });

        return {
            draft: draft,
            basePrices: basePrices,
            displayNames: displayNames,
            sourceLabel: sourceLabel || 'No sheet loaded',
            existingDisplayNames: (custSheet && custSheet.display_names) || null
        };
    }

    function renderAdminCustomerPricingEditor() {
        const list = document.getElementById('admin-customer-pricing-list');
        if (!list) return;
        const draft = window._adminCustomerPricingDraft || {};
        const base = window._adminCustomerPricingBase || {};
        const query = String((document.getElementById('admin-cp-search') || {}).value || '').toLowerCase().trim();
        const names = Object.keys(draft).filter(function (name) {
            if (!query) return true;
            const shown = displayName(name).toLowerCase();
            return shown.indexOf(query) !== -1 || name.toLowerCase().indexOf(query) !== -1;
        }).sort(function (a, b) {
            return displayName(a).localeCompare(displayName(b));
        });

        renderAdminCustomerPricingBulkCategories();

        if (!names.length) {
            list.innerHTML = '<p class="text-sm text-[#6B4423] p-3">' +
                (query ? 'No products match that search.' : 'No prices on this sheet yet.') +
                '</p>';
            return;
        }

        const grouped = {};
        names.forEach(function (name) {
            const cat = categoryFor(name);
            if (!grouped[cat]) grouped[cat] = [];
            grouped[cat].push(name);
        });
        const cats = Object.keys(grouped).sort(function (a, b) {
            if (typeof priceSheetCategorySortIndex === 'function') {
                const diff = priceSheetCategorySortIndex(a) - priceSheetCategorySortIndex(b);
                if (diff) return diff;
            }
            return a.localeCompare(b);
        });

        list.innerHTML = cats.map(function (cat) {
            const rows = grouped[cat].map(function (name) {
                const price = Number(draft[name]);
                const basePrice = numericPrice(base[name]);
                const encoded = encodeURIComponent(name);
                const unit = (typeof isSoldByThePound === 'function' && isSoldByThePound(name)) ? '/lb' : '';
                const baseLabel = basePrice == null ? '—' : ('$' + basePrice.toFixed(2) + unit);
                const changed = basePrice != null && Math.abs(price - basePrice) > 0.001;
                return '<div class="flex flex-wrap items-center gap-3 py-2 border-b border-[#eee]" data-admin-cp-row="' + encoded + '">' +
                    '<div class="flex-1 min-w-[160px]">' +
                    '<p class="text-sm font-semibold brand-green">' + escapeHtml(displayName(name)) + '</p>' +
                    '<p class="text-xs text-[#6B4423]">' + escapeHtml(caseSizeFor(name) || 'Case size not set') +
                    ' · Salesman base: ' + escapeHtml(baseLabel) + '</p>' +
                    '</div>' +
                    '<div class="flex items-center gap-2">' +
                    '<label class="text-xs text-[#6B4423]">Customer price</label>' +
                    '<div class="flex items-center border-2 ' + (changed ? 'border-[#1E4D2B]' : 'border-[#6B4423]') + ' rounded-lg overflow-hidden bg-white">' +
                    '<span class="px-2 py-1.5 text-sm font-semibold text-[#6B4423] bg-[#f8f4eb] border-r border-[#d4b78f]">$</span>' +
                    '<input type="number" step="0.01" min="0" value="' + price.toFixed(2) + '"' +
                    ' class="admin-cp-price w-24 border-0 px-2 py-1.5 text-sm font-semibold focus:outline-none"' +
                    ' data-name="' + encoded + '"' +
                    ' oninput="onAdminCustomerPriceInput(this)">' +
                    '</div>' +
                    (unit ? '<span class="text-xs font-semibold text-[#6B4423]">' + unit + '</span>' : '') +
                    '</div>' +
                    '</div>';
            }).join('');
            const catChecked = adminCustomerPricingBulkCategorySelected(cat) ? ' checked' : '';
            return '<div class="mb-4">' +
                '<label class="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#6B4423] mb-1">' +
                '<input type="checkbox" class="admin-cp-bulk-cat accent-[#1E4D2B]" data-cat="' + escapeHtml(cat) + '"' +
                catChecked + ' onchange="toggleAdminCustomerPricingBulkCategory(this)">' +
                '<span>' + escapeHtml(cat) + ' · ' + grouped[cat].length + '</span></label>' + rows + '</div>';
        }).join('');
        updateAdminCustomerPricingSummary();
    }

    function updateAdminCustomerPricingSummary() {
        const el = document.getElementById('admin-cp-summary');
        if (!el) return;
        const draft = collectAdminCustomerPrices();
        const base = window._adminCustomerPricingBase || {};
        let changed = 0;
        Object.keys(draft).forEach(function (name) {
            const basePrice = numericPrice(base[name]);
            if (basePrice == null || Math.abs(Number(draft[name]) - basePrice) > 0.001) changed += 1;
        });
        const count = Object.keys(draft).length;
        el.textContent = count + ' product' + (count === 1 ? '' : 's') +
            (changed ? (' · ' + changed + ' differ from the salesman sheet') : ' · matches the salesman sheet');
    }

    async function openAdminCustomerPricingEditor(customerId) {
        let customer = customerById(customerId);
        if (!customer && customerId) {
            const { data, error } = await supabaseClient
                .from('customers')
                .select('id, name, company, email, salesman_email, pricing_approved_at, pricing_approved_by, special_pricing, special_price_items')
                .eq('id', customerId)
                .maybeSingle();
            if (error) {
                alert('Could not load customer.\n' + (error.message || ''));
                return;
            }
            if (data) {
                customer = {
                    id: data.id,
                    name: data.name,
                    company: data.company,
                    email: data.email,
                    salesmanEmail: data.salesman_email,
                    pricingApprovedAt: data.pricing_approved_at,
                    specialPricing: !!data.special_pricing,
                    specialPriceItems: Array.isArray(data.special_price_items) ? data.special_price_items : []
                };
            }
        }
        if (!customer) {
            alert('Customer not found.');
            return;
        }

        window._adminCustomerPricingTarget = customer;
        window._adminCustomerPricingDraft = {};
        window._adminCustomerPricingBase = {};
        window._adminCustomerPricingDisplayNames = {};
        window._adminCustomerPricingExistingDisplayNames = null;
        window._adminCustomerPricingBulkCats = null;

        const modal = document.getElementById('admin-customer-pricing-modal');
        const label = document.getElementById('admin-cp-customer-label');
        const list = document.getElementById('admin-customer-pricing-list');
        const bulk = document.getElementById('admin-cp-bulk-pct');
        const search = document.getElementById('admin-cp-search');
        const approveBtn = document.getElementById('admin-cp-save-approve-btn');
        if (label) {
            label.textContent = (customer.company || customer.name || 'Customer') +
                (customer.name && customer.company && customer.name !== customer.company ? (' · ' + customer.name) : '');
        }
        if (bulk) bulk.value = '';
        if (search) search.value = '';
        if (list) list.innerHTML = '<p class="text-sm text-[#6B4423] p-3">Loading price sheet…</p>';
        setEditorStatus('Loading…');
        if (approveBtn) {
            const approved = !!(customer.pricingApprovedAt || customer.pricing_approved_at);
            approveBtn.classList.toggle('hidden', approved);
        }
        if (modal) {
            modal.classList.remove('hidden');
            modal.style.display = 'flex';
        }

        try {
            const loaded = await loadAdminCustomerPricingSource(customer);
            window._adminCustomerPricingDraft = loaded.draft;
            window._adminCustomerPricingBase = loaded.basePrices;
            window._adminCustomerPricingDisplayNames = loaded.displayNames;
            window._spsDisplayNames = loaded.displayNames;
            window._adminCustomerPricingExistingDisplayNames = loaded.existingDisplayNames;
            setEditorStatus(loaded.sourceLabel + ' · edit any price, or apply a bulk % first');
            renderAdminCustomerPricingEditor();
        } catch (err) {
            console.error('openAdminCustomerPricingEditor:', err);
            if (list) list.innerHTML = '<p class="text-sm text-red-600 p-3">Could not load prices.</p>';
            setEditorStatus((err && err.message) || 'Could not load prices.', true);
        }
    }

    function hideAdminCustomerPricingEditor() {
        const modal = document.getElementById('admin-customer-pricing-modal');
        if (modal) {
            modal.classList.add('hidden');
            modal.style.display = 'none';
        }
        window._adminCustomerPricingTarget = null;
        window._adminCustomerPricingDraft = {};
        window._adminCustomerPricingBase = {};
    }

    function onAdminCustomerPriceInput(input) {
        if (!input) return;
        const name = decodeURIComponent(input.getAttribute('data-name') || '');
        const n = numericPrice(input.value);
        if (!name || n == null) return;
        if (!window._adminCustomerPricingDraft) window._adminCustomerPricingDraft = {};
        window._adminCustomerPricingDraft[name] = n;
        updateAdminCustomerPricingSummary();
    }

    function adminCustomerPricingCategories() {
        const draft = window._adminCustomerPricingDraft || {};
        const seen = {};
        Object.keys(draft).forEach(function (name) {
            seen[categoryFor(name)] = true;
        });
        return Object.keys(seen).sort(function (a, b) {
            if (typeof priceSheetCategorySortIndex === 'function') {
                const diff = priceSheetCategorySortIndex(a) - priceSheetCategorySortIndex(b);
                if (diff) return diff;
            }
            return a.localeCompare(b);
        });
    }

    function adminCustomerPricingBulkCategorySelected(cat) {
        const selected = window._adminCustomerPricingBulkCats;
        if (!selected) return true;
        return selected.indexOf(cat) !== -1;
    }

    function selectedAdminCustomerPricingBulkCategories() {
        const cats = adminCustomerPricingCategories();
        if (!window._adminCustomerPricingBulkCats) return cats.slice();
        return cats.filter(function (cat) {
            return window._adminCustomerPricingBulkCats.indexOf(cat) !== -1;
        });
    }

    function renderAdminCustomerPricingBulkCategories() {
        const box = document.getElementById('admin-cp-bulk-cats');
        if (!box) return;
        const cats = adminCustomerPricingCategories();
        if (!cats.length) {
            box.innerHTML = '';
            return;
        }
        const allOn = selectedAdminCustomerPricingBulkCategories().length === cats.length;
        box.innerHTML = '<div class="flex flex-wrap items-center gap-2 mt-1">' +
            '<button type="button" onclick="setAdminCustomerPricingBulkCategories(' + (allOn ? 'false' : 'true') + ')"' +
            ' class="px-2 py-1 text-xs font-semibold border-2 border-[#6B4423] rounded-lg hover:bg-white">' +
            (allOn ? 'Clear categories' : 'Select all categories') + '</button>' +
            cats.map(function (cat) {
                const checked = adminCustomerPricingBulkCategorySelected(cat) ? ' checked' : '';
                return '<label class="inline-flex items-center gap-1 text-xs font-semibold text-[#1E4D2B] bg-white border border-[#d4b78f] rounded-lg px-2 py-1">' +
                    '<input type="checkbox" class="admin-cp-bulk-cat accent-[#1E4D2B]" data-cat="' + escapeHtml(cat) + '"' +
                    checked + ' onchange="toggleAdminCustomerPricingBulkCategory(this)">' +
                    escapeHtml(cat) + '</label>';
            }).join('') +
            '</div>';
    }

    function toggleAdminCustomerPricingBulkCategory(input) {
        if (!input) return;
        const cat = input.getAttribute('data-cat') || '';
        const cats = adminCustomerPricingCategories();
        let selected = window._adminCustomerPricingBulkCats
            ? window._adminCustomerPricingBulkCats.slice()
            : cats.slice();
        const on = input.checked === true;
        if (on && selected.indexOf(cat) === -1) selected.push(cat);
        if (!on) selected = selected.filter(function (item) { return item !== cat; });
        window._adminCustomerPricingBulkCats = selected;
        renderAdminCustomerPricingEditor();
    }

    function setAdminCustomerPricingBulkCategories(selectAll) {
        window._adminCustomerPricingBulkCats = selectAll ? adminCustomerPricingCategories() : [];
        renderAdminCustomerPricingEditor();
    }

    function applyAdminCustomerPricingBulkPercent() {
        const box = document.getElementById('admin-cp-bulk-pct');
        const pct = parseFloat(box && box.value);
        if (isNaN(pct)) {
            alert('Enter a bulk percent, or edit prices one at a time.');
            return;
        }
        if (pct === 0) {
            alert('Enter a percent other than 0.');
            return;
        }
        const draft = collectAdminCustomerPrices();
        const selected = selectedAdminCustomerPricingBulkCategories();
        if (!selected.length) {
            alert('Check at least one category on this approval sheet.');
            return;
        }
        const names = Object.keys(draft).filter(function (name) {
            return selected.indexOf(categoryFor(name)) !== -1;
        });
        if (!names.length) {
            alert('No prices in the selected categories.');
            return;
        }
        const label = (pct > 0 ? '+' : '') + pct + '%';
        const scope = selected.length === adminCustomerPricingCategories().length
            ? 'every category on this approval sheet'
            : selected.join(', ');
        if (!confirm('Apply ' + label + ' to ' + scope + '?\n\nThis changes the numbers on screen. Click Save prices, or Save and approve, to write them.')) {
            return;
        }
        const factor = 1 + (pct / 100);
        names.forEach(function (name) {
            draft[name] = Math.round(Number(draft[name]) * factor * 100) / 100;
        });
        window._adminCustomerPricingDraft = draft;
        renderAdminCustomerPricingEditor();
        setEditorStatus('Applied ' + label + ' to ' + names.length + ' price(s). Save to keep these prices.');
    }

    async function saveAdminCustomerPricing(opts) {
        const approve = !!(opts && opts.approve);
        const customer = window._adminCustomerPricingTarget;
        if (!customer || !customer.id) {
            alert('No customer selected.');
            return;
        }
        const prices = collectAdminCustomerPrices();
        if (!Object.keys(prices).length) {
            alert('No valid prices to save.');
            return;
        }
        const invalid = document.querySelectorAll('#admin-customer-pricing-list .admin-cp-price');
        for (let i = 0; i < invalid.length; i++) {
            if (numericPrice(invalid[i].value) == null) {
                alert('Every visible price needs a number of 0 or more.');
                return;
            }
        }

        const saveBtn = document.getElementById('admin-cp-save-btn');
        const approveBtn = document.getElementById('admin-cp-save-approve-btn');
        if (saveBtn) saveBtn.disabled = true;
        if (approveBtn) approveBtn.disabled = true;
        setEditorStatus('Saving…');

        try {
            const salesmanEmail = salesmanEmailOf(customer);
            const payload = {
                customer_id: customer.id,
                salesman_email: salesmanEmail || null,
                prices: prices,
                updated_at: new Date().toISOString()
            };
            const displayNames = window._adminCustomerPricingExistingDisplayNames || window._adminCustomerPricingDisplayNames;
            if (displayNames && typeof displayNames === 'object') payload.display_names = displayNames;

            const { error: sheetErr } = await supabaseClient
                .from('customer_price_sheets')
                .upsert(payload, { onConflict: 'customer_id' });
            if (sheetErr) throw sheetErr;

            const custom = pricesDifferFromBase(prices, window._adminCustomerPricingBase || {});
            const customerUpdate = { updated_at: new Date().toISOString() };
            if (custom) customerUpdate.special_pricing = true;

            const alreadyApproved = !!(customer.pricingApprovedAt || customer.pricing_approved_at);
            if (approve && !alreadyApproved) {
                const admin = JSON.parse(localStorage.getItem('currentUser') || '{}');
                customerUpdate.pricing_approved_at = new Date().toISOString();
                customerUpdate.pricing_approved_by = admin.fullName || admin.name || admin.email || 'Admin';
            }

            if (custom || (approve && !alreadyApproved)) {
                const { error: custErr } = await supabaseClient
                    .from('customers')
                    .update(customerUpdate)
                    .eq('id', customer.id);
                if (custErr) throw custErr;
            }

            if (typeof logAdminActivity === 'function') {
                logAdminActivity({
                    action: 'edit',
                    entityType: 'customer_sheet',
                    entityLabel: customer.company || customer.name || customer.id,
                    summary: (approve && !alreadyApproved ? 'Saved and approved ' : 'Saved ') +
                        Object.keys(prices).length + ' customer price(s)'
                });
            }

            if (typeof loadCustomers === 'function') await loadCustomers();
            const refreshed = customerById(customer.id) || customer;
            if (approve && !alreadyApproved && typeof notifyCustomerPricingReady === 'function') {
                await notifyCustomerPricingReady(refreshed);
            }
            if (typeof updateNeedsPricingBadge === 'function') await updateNeedsPricingBadge();

            hideAdminCustomerPricingEditor();
            const needsModal = document.getElementById('needs-pricing-modal');
            if (needsModal && !needsModal.classList.contains('hidden') && typeof showNeedsPricingPanel === 'function') {
                await showNeedsPricingPanel();
            }
            alert(approve && !alreadyApproved
                ? 'Customer prices saved and pricing approved.'
                : 'Customer prices saved.');
        } catch (err) {
            console.error('saveAdminCustomerPricing:', err);
            setEditorStatus((err && err.message) || 'Could not save prices.', true);
            alert('Could not save customer prices.\n' + ((err && err.message) || ''));
        } finally {
            if (saveBtn) saveBtn.disabled = false;
            if (approveBtn) approveBtn.disabled = false;
        }
    }

    window.openAdminCustomerPricingEditor = openAdminCustomerPricingEditor;
    window.hideAdminCustomerPricingEditor = hideAdminCustomerPricingEditor;
    window.renderAdminCustomerPricingEditor = renderAdminCustomerPricingEditor;
    window.onAdminCustomerPriceInput = onAdminCustomerPriceInput;
    window.applyAdminCustomerPricingBulkPercent = applyAdminCustomerPricingBulkPercent;
    window.toggleAdminCustomerPricingBulkCategory = toggleAdminCustomerPricingBulkCategory;
    window.setAdminCustomerPricingBulkCategories = setAdminCustomerPricingBulkCategories;
    window.saveAdminCustomerPricing = saveAdminCustomerPricing;
})();
