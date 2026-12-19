// Detect the Donegal Natural iPhone app and keep the website in step with it.
(function () {
    var TOKEN = 'DonegalNaturalApp';
    var ALLOWED_ROLES = ['admin']; // Add "salesman" and "customer" for the later rollout.

    function isNativeApp() {
        return String(navigator.userAgent || '').indexOf(TOKEN) !== -1;
    }

    function isAllowedRole(role) {
        return ALLOWED_ROLES.indexOf(role) !== -1;
    }

    window.DonegalNativeApp = {
        isNativeApp: isNativeApp,
        isAllowedRole: isAllowedRole,
        allowedRoles: ALLOWED_ROLES.slice()
    };

    if (!isNativeApp()) return;

    document.documentElement.classList.add('dn-native-app');

    var banner = document.getElementById('pwa-install-banner');
    if (banner) banner.classList.add('hidden');
})();
