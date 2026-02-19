/**
 * api-stats.js — Dashboard stats and report queries ONLY.
 */

async function getDirectorStats() {
  try {
    const clinicId = await getClinicId();
    const today = todayISO();
    const client = await waitForClient();

    const [{ data: sessions }, { data: payments }, { data: patients }] = await Promise.all([
      client.from('sessions').select('id, status').eq('clinic_id', clinicId).eq('session_date', today),
      client.from('payments').select('amount').eq('clinic_id', clinicId).eq('date', today).eq('type', 'Credit'),
      client.from('patients').select('id, wallet_balance, current_dues').eq('clinic_id', clinicId).eq('status', 'Active')
    ]);

    const todaysCollection = (payments || []).reduce((s, p) => s + (p.amount || 0), 0);
    const totalDues = (patients || []).reduce((s, p) => s + (p.current_dues || 0), 0);
    const lowBalance = (patients || []).filter(p => (p.wallet_balance || 0) < 500).length;

    return {
      todaysSessions:   (sessions || []).length,
      todaysCollection,
      activePatients:   (patients || []).length,
      lowBalance,
      totalDues
    };
  } catch (err) {
    console.error('❌ getDirectorStats:', err);
    return { todaysSessions: 0, todaysCollection: 0, activePatients: 0, lowBalance: 0, totalDues: 0 };
  }
}

async function getSessionsReport(from, to) {
  try {
    const clinicId = await getClinicId();
    const client = await waitForClient();

    const { data, error } = await client
      .from('sessions')
      .select('id, status, attendance_status, patient_id, patient:patients(first_name, last_name, uhid)')
      .eq('clinic_id', clinicId)
      .gte('session_date', from)
      .lte('session_date', to);

    if (error) throw error;
    const sessions = data || [];

    // Patient-wise breakdown
    const patientMap = {};
    sessions.forEach(s => {
      const pid = s.patient_id;
      if (!patientMap[pid]) {
        patientMap[pid] = {
          patient: s.patient,
          total: 0, present: 0, absent: 0, cancelled: 0
        };
      }
      patientMap[pid].total++;
      if (s.attendance_status === 'Present')  patientMap[pid].present++;
      if (s.attendance_status === 'Absent')   patientMap[pid].absent++;
      if (s.status === 'Cancelled')           patientMap[pid].cancelled++;
    });

    return {
      sessions,
      summary: {
        total:     sessions.length,
        present:   sessions.filter(s => s.attendance_status === 'Present').length,
        absent:    sessions.filter(s => s.attendance_status === 'Absent').length,
        cancelled: sessions.filter(s => s.status === 'Cancelled').length,
      },
      patientBreakdown: Object.values(patientMap).sort((a, b) =>
        (a.patient?.first_name || '').localeCompare(b.patient?.first_name || '')
      )
    };
  } catch (err) {
    console.error('❌ getSessionsReport:', err);
    return { sessions: [], summary: { total: 0, present: 0, absent: 0, cancelled: 0 }, patientBreakdown: [] };
  }
}

async function getFinancialSummary(from, to) {
  try {
    const clinicId = await getClinicId();
    const client = await waitForClient();

    const [{ data: payments }, { data: patients }] = await Promise.all([
      client.from('payments').select('amount').eq('clinic_id', clinicId).gte('date', from).lte('date', to).eq('type', 'Credit'),
      client.from('patients').select('current_dues').eq('clinic_id', clinicId).eq('status', 'Active')
    ]);

    const totalReceived = (payments || []).reduce((s, p) => s + (p.amount || 0), 0);
    const totalDues = (patients || []).reduce((s, p) => s + (p.current_dues || 0), 0);

    return { totalReceived, totalDues };
  } catch (err) {
    console.error('❌ getFinancialSummary:', err);
    return { totalReceived: 0, totalDues: 0 };
  }
}

window.getDirectorStats    = getDirectorStats;
window.getSessionsReport   = getSessionsReport;
window.getFinancialSummary = getFinancialSummary;

console.log('✅ api-stats.js loaded');
