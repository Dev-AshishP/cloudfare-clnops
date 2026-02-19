/**
 * api-patients.js — Patient database operations ONLY.
 * No helper functions here — all helpers are in utils.js.
 */

async function getPatients(filters = {}) {
  try {
    const clinicId = await getClinicId();
    if (!clinicId) return [];
    const client = await waitForClient();

    let q = client.from('patients').select('*').eq('clinic_id', clinicId);

    if (filters.status)     q = q.eq('status', filters.status);
    if (filters.searchTerm) {
      const t = filters.searchTerm;
      q = q.or(`first_name.ilike.%${t}%,last_name.ilike.%${t}%,mobile.ilike.%${t}%,uhid.ilike.%${t}%`);
    }

    q = q.order('first_name');
    const { data, error } = await q;
    if (error) throw error;

    let results = data || [];
    if (filters.lowBalance) results = results.filter(p => (p.wallet_balance || 0) < 500);
    return results;
  } catch (err) {
    console.error('❌ getPatients:', err);
    return [];
  }
}

async function getPatientById(patientId) {
  try {
    const client = await waitForClient();
    const { data, error } = await client
      .from('patients').select('*').eq('id', patientId).single();
    if (error) throw error;
    return data;
  } catch (err) {
    console.error('❌ getPatientById:', err);
    return null;
  }
}

async function searchPatients(query, limit = 10) {
  try {
    if (!query || query.length < 1) return [];
    const clinicId = await getClinicId();
    if (!clinicId) return [];
    const client = await waitForClient();
    const { data, error } = await client
      .from('patients')
      .select('id, first_name, last_name, mobile, uhid, billing_type, wallet_balance, current_dues, assigned_rate_code, custom_override, parent_name')
      .eq('clinic_id', clinicId)
      .eq('status', 'Active')
      .or(`first_name.ilike.%${query}%,last_name.ilike.%${query}%,mobile.ilike.%${query}%,uhid.ilike.%${query}%`)
      .order('first_name')
      .limit(limit);
    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('❌ searchPatients:', err);
    return [];
  }
}

async function generateNextUHID() {
  try {
    const clinicId = await getClinicId();
    const clinicName = await getClinicName();
    const prefix = makeUHIDPrefix(clinicName); // from utils.js

    const client = await waitForClient();
    const { data } = await client
      .from('patients')
      .select('uhid')
      .eq('clinic_id', clinicId)
      .ilike('uhid', prefix + '-%')
      .order('created_at', { ascending: false })
      .limit(100);

    let maxNum = 0;
    (data || []).forEach(p => {
      const parts = (p.uhid || '').split('-');
      const num = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(num) && num > maxNum) maxNum = num;
    });

    return prefix + '-' + String(maxNum + 1).padStart(3, '0');
  } catch (err) {
    console.error('❌ generateNextUHID:', err);
    return 'LS-' + Date.now();
  }
}

async function createPatient(formData) {
  try {
    const clinicId = await getClinicId();
    if (!clinicId) throw new Error('No clinic ID');
    if (!formData.first_name) throw new Error('First name required');
    if (!formData.mobile)     throw new Error('Mobile required');

    const uhid = await generateNextUHID();
    const client = await waitForClient();

    const payload = {
      clinic_id:          clinicId,
      uhid,
      first_name:         formData.first_name,
      last_name:          formData.last_name || '',
      mobile:             formData.mobile,
      parent_name:        formData.parent_name || '',
      date_of_birth:      formData.date_of_birth || null,
      gender:             formData.gender || null,
      billing_type:       formData.billing_type || 'Prepaid',
      assigned_rate_code: formData.assigned_rate_code || null,
      wallet_balance:     0,
      current_dues:       0,
      status:             'Active',
      active_since:       todayISO(),
      address:            formData.address || null,
      city:               formData.city || null,
    };

    const { data, error } = await client
      .from('patients').insert(payload).select().single();
    if (error) throw error;

    cacheClear('patients::' + clinicId);
    return { success: true, patient: data };
  } catch (err) {
    console.error('❌ createPatient:', err);
    return { success: false, error: err.message };
  }
}

async function updatePatient(patientId, patch) {
  try {
    const client = await waitForClient();
    const { data, error } = await client
      .from('patients').update(patch).eq('id', patientId).select().single();
    if (error) throw error;
    const clinicId = await getClinicId();
    cacheClear('patients::' + clinicId);
    return { success: true, patient: data };
  } catch (err) {
    console.error('❌ updatePatient:', err);
    return { success: false, error: err.message };
  }
}

/**
 * DPDP-compliant patient delete.
 * Deletes patient + all sessions + payments + clinical_notes.
 */
async function deletePatient(patientId) {
  try {
    const client = await waitForClient();

    // Delete related records first
    await client.from('clinical_notes').delete().eq('patient_id', patientId);
    await client.from('payments').delete().eq('patient_id', patientId);
    await client.from('sessions').delete().eq('patient_id', patientId);

    // Delete patient
    const { error } = await client.from('patients').delete().eq('id', patientId);
    if (error) throw error;

    const clinicId = await getClinicId();
    cacheClear('patients::' + clinicId);
    return { success: true };
  } catch (err) {
    console.error('❌ deletePatient:', err);
    return { success: false, error: err.message };
  }
}

async function getPatientStats(patientId, from, to) {
  try {
    const client = await waitForClient();
    let q = client.from('sessions')
      .select('id, status, attendance_status, amount')
      .eq('patient_id', patientId);
    if (from) q = q.gte('session_date', from);
    if (to)   q = q.lte('session_date', to);
    const { data: sessions } = await q;

    const { data: payments } = await client
      .from('payments').select('amount').eq('patient_id', patientId);

    const s = sessions || [];
    return {
      total:     s.length,
      present:   s.filter(x => x.attendance_status === 'Present').length,
      absent:    s.filter(x => x.attendance_status === 'Absent').length,
      cancelled: s.filter(x => x.status === 'Cancelled').length,
      totalPaid: (payments || []).reduce((sum, p) => sum + (p.amount || 0), 0)
    };
  } catch (err) {
    console.error('❌ getPatientStats:', err);
    return { total: 0, present: 0, absent: 0, cancelled: 0, totalPaid: 0 };
  }
}

async function getMasterRates() {
  try {
    const clinicId = await getClinicId();
    const cacheKey = 'master_rates::' + clinicId;
    const cached = cacheGet(cacheKey);
    if (cached) return cached;

    const client = await waitForClient();
    const { data, error } = await client
      .from('master_rates')
      .select('*')
      .eq('clinic_id', clinicId)
      .eq('status', 'Active')
      .order('therapy_name');
    if (error) throw error;
    cacheSet(cacheKey, data || [], 10 * 60 * 1000);
    return data || [];
  } catch (err) {
    console.error('❌ getMasterRates:', err);
    return [];
  }
}

window.getPatients      = getPatients;
window.getPatientById   = getPatientById;
window.searchPatients   = searchPatients;
window.createPatient    = createPatient;
window.updatePatient    = updatePatient;
window.deletePatient    = deletePatient;
window.getPatientStats  = getPatientStats;
window.getMasterRates   = getMasterRates;

console.log('✅ api-patients.js loaded');
