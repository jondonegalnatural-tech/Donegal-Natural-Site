(function () {
  const talkers = window.SHELF_TALKERS || [];
  const preview = document.getElementById("preview");
  const sheets = document.getElementById("print-sheets");
  const filters = document.getElementById("filters");
  const countEl = document.getElementById("count");
  const selected = new Set(talkers.map((item) => item.id));
  let activeCategory = "All";

  const categories = ["All", ...new Set(talkers.map((item) => item.category))];

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function talkerMarkup(item) {
    const brandClass = item.kind === "brand" ? " brand" : "";
    const photoStyle = [
      item.photoPosition ? `object-position:${item.photoPosition}` : "",
      item.photoScale ? `--photo-scale:${item.photoScale}` : "",
      item.photoFit ? `--photo-fit:${item.photoFit}` : ""
    ].filter(Boolean).join(";");
    const benefits = (item.benefits || [])
      .map((line) => `<li>${escapeHtml(line)}</li>`)
      .join("");
    const headline = item.headline
      ? `<p class="headline">${escapeHtml(item.headline)}</p>`
      : "";

    return `
      <article class="talker${brandClass}" data-id="${escapeHtml(item.id)}">
        <header class="talker-header">
          <img src="../media/logo.png" alt="Donegal Natural Dog Treats">
          <div class="header-tag">The Holistic Treat<br>Marietta, PA</div>
        </header>
        <div class="talker-photo">
          <img src="${escapeHtml(item.photo)}" alt="${escapeHtml(item.name)}" style="${photoStyle}">
        </div>
        <div class="talker-body">
          <p class="kicker">${escapeHtml(item.kicker)}</p>
          <h2>${escapeHtml(item.name)}</h2>
          ${headline}
          <ul class="benefits">${benefits}</ul>
          <p class="ingredients"><strong>Ingredients:</strong> ${escapeHtml(item.ingredients)}</p>
          <div class="talker-footer">
            <p class="sizes">${escapeHtml(item.sizes)}</p>
            ${item.kind === "brand" ? "" : `<div class="price-box"><span>Price</span><strong></strong></div>`}
          </div>
        </div>
      </article>
    `;
  }

  function visibleTalkers() {
    return talkers.filter((item) => activeCategory === "All" || item.category === activeCategory);
  }

  function selectedTalkers() {
    return talkers.filter((item) => selected.has(item.id));
  }

  function renderFilters() {
    filters.innerHTML = categories
      .map((category) => {
        const active = category === activeCategory ? " active" : "";
        return `<button type="button" class="chip${active}" data-category="${escapeHtml(category)}">${escapeHtml(category)}</button>`;
      })
      .join("");
  }

  function renderPreview() {
    const items = visibleTalkers();
    preview.innerHTML = items
      .map((item) => {
        const checked = selected.has(item.id) ? "checked" : "";
        const skipped = selected.has(item.id) ? "" : " skipped";
        return `
          <section class="preview-card${skipped}">
            <div class="preview-head">
              <label>
                <input type="checkbox" data-id="${escapeHtml(item.id)}" ${checked}>
                ${escapeHtml(item.name)}
              </label>
              <span>${escapeHtml(item.category)}</span>
            </div>
            <div class="preview-frame">
              <div class="preview-scale">${talkerMarkup(item)}</div>
            </div>
          </section>
        `;
      })
      .join("");
    countEl.textContent = `${selected.size} of ${talkers.length} talkers selected for print.`;
  }

  function slotMarkup(item) {
    if (!item) return "";
    return `
      ${talkerMarkup(item)}
      <span class="crop tl"></span>
      <span class="crop tr"></span>
      <span class="crop bl"></span>
      <span class="crop br"></span>
    `;
  }

  function renderSheets() {
    const items = selectedTalkers();
    const pages = [];
    for (let i = 0; i < items.length; i += 2) {
      const left = items[i];
      const right = items[i + 1];
      pages.push(`
        <section class="sheet">
          <div class="sheet-slot left">${slotMarkup(left)}</div>
          ${right ? `<div class="sheet-slot right">${slotMarkup(right)}</div>` : ""}
          <p class="cut-note">Print at 100% on letter cardstock. Cut on the crop marks. Each talker is 4 × 6 inches.</p>
        </section>
      `);
    }
    sheets.innerHTML = pages.join("");
  }

  function render() {
    renderFilters();
    renderPreview();
    renderSheets();
  }

  filters.addEventListener("click", (event) => {
    const button = event.target.closest("[data-category]");
    if (!button) return;
    activeCategory = button.getAttribute("data-category");
    render();
  });

  preview.addEventListener("change", (event) => {
    const input = event.target.closest("input[data-id]");
    if (!input) return;
    if (input.checked) selected.add(input.getAttribute("data-id"));
    else selected.delete(input.getAttribute("data-id"));
    renderPreview();
    renderSheets();
  });

  document.getElementById("select-visible").addEventListener("click", () => {
    visibleTalkers().forEach((item) => selected.add(item.id));
    renderPreview();
    renderSheets();
  });

  document.getElementById("clear-visible").addEventListener("click", () => {
    visibleTalkers().forEach((item) => selected.delete(item.id));
    renderPreview();
    renderSheets();
  });

  document.getElementById("print-talkers").addEventListener("click", () => {
    renderSheets();
    window.print();
  });

  if (new URLSearchParams(window.location.search).has("print")) {
    document.body.classList.add("print-mode");
  }

  render();
})();
