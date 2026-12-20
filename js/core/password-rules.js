// Shared password rules for login, the wholesale portal, and the salesman portal.
// Change the minimum here and every password screen follows it.

const PASSWORD_MIN_LENGTH = 8;

function passwordLengthMessage() {
    return 'Password must be at least ' + PASSWORD_MIN_LENGTH + ' characters.';
}

function newPasswordError(password, confirm) {
    const next = String(password || '');
    const again = String(confirm || '');
    if (next.length < PASSWORD_MIN_LENGTH) return passwordLengthMessage();
    if (next !== again) return 'Passwords do not match.';
    return '';
}

function anyPasswordChanged(rows) {
    return (rows || []).some(function (row) {
        return !!(row && row.password_changed === true);
    });
}

async function resolveMustChangePassword(profile) {
    const mustChange = !!(profile && profile.must_change_password);
    if (!mustChange || !profile) return false;
    const email = String(profile.email || '').toLowerCase().trim();
    if (!email || typeof supabaseClient === 'undefined') return true;

    try {
        if (profile.role === 'customer') {
            const { data, error } = await supabaseClient
                .from('customers')
                .select('password_changed')
                .ilike('email', email);
            if (!error && anyPasswordChanged(data)) return false;
        }
        if (profile.role === 'salesman') {
            const { data, error } = await supabaseClient
                .from('salesmen')
                .select('password_changed')
                .ilike('email', email);
            if (!error && anyPasswordChanged(data)) return false;
        }
    } catch (e) {
        console.warn('password change check failed:', e);
    }
    return true;
}

async function markPasswordChanged(profile) {
    const email = String((profile && profile.email) || '').toLowerCase().trim();
    if (!email || typeof supabaseClient === 'undefined') return;

    if (profile && profile.id) {
        const { error: profileError } = await supabaseClient
            .from('profiles')
            .update({ must_change_password: false })
            .eq('id', profile.id);
        if (profileError) {
            console.warn('profiles.must_change_password update blocked:', profileError.message);
        }
    }

    if (!profile || profile.role === 'customer' || !profile.role) {
        const { error: customerError } = await supabaseClient
            .from('customers')
            .update({ password_changed: true })
            .ilike('email', email);
        if (customerError) {
            console.warn('customers.password_changed update failed:', customerError.message);
        }
    }

    if (profile && profile.role === 'salesman') {
        const { error: salesmanError } = await supabaseClient
            .from('salesmen')
            .update({ password_changed: true })
            .ilike('email', email);
        if (salesmanError) {
            console.warn('salesmen.password_changed update failed:', salesmanError.message);
        }
    }
}

window.PASSWORD_MIN_LENGTH = PASSWORD_MIN_LENGTH;
window.passwordLengthMessage = passwordLengthMessage;
window.newPasswordError = newPasswordError;
window.anyPasswordChanged = anyPasswordChanged;
window.resolveMustChangePassword = resolveMustChangePassword;
window.markPasswordChanged = markPasswordChanged;
