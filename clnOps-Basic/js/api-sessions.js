/**
 * api-sessions.js — Session database operations ONLY.
 * No helper functions here — all helpers are in utils.js.
 */

async function getSessions(dateFrom, dateTo, staffId) {
  try {
    const clinicId = await getClinicId();
    if (!clinicId) return [];
    const client = await waitForClient();

    let q = client.from('sessions')
      .select(`
        *,
        patient:patients(id, first_name, last_name, mobile, uhid, billing_type, wallet_balance, current_dues, parent_name, assigned_rate_code, custom_override),
        therapist:staff(id, first_name, last_name, role, specialization)
      `)
      .eq('clinic_id', clinicId);

    if (dateFrom) q = q.gte('session_date', dateFrom);
    if (dateTo)   q = q.lte('session_date', dateTo);
    if (staffId)  q = q.eq('therapist_id', staffId);

    q = q.order('session_date').order('start_time');
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('❌ getSessions:', err);
    return [];
  }
}

async function getSessionsForDate(date) {
  const cacheKey = `sessions::${date}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;
  const data = await getSessions(date, date, null);
  cacheSet(cacheKey, data, 60 * 1000);
  return data;
}

async function createSession(payload) {
  try {
    const clinicId = await getClinicId();
    if (!clinicId) throw new Error('No clinic ID');

    const client = await waitForClient();
    const row = {
      clinic_id:          clinicId,
      patient_id:         payload.patient_id,
      therapist_id:       payload.therapist_id,
      session_date:       payload.session_date,
      start_time:         payload.start_time,
      duration:           payload.duration || 60,
      amount:             payload.amount || 0,
      status:             'Scheduled',
      attendance_status:  null,
      therapy_name:       payload.therapy_name || null,
      rate_code:          payload.rate_code || null,
      is_recurring:       payload.is_recurring || false,
      recurring_series_id: payload.recurring_series_id || null,
      notes:              payload.notes || null,
    };

    const { error } = await client.from('sessions').insert(row);
    if (error) throw error;
    cacheClear(`sessions::${payload.session_date}`);
    return { success: true };
  } catch (err) {
    console.error('❌ createSession:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Create recurring sessions — one row per date.
 * dates[] is built by buildRecurringDates() in utils.js
 */
async function createRecurringSessions(payload, dates) {
  try {
    const clinicId = await getClinicId();
    if (!clinicId) throw new Error('No clinic ID');

    const seriesId = 'series_' + Date.now();
    const client = await waitForClient();

    const rows = dates.map(date => ({
      clinic_id:          clinicId,
      patient_id:         payload.patient_id,
      therapist_id:       payload.therapist_id,
      session_date:       date,
      start_time:         payload.start_time,
      duration:           payload.duration || 60,
      amount:             payload.amount || 0,
      status:             'Scheduled',
      therapy_name:       payload.therapy_name || null,
      rate_code:          payload.rate_code || null,
      is_recurring:       true,
      recurring_series_id: seriesId,
      notes:              payload.notes || null,
    }));

    const { error } = await client.from('sessions').insert(rows);
    if (error) throw error;
    dates.forEach(d => cacheClear(`sessions::${d}`));
    return { success: true, count: rows.length, seriesId };
  } catch (err) {
    console.error('❌ createRecurringSessions:', err);
    return { success: false, error: err.message };
  }
}

async function updateSession(sessionId, patch) {
  try {
    const client = await waitForClient();
    const { data, error } = await client
      .from('sessions').update(patch).eq('id', sessionId).select().single();
    if (error) throw error;
    // Clear cache for the session's date
    if (data?.session_date) cacheClear(`sessions::${data.session_date}`);
    return { success: true, session: data };
  } catch (err) {
    console.error('❌ updateSession:', err);
    return { success: false, error: err.message };
  }
}

async function markSessionAttended(sessionId) {
  try {
    const client = await waitForClient();
    const { data: s, error: e1 } = await client
      .from('sessions').select('patient_id, amount, status, session_date').eq('id', sessionId).single();
    if (e1) throw e1;
    if (s.status === 'Completed') throw new Error('Already completed');

    const { data: pat, error: e2 } = await client
      .from('patients').select('wallet_balance, billing_type').eq('id', s.patient_id).single();
    if (e2) throw e2;

    const isPrepaid = String(pat.billing_type || '').toLowerCase() === 'prepaid';
    let newBalance = pat.wallet_balance || 0;

    const { error: e3 } = await client.from('sessions')
      .update({ status: 'Completed', attendance_status: 'Present' })
      .eq('id', sessionId);
    if (e3) throw e3;

    if (isPrepaid && s.amount) {
      newBalance = newBalance - s.amount;
      await client.from('patients')
        .update({ wallet_balance: newBalance }).eq('id', s.patient_id);
    }

    cacheClear(`sessions::${s.session_date}`);
    return { success: true, newBalance, walletDebited: isPrepaid };
  } catch (err) {
    console.error('❌ markSessionAttended:', err);
    return { success: false, error: err.message };
  }
}

async function markSessionAbsent(sessionId, reason) {
  try {
    const client = await waitForClient();
    const { data, error } = await client.from('sessions')
      .update({ status: 'Completed', attendance_status: 'Absent', absent_reason: reason || null })
      .eq('id', sessionId).select('session_date').single();
    if (error) throw error;
    if (data?.session_date) cacheClear(`sessions::${data.session_date}`);
    return { success: true };
  } catch (err) {
    console.error('❌ markSessionAbsent:', err);
    return { success: false, error: err.message };
  }
}

async function cancelSession(sessionId, reason) {
  try {
    const client = await waitForClient();
    const { data, error } = await client.from('sessions')
      .update({ status: 'Cancelled', cancellation_reason: reason || null })
      .eq('id', sessionId).select('session_date').single();
    if (error) throw error;
    if (data?.session_date) cacheClear(`sessions::${data.session_date}`);
    return { success: true };
  } catch (err) {
    console.error('❌ cancelSession:', err);
    return { success: false, error: err.message };
  }
}

async function getStaffList() {
  try {
    const clinicId = await getClinicId();
    const cacheKey = 'staff::' + clinicId;
    const cached = cacheGet(cacheKey);
    if (cached) return cached;

    const client = await waitForClient();
    const { data, error } = await client
      .from('staff')
      .select('id, first_name, last_name, role, mobile, specialization, status, email, join_date, dob, staff_id')
      .eq('clinic_id', clinicId)
      .eq('status', 'Active')
      .order('first_name');
    if (error) throw error;
    cacheSet(cacheKey, data || [], 5 * 60 * 1000);
    return data || [];
  } catch (err) {
    console.error('❌ getStaffList:', err);
    return [];
  }
}

async function getPatientSessions(patientId, from, to) {
  try {
    const client = await waitForClient();
    let q = client.from('sessions')
      .select('*, therapist:staff(first_name, last_name)')
      .eq('patient_id', patientId)
      .order('session_date', { ascending: false })
      .order('start_time', { ascending: false });
    if (from) q = q.gte('session_date', from);
    if (to)   q = q.lte('session_date', to);
    const { data, error } = await q.limit(50);
    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('❌ getPatientSessions:', err);
    return [];
  }
}

window.getSessions            = getSessions;
window.getSessionsForDate     = getSessionsForDate;
window.createSession          = createSession;
window.createRecurringSessions = createRecurringSessions;
window.updateSession          = updateSession;
window.markSessionAttended    = markSessionAttended;
window.markSessionAbsent      = markSessionAbsent;
window.cancelSession          = cancelSession;
window.getStaffList           = getStaffList;
window.getPatientSessions     = getPatientSessions;

console.log('✅ api-sessions.js loaded');
