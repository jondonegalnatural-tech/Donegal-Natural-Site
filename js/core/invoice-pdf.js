/**
 * Letter-size invoice PDF download from the open #order-invoice-sheet modal.
 * Uses jsPDF + autoTable (not html2canvas) so typical orders fit on one page.
 */

function invoiceDownloadFilename() {
    const raw = (document.getElementById('inv-number') && document.getElementById('inv-number').textContent) || 'invoice';
    const safe = String(raw).trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    return (safe || 'invoice') + '.pdf';
}

function invoiceSheetText(el) {
    return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : '';
}

function invoiceDescriptionFromCell(el) {
    if (!el) return '';
    const note = el.querySelector('.invoice-packaging-note');
    const clone = el.cloneNode(true);
    clone.querySelectorAll('.invoice-packaging-note').forEach(function (n) { n.remove(); });
    const title = String(clone.textContent || '').replace(/\s+/g, ' ').trim();
    const noteText = note ? String(note.textContent || '').replace(/\s+/g, ' ').trim() : '';
    if (title && noteText) return title + '\n' + noteText;
    return title || noteText;
}

function invoiceSheetLines(el) {
    if (!el) return [];
    const paras = el.querySelectorAll('p');
    if (paras.length) {
        return Array.from(paras).map(function (p) {
            return String(p.textContent || '').replace(/\s+/g, ' ').trim();
        }).filter(Boolean);
    }
    const text = String(el.textContent || '').trim();
    if (!text || text === '—') return [];
    return text.split(/\n+/).map(function (line) {
        return line.replace(/\s+/g, ' ').trim();
    }).filter(Boolean);
}

/** Keep intentional line breaks in notes (ORDER UPDATED logs, lists, etc.). */
function invoiceSheetNotes(el) {
    if (!el) return '';
    // Prefer textContent so \n from notesEl.textContent = raw is preserved
    // even if white-space CSS is missing. Fall back to innerText for rare HTML notes.
    let raw = String(el.textContent || '');
    if (!/\n/.test(raw) && el.innerText != null) {
        const styled = String(el.innerText || '');
        if (/\n/.test(styled)) raw = styled;
    }
    const cleaned = raw
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    if (!cleaned || cleaned === '—') return '';
    return cleaned;
}

/** Wrap notes for PDF while preserving blank lines and list structure. */
function wrapInvoiceNotesForPdf(doc, notesText, maxWidth) {
    const source = String(notesText || '').trim() || '—';
    const paragraphs = source.split('\n');
    const out = [];
    paragraphs.forEach(function (para) {
        const line = String(para).replace(/[ \t]+/g, ' ').trimEnd();
        if (!line.trim()) {
            out.push('');
            return;
        }
        const wrapped = doc.splitTextToSize(line, maxWidth);
        wrapped.forEach(function (w) { out.push(w); });
    });
    return out.length ? out : ['—'];
}

function collectInvoiceSheetData() {
    const sheet = document.getElementById('order-invoice-sheet');
    if (!sheet) return null;

    const title = invoiceSheetText(document.getElementById('inv-title')) || 'INVOICE';
    const number = invoiceSheetText(document.getElementById('inv-number')) || '—';
    const date = invoiceSheetText(document.getElementById('inv-date')) || '—';
    const statusEl = document.getElementById('inv-status');
    const status = invoiceSheetText(statusEl);
    const statusVisible = !!(statusEl && !statusEl.classList.contains('hidden') && status && status !== '—');

    const bannerEl = document.getElementById('inv-updated-banner');
    const updatedBanner = (bannerEl && !bannerEl.classList.contains('hidden'))
        ? invoiceSheetText(bannerEl)
        : '';

    const items = [];
    const rows = sheet.querySelectorAll('#inv-items-body tr');
    rows.forEach(function (tr) {
        const cells = tr.querySelectorAll('td');
        if (!cells.length) return;
        if (cells.length === 1 || (cells[0] && cells[0].hasAttribute('colspan'))) {
            const label = invoiceSheetText(cells[0]);
            if (label && !/^no line items$/i.test(label)) {
                items.push({ section: label });
            }
            return;
        }
        items.push({
            qty: invoiceSheetText(cells[0]),
            description: invoiceDescriptionFromCell(cells[1]) || invoiceSheetText(cells[1]),
            unit: invoiceSheetText(cells[2]),
            total: invoiceSheetText(cells[3])
        });
    });

    const creditRow = document.getElementById('inv-credit-row');
    const creditVisible = !!(creditRow && !creditRow.classList.contains('hidden'));

    return {
        title: title,
        number: number,
        date: date,
        status: statusVisible ? status : '',
        updatedBanner: updatedBanner,
        billTo: invoiceSheetLines(document.getElementById('inv-bill-to')),
        shipTo: invoiceSheetLines(document.getElementById('inv-ship-to')),
        items: items,
        notes: invoiceSheetNotes(document.getElementById('inv-notes')),
        subtotal: invoiceSheetText(document.getElementById('inv-subtotal')) || '$0.00',
        shipping: invoiceSheetText(document.getElementById('inv-shipping')) || '$0.00',
        credit: creditVisible ? invoiceSheetText(document.getElementById('inv-credit')) : '',
        total: invoiceSheetText(document.getElementById('inv-total')) || '$0.00'
    };
}

function buildInvoicePdfFromData(data) {
    const jsPdfCtor = (window.jspdf && window.jspdf.jsPDF) ? window.jspdf.jsPDF : window.jsPDF;
    if (!jsPdfCtor) {
        throw new Error('PDF library not loaded');
    }

    const doc = new jsPdfCtor({ unit: 'pt', format: 'letter', compress: true });
    if (typeof doc.autoTable !== 'function') {
        throw new Error('PDF table plugin not loaded');
    }

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 36;
    const contentWidth = pageWidth - (margin * 2);
    const green = [30, 77, 43];
    const gold = [212, 183, 143];
    const cream = [248, 244, 235];
    const brown = [107, 68, 35];
    const ink = [40, 28, 16];

    const itemCount = (data.items || []).filter(function (row) { return !row.section; }).length;
    const compact = itemCount > 14;
    const bodyFont = compact ? 8 : 9;
    const cellPad = compact ? 2.5 : 3.5;

    function drawHeader() {
        doc.setFillColor(green[0], green[1], green[2]);
        doc.rect(0, 0, pageWidth, 54, 'F');
        doc.setTextColor(gold[0], gold[1], gold[2]);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.text('Donegal Natural Dog Treats', margin, 24);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text('258 W Front St  ·  Marietta, PA 17547  ·  (800) 223-0017', margin, 40);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text(String(data.title || 'INVOICE'), pageWidth - margin, 28, { align: 'right' });
        doc.setFillColor(gold[0], gold[1], gold[2]);
        doc.rect(0, 54, pageWidth, 4, 'F');
    }

    function drawFooter() {
        const pageCount = doc.internal.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setDrawColor(gold[0], gold[1], gold[2]);
            doc.setLineWidth(0.6);
            doc.line(margin, pageHeight - 28, pageWidth - margin, pageHeight - 28);
            doc.setTextColor(brown[0], brown[1], brown[2]);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.text(
                'Donegal Natural Dog Treats  ·  Terms: Net 10 days  ·  Page ' + i + ' of ' + pageCount,
                pageWidth / 2,
                pageHeight - 14,
                { align: 'center' }
            );
        }
    }

    drawHeader();
    let y = 72;

    if (data.updatedBanner) {
        doc.setFillColor(194, 65, 12);
        doc.roundedRect(margin, y, contentWidth, 18, 2, 2, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(String(data.updatedBanner), margin + 8, y + 12);
        y += 26;
    }

    // Invoice meta
    const metaBoxW = (contentWidth - 10) / 2;
    doc.setFillColor(green[0], green[1], green[2]);
    doc.roundedRect(margin, y, metaBoxW, 34, 3, 3, 'F');
    doc.roundedRect(margin + metaBoxW + 10, y, metaBoxW, 34, 3, 3, 'F');
    doc.setTextColor(gold[0], gold[1], gold[2]);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text('INVOICE NO.', margin + 10, y + 12);
    doc.text('DATE', margin + metaBoxW + 20, y + 12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(String(data.number || '—'), margin + 10, y + 26);
    doc.text(String(data.date || '—'), margin + metaBoxW + 20, y + 26);
    y += 44;

    if (data.status) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(brown[0], brown[1], brown[2]);
        doc.text('Status: ' + data.status, margin, y);
        y += 14;
    }

    // Bill To / Ship To
    const addrW = metaBoxW;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    function wrappedLineCount(lines) {
        const list = lines.length ? lines : ['—'];
        let count = 0;
        list.forEach(function (line) {
            count += doc.splitTextToSize(String(line), addrW - 16).length;
        });
        return Math.max(count, 1);
    }
    const addrBoxH = Math.max(
        48,
        26 + (Math.max(wrappedLineCount(data.billTo), wrappedLineCount(data.shipTo)) * 11)
    );

    function drawAddressBox(x, label, lines) {
        doc.setDrawColor(gold[0], gold[1], gold[2]);
        doc.setFillColor(green[0], green[1], green[2]);
        doc.roundedRect(x, y, addrW, 16, 2, 2, 'F');
        doc.setTextColor(gold[0], gold[1], gold[2]);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(label, x + 8, y + 11);
        doc.setDrawColor(gold[0], gold[1], gold[2]);
        doc.setLineWidth(0.8);
        doc.roundedRect(x, y + 16, addrW, addrBoxH - 16, 2, 2, 'S');
        doc.setTextColor(ink[0], ink[1], ink[2]);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        const list = lines.length ? lines : ['—'];
        let ly = y + 30;
        list.forEach(function (line) {
            const wrapped = doc.splitTextToSize(String(line), addrW - 16);
            wrapped.forEach(function (wline) {
                doc.text(wline, x + 8, ly);
                ly += 11;
            });
        });
    }

    drawAddressBox(margin, 'BILL TO', data.billTo);
    drawAddressBox(margin + addrW + 10, 'SHIP TO', data.shipTo);
    y += addrBoxH + 14;

    const body = (data.items || []).map(function (row) {
        if (row.section) {
            return [{ content: String(row.section), colSpan: 4, styles: { halign: 'center', fontStyle: 'bold', fillColor: cream, textColor: green, fontSize: 8 } }];
        }
        return [String(row.qty || ''), String(row.description || ''), String(row.unit || ''), String(row.total || '')];
    });

    if (!body.length) {
        body.push(['—', 'No line items', '—', '—']);
    }

    doc.autoTable({
        startY: y,
        head: [['QTY', 'DESCRIPTION', 'UNIT COST', 'TOTAL']],
        body: body,
        theme: 'grid',
        styles: {
            font: 'helvetica',
            fontSize: bodyFont,
            textColor: ink,
            lineColor: gold,
            lineWidth: 0.4,
            cellPadding: cellPad,
            valign: 'top'
        },
        headStyles: {
            fillColor: green,
            textColor: gold,
            fontStyle: 'bold',
            fontSize: bodyFont
        },
        columnStyles: {
            0: { cellWidth: 42, fontStyle: 'bold', halign: 'left' },
            1: { cellWidth: contentWidth - 42 - 72 - 72, halign: 'left' },
            2: { cellWidth: 72, halign: 'right' },
            3: { cellWidth: 72, halign: 'right', fontStyle: 'bold' }
        },
        didParseCell: function (hook) {
            if (hook.section === 'head' && (hook.column.index === 2 || hook.column.index === 3)) {
                hook.cell.styles.halign = 'right';
            }
        },
        margin: { left: margin, right: margin, top: 72, bottom: 40 },
        didDrawPage: function (hookData) {
            if (hookData.pageNumber > 1) drawHeader();
        }
    });

    y = doc.lastAutoTable.finalY + 12;
    const notesText = data.notes || '—';
    const notesLineH = 10;
    const notesPadX = 8;
    const notesHeaderH = 16;
    const notesTopPad = 12;
    const notesBottomPad = 10;

    // Estimate wrapped line count at side-by-side width to decide layout
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const sideNotesW = contentWidth * 0.55;
    const sidePreview = wrapInvoiceNotesForPdf(doc, notesText, sideNotesW - (notesPadX * 2));
    const useStackedNotes = sidePreview.length > 8 || String(notesText).split('\n').length > 6;

    const totalsW = useStackedNotes ? Math.min(220, contentWidth * 0.42) : (contentWidth - sideNotesW - 12);
    const totalsX = useStackedNotes ? (pageWidth - margin - totalsW) : (margin + sideNotesW + 12);

    function totalRow(label, value, opts) {
        opts = opts || {};
        doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
        doc.setFontSize(opts.size || 9);
        doc.setTextColor(opts.color ? opts.color[0] : brown[0], opts.color ? opts.color[1] : brown[1], opts.color ? opts.color[2] : brown[2]);
        doc.text(label, totalsX, ty);
        doc.text(String(value), totalsX + totalsW, ty, { align: 'right' });
        ty += opts.gap || 14;
    }

    function drawTotalsBlock(startY) {
        ty = startY;
        totalRow('SUBTOTAL', data.subtotal);
        totalRow('SHIPPING', data.shipping);
        if (data.credit) totalRow('CREDIT', data.credit, { color: [153, 27, 27] });
        doc.setDrawColor(gold[0], gold[1], gold[2]);
        doc.line(totalsX, ty - 4, totalsX + totalsW, ty - 4);
        ty += 6;
        totalRow('TOTAL', data.total, { bold: true, size: 12, color: green, gap: 16 });
        return ty;
    }

    function drawNotesBox(x, boxW, startY, lines) {
        const bodyLines = lines.length ? lines : ['—'];
        let idx = 0;
        let cursorY = startY;

        while (idx < bodyLines.length) {
            const remaining = bodyLines.length - idx;
            const avail = pageHeight - 40 - cursorY;
            const fullH = notesHeaderH + notesTopPad + (remaining * notesLineH) + notesBottomPad;
            let linesThisPage = remaining;

            if (fullH > avail && avail < 80) {
                doc.addPage();
                drawHeader();
                cursorY = 72;
            } else if (fullH > avail) {
                const fit = Math.max(1, Math.floor((avail - notesHeaderH - notesTopPad - notesBottomPad) / notesLineH));
                linesThisPage = Math.min(remaining, fit);
            }

            const chunk = bodyLines.slice(idx, idx + linesThisPage);
            const notesH = Math.max(
                48,
                notesHeaderH + notesTopPad + (chunk.length * notesLineH) + notesBottomPad
            );
            const label = idx === 0 ? 'NOTES' : 'NOTES (cont.)';

            doc.setFillColor(green[0], green[1], green[2]);
            doc.roundedRect(x, cursorY, boxW, notesHeaderH, 2, 2, 'F');
            doc.setTextColor(gold[0], gold[1], gold[2]);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8);
            doc.text(label, x + notesPadX, cursorY + 11);
            doc.setDrawColor(gold[0], gold[1], gold[2]);
            doc.setLineWidth(0.8);
            doc.roundedRect(x, cursorY + notesHeaderH, boxW, notesH - notesHeaderH, 2, 2, 'S');
            doc.setTextColor(ink[0], ink[1], ink[2]);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);

            let ly = cursorY + notesHeaderH + notesTopPad;
            chunk.forEach(function (line) {
                if (line) doc.text(String(line), x + notesPadX, ly);
                ly += notesLineH;
            });

            idx += linesThisPage;
            cursorY = cursorY + notesH + 8;
            if (idx < bodyLines.length) {
                doc.addPage();
                drawHeader();
                cursorY = 72;
            }
        }

        return cursorY;
    }

    let ty = y + 8;
    if (useStackedNotes) {
        // Totals first (right-aligned), then full-width notes so long edit logs stay readable
        if (y + 70 > pageHeight - 40) {
            doc.addPage();
            drawHeader();
            y = 72;
        }
        const totalsEnd = drawTotalsBlock(y + 8);
        y = drawNotesBox(margin, contentWidth, totalsEnd + 8, wrapInvoiceNotesForPdf(doc, notesText, contentWidth - (notesPadX * 2)));
    } else {
        const notesLines = wrapInvoiceNotesForPdf(doc, notesText, sideNotesW - (notesPadX * 2));
        const notesH = Math.max(
            48,
            notesHeaderH + notesTopPad + (notesLines.length * notesLineH) + notesBottomPad
        );
        if (y + Math.max(notesH, 70) > pageHeight - 40) {
            doc.addPage();
            drawHeader();
            y = 72;
        }
        const notesEnd = drawNotesBox(margin, sideNotesW, y, notesLines);
        const totalsEnd = drawTotalsBlock(y + 8);
        y = Math.max(notesEnd, totalsEnd) + 10;
    }
    if (y > pageHeight - 40) {
        doc.addPage();
        drawHeader();
        y = 72;
    }

    doc.setTextColor(brown[0], brown[1], brown[2]);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('Terms of payment: 10 days', pageWidth / 2, y, { align: 'center' });
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    const thanks = doc.splitTextToSize(
        'Please allow 7 to 10 business days for your order to be shipped. It has been a pleasure doing business with you. Thank you.',
        contentWidth
    );
    doc.text(thanks, pageWidth / 2, y + 12, { align: 'center' });

    drawFooter();
    return doc;
}

async function downloadOrderInvoice() {
    if (typeof loadPdfLibs === 'function') {
        try { await loadPdfLibs(); } catch (e) {}
    }

    const modal = document.getElementById('order-invoice-modal');
    if (!modal || modal.classList.contains('hidden')) {
        alert('Open an invoice first.');
        return;
    }

    const data = collectInvoiceSheetData();
    if (!data) {
        alert('Open an invoice first.');
        return;
    }

    const btn = document.getElementById('inv-download-btn') || document.getElementById('sm-inv-download-btn');
    if (btn && btn.getAttribute('data-busy') === '1') return;
    const prevLabel = btn ? btn.textContent : 'Download';
    if (btn) {
        btn.setAttribute('data-busy', '1');
        btn.disabled = true;
        btn.textContent = 'Downloading…';
    }

    try {
        const doc = buildInvoicePdfFromData(data);
        doc.save(invoiceDownloadFilename());
    } catch (err) {
        console.error('downloadOrderInvoice', err);
        alert('Could not download the invoice. Try Print and choose Save as PDF.');
    } finally {
        if (btn) {
            btn.removeAttribute('data-busy');
            btn.disabled = false;
            btn.textContent = prevLabel || 'Download';
        }
    }
}

/**
 * Print the open invoice via a hidden iframe.
 * Avoids blank pages from window.print() + visibility CSS on fixed modals.
 */
function printOrderInvoice() {
    const modal = document.getElementById('order-invoice-modal');
    const sheet = document.getElementById('order-invoice-sheet');
    if (!modal || modal.classList.contains('hidden') || !sheet) {
        alert('Open an invoice first.');
        return;
    }

    const clone = sheet.cloneNode(true);
    clone.querySelectorAll('.invoice-no-print').forEach(function (el) { el.remove(); });
    clone.querySelectorAll('.hidden').forEach(function (el) { el.remove(); });

    let frame = document.getElementById('order-invoice-print-frame');
    if (!frame) {
        frame = document.createElement('iframe');
        frame.id = 'order-invoice-print-frame';
        frame.setAttribute('aria-hidden', 'true');
        frame.setAttribute('title', 'Invoice print');
        frame.style.position = 'fixed';
        frame.style.right = '0';
        frame.style.bottom = '0';
        frame.style.width = '0';
        frame.style.height = '0';
        frame.style.border = '0';
        document.body.appendChild(frame);
    }

    const title = (document.getElementById('inv-number') && document.getElementById('inv-number').textContent)
        ? ('Invoice ' + String(document.getElementById('inv-number').textContent).trim())
        : 'Invoice';
    const baseHref = (document.querySelector('base') && document.querySelector('base').href)
        || (window.location.origin + window.location.pathname.replace(/[^/]*$/, ''));

    const doc = frame.contentWindow.document;
    doc.open();
    doc.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><title>' + title.replace(/</g, '') + '</title>');
    doc.write('<base href="' + baseHref + '">');
    doc.write('<style>');
    doc.write('@page{size:letter;margin:0.4in;}');
    doc.write('*{box-sizing:border-box;}');
    doc.write('body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;background:#fff;font-size:10pt;}');
    doc.write('img{height:56px!important;width:auto!important;max-width:160px;object-fit:contain;}');
    doc.write('h2{font-size:18pt;margin:0;color:#1E4D2B;}');
    doc.write('.brand-green{color:#1E4D2B;}');
    doc.write('table{width:100%;border-collapse:collapse;font-size:9pt;}');
    doc.write('th,td{padding:0.28rem 0.4rem;text-align:left;vertical-align:top;}');
    doc.write('th{background:#1E4D2B;color:#d4b78f;}');
    doc.write('.mb-6{margin-bottom:0.55rem;}');
    doc.write('.mb-3{margin-bottom:0.35rem;}');
    doc.write('.mt-2{margin-top:0.35rem;}');
    doc.write('.mt-3{margin-top:0.45rem;}');
    doc.write('.gap-2{gap:0.35rem;}');
    doc.write('.gap-4{gap:0.5rem;}');
    doc.write('.gap-6{gap:0.75rem;}');
    doc.write('.p-3{padding:0.35rem 0.45rem;}');
    doc.write('.px-3{padding-left:0.45rem;padding-right:0.45rem;}');
    doc.write('.px-4{padding-left:0.55rem;padding-right:0.55rem;}');
    doc.write('.py-2{padding-top:0.3rem;padding-bottom:0.3rem;}');
    doc.write('.py-3{padding-top:0.4rem;padding-bottom:0.4rem;}');
    doc.write('.pt-2{padding-top:0.35rem;}');
    doc.write('.text-xs{font-size:0.7rem;}');
    doc.write('.text-sm{font-size:0.85rem;}');
    doc.write('.text-lg{font-size:1.05rem;}');
    doc.write('.text-3xl{font-size:1.6rem;}');
    doc.write('.font-bold{font-weight:700;}');
    doc.write('.font-semibold{font-weight:600;}');
    doc.write('.font-medium{font-weight:500;}');
    doc.write('.font-mono{font-family:ui-monospace,Menlo,Consolas,monospace;}');
    doc.write('.uppercase{text-transform:uppercase;}');
    doc.write('.tracking-wide{letter-spacing:0.04em;}');
    doc.write('.italic{font-style:italic;}');
    doc.write('.text-center{text-align:center;}');
    doc.write('.text-right{text-align:right;}');
    doc.write('.leading-relaxed{line-height:1.45;}');
    doc.write('.whitespace-pre-wrap{white-space:pre-wrap;}');
    doc.write('.break-all{word-break:break-all;}');
    doc.write('.flex{display:flex;}');
    doc.write('.flex-col{flex-direction:column;}');
    doc.write('.items-start{align-items:flex-start;}');
    doc.write('.items-end{align-items:flex-end;}');
    doc.write('.justify-between{justify-content:space-between;}');
    doc.write('.self-end{align-self:flex-end;}');
    doc.write('.space-y-0\\.5>*+*{margin-top:0.125rem;}');
    doc.write('.space-y-2>*+*{margin-top:0.4rem;}');
    doc.write('.grid{display:grid;}');
    doc.write('.grid-cols-2{grid-template-columns:1fr 1fr;}');
    doc.write('.grid.grid-cols-1{grid-template-columns:1fr 1fr;}');
    doc.write('.rounded-xl,.rounded-2xl{border-radius:6px;}');
    doc.write('.overflow-hidden{overflow:hidden;}');
    doc.write('.border{border:1px solid #d4b78f;}');
    doc.write('.border-2{border:2px solid #6B4423;}');
    doc.write('.border-t{border-top:1px solid #d4b78f;}');
    doc.write('.border-\\[\\#d4b78f\\]{border-color:#d4b78f;}');
    doc.write('.border-\\[\\#1E4D2B\\]{border-color:#1E4D2B;}');
    doc.write('.bg-white{background:#fff;}');
    doc.write('.bg-\\[\\#1E4D2B\\]{background:#1E4D2B;}');
    doc.write('.bg-\\[\\#c2410c\\]{background:#c2410c;}');
    doc.write('.text-\\[\\#1E4D2B\\]{color:#1E4D2B;}');
    doc.write('.text-\\[\\#6B4423\\]{color:#6B4423;}');
    doc.write('.text-\\[\\#d4b78f\\]{color:#d4b78f;}');
    doc.write('.text-white{color:#fff;}');
    doc.write('.text-red-700{color:#b91c1c;}');
    doc.write('.opacity-90{opacity:0.9;}');
    doc.write('.min-h-\\[72px\\]{min-height:0;}');
    doc.write('#order-invoice-sheet{border:none!important;max-width:none!important;width:100%!important;padding:0!important;box-shadow:none!important;border-radius:0!important;max-height:none!important;overflow:visible!important;}');
    doc.write('</style></head><body>');
    doc.write(clone.outerHTML);
    doc.write('</body></html>');
    doc.close();

    const triggerPrint = function () {
        try {
            frame.contentWindow.focus();
            frame.contentWindow.print();
        } catch (err) {
            console.error('printOrderInvoice', err);
            alert('Could not open the print dialog. Try Download and open the PDF instead.');
        }
    };

    // Wait briefly so images (logo) can load before the print dialog
    const imgs = frame.contentWindow.document.images;
    if (!imgs || !imgs.length) {
        setTimeout(triggerPrint, 50);
        return;
    }
    let pending = imgs.length;
    let done = false;
    const finish = function () {
        if (done) return;
        done = true;
        setTimeout(triggerPrint, 50);
    };
    Array.prototype.forEach.call(imgs, function (img) {
        if (img.complete) {
            pending -= 1;
            if (pending <= 0) finish();
            return;
        }
        img.addEventListener('load', function () {
            pending -= 1;
            if (pending <= 0) finish();
        });
        img.addEventListener('error', function () {
            pending -= 1;
            if (pending <= 0) finish();
        });
    });
    if (pending <= 0) finish();
    setTimeout(finish, 1200);
}

function setInvoiceStatusBadge(text) {
    const el = document.getElementById('inv-status');
    if (!el) return;
    const value = String(text || '').trim();
    if (!value || value === '—') {
        el.textContent = '';
        el.classList.add('hidden');
        return;
    }
    el.textContent = value;
    el.classList.remove('hidden');
}

window.invoiceDownloadFilename = invoiceDownloadFilename;
window.collectInvoiceSheetData = collectInvoiceSheetData;
window.buildInvoicePdfFromData = buildInvoicePdfFromData;
window.downloadOrderInvoice = downloadOrderInvoice;
window.printOrderInvoice = printOrderInvoice;
window.setInvoiceStatusBadge = setInvoiceStatusBadge;
