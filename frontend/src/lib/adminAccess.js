// Which admin section needs which permission. A super admin sees everything;
// a sub-admin (role "admin") sees only the sections ticked for them.
// null = super admin only (settings, keys, sub-admins...). The server checks the
// same permissions, so hiding a tab here is only for a cleaner screen.
export const TAB_PERMISSION = {
    dashboard: 'reports', home: 'reports',
    properties: 'property_approval',
    hosts: 'host_management',
    guests: 'guest_management',
    bookings: 'bookings',
    payouts: 'payouts', refunds: 'payouts', offers: 'payouts',
    support: 'support',
    verification: 'host_verification',
    chats: 'disputes', disputes: 'disputes', moderation: 'disputes',
    visitors: 'reports', reports: 'reports',
    'ota-sync': null, notifications: null, settings: null,
    'sub-admins': null, subadmins: null,
};

export const isAdminUser = (user) => ['super_admin', 'admin'].includes(user?.role);

export const canSee = (user, tab) => {
    if (user?.role === 'super_admin') return true;
    if (user?.role !== 'admin') return false;
    if (tab === 'profile' || tab === 'users') return true;
    const perm = TAB_PERMISSION[tab];
    return Boolean(perm) && (user.permissions || []).includes(perm);
};
