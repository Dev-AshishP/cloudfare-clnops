/**
 * auth.js — Authentication and role management.
 * All auth functions live here ONLY.
 */

// Role → home page mapping
const ROLE_HOME = {
  Director:  'director.html',
  Reception: 'reception.html',
  Therapist: 'therapist.html'
};

async function getCurrentUser() {
  try {
    const client = await waitForClient();
    if (!client) return null;
    const { data: { user }, error } = await client.auth.getUser();
    if (error) throw error;
    return user;
  } catch (err) {
    console.error('❌ getCurrentUser:', err);
    return null;
  }
}

async function getStaffProfile() {
  try {
    const user = await getCurrentUser();
    if (!user) return null;

    const cacheKey = 'staff_profile::' + user.id;
    const cached = cacheGet(cacheKey);
    if (cached) return cached;

    const client = await waitForClient();
    const { data, error } = await client
      .from('staff')
      .select('*')
      .eq('auth_user_id', user.id)
      .eq('status', 'Active')
      .single();

    if (error) throw error;
    if (data) cacheSet(cacheKey, data, 5 * 60 * 1000); // 5 min cache
    return data;
  } catch (err) {
    console.error('❌ getStaffProfile:', err);
    return null;
  }
}

async function getClinicId() {
  const profile = await getStaffProfile();
  return profile?.clinic_id || null;
}

async function getClinicName() {
  try {
    const clinicId = await getClinicId();
    if (!clinicId) return 'LS';

    const cacheKey = 'clinic_name::' + clinicId;
    const cached = cacheGet(cacheKey);
    if (cached) return cached;

    const client = await waitForClient();
    const { data } = await client
      .from('clinics')
      .select('clinic_name, name')
      .eq('id', clinicId)
      .single();

    const name = data?.clinic_name || data?.name || 'Little Seeds';
    cacheSet(cacheKey, name, 60 * 60 * 1000); // 1 hr cache
    return name;
  } catch {
    return 'Little Seeds';
  }
}

// Redirect if not logged in
async function requireAuth() {
  const user = await getCurrentUser();
  if (!user) {
    window.location.href = 'index.html';
    throw new Error('Not authenticated');
  }
  return user;
}

// Redirect if wrong role
async function requireRole(allowedRoles) {
  const profile = await getStaffProfile();
  if (!profile) {
    window.location.href = 'index.html';
    throw new Error('No profile');
  }
  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    window.location.href = ROLE_HOME[profile.role] || 'index.html';
    throw new Error('Wrong role');
  }
  return profile;
}

async function logout() {
  try {
    cacheClear(); // clear all cache
    const client = await waitForClient();
    if (client) await client.auth.signOut();
  } catch { /* ignore */ }
  window.location.href = 'index.html';
}

// Inactivity auto-logout (30 min default)
function startInactivityTimer(minutes = 30) {
  let last = Date.now();
  const ms = minutes * 60 * 1000;
  const events = ['click', 'touchstart', 'keydown', 'scroll'];
  events.forEach(ev => window.addEventListener(ev, () => { last = Date.now(); }, { passive: true }));
  setInterval(() => {
    if (Date.now() - last > ms) {
      console.warn('⏱ Inactivity timeout');
      logout();
    }
  }, 30000);
}

window.getCurrentUser      = getCurrentUser;
window.getStaffProfile     = getStaffProfile;
window.getClinicId         = getClinicId;
window.getClinicName       = getClinicName;
window.requireAuth         = requireAuth;
window.requireRole         = requireRole;
window.logout              = logout;
window.startInactivityTimer = startInactivityTimer;
window.ROLE_HOME           = ROLE_HOME;

console.log('✅ auth.js loaded');
