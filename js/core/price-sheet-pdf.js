// Shared price-sheet PDF header, gold line, and footer.
(function () {
    const GREEN = [30, 77, 43];
    const GOLD = [212, 183, 143];
    const COMPANY = 'Donegal Natural Dog Treats';
    const ADDRESS_LINE = '258 W Front St  ·  Marietta, PA 17547  ·  (800) 223-0017';

    function drawPriceSheetPageChrome(doc, options) {
        const opts = options || {};
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const left = 28;

        doc.setFillColor(GREEN[0], GREEN[1], GREEN[2]);
        doc.rect(0, 0, pageWidth, 78, 'F');
        doc.setTextColor(GOLD[0], GOLD[1], GOLD[2]);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text(COMPANY, left, 32);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(ADDRESS_LINE, left, 48);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(opts.rightTitleSize || 12);
        doc.text(String(opts.rightTitle || ''), pageWidth - 28, 32, { align: 'right' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(String(opts.rightSubtitle || ''), pageWidth - 28, 48, { align: 'right' });
        doc.setFillColor(GOLD[0], GOLD[1], GOLD[2]);
        doc.rect(0, 78, pageWidth, 6, 'F');
        doc.setFillColor(GREEN[0], GREEN[1], GREEN[2]);
        doc.rect(0, pageHeight - 32, pageWidth, 32, 'F');
        doc.setTextColor(GOLD[0], GOLD[1], GOLD[2]);
        doc.setFontSize(8);
        doc.text(
            String(opts.footerLabel || COMPANY) + '  ·  Page ' + doc.internal.getCurrentPageInfo().pageNumber,
            pageWidth / 2,
            pageHeight - 14,
            { align: 'center' }
        );
    }

    window.drawPriceSheetPageChrome = drawPriceSheetPageChrome;
})();
