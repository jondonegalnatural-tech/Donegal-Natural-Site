// Holiday review notice for website wholesale inquiries.
// Dates are Eastern calendar days for Donegal Natural in Marietta, PA.

(function (root) {
    var WINDOWS = [
        {
            start: '2026-12-21',
            end: '2026-12-25',
            message: 'Inquiries submitted through December 25, 2026 will be reviewed starting December 27, 2026.'
        },
        {
            start: '2026-12-30',
            end: '2027-01-02',
            message: 'Inquiries submitted from December 30, 2026 through January 2, 2027 will be reviewed starting January 3, 2027.'
        }
    ];

    function easternDateKey(date) {
        var parts = new Intl.DateTimeFormat('en-US', {
            timeZone: 'America/New_York',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(date || new Date());
        var values = {};
        parts.forEach(function (part) {
            values[part.type] = part.value;
        });
        return values.year + '-' + values.month + '-' + values.day;
    }

    function inquiryHolidayNotice(date) {
        var day = easternDateKey(date);
        for (var i = 0; i < WINDOWS.length; i++) {
            if (day >= WINDOWS[i].start && day <= WINDOWS[i].end) {
                return WINDOWS[i].message;
            }
        }
        return '';
    }

    root.inquiryHolidayNotice = inquiryHolidayNotice;
    root.inquiryHolidayEasternDateKey = easternDateKey;
})(typeof window !== 'undefined' ? window : globalThis);
