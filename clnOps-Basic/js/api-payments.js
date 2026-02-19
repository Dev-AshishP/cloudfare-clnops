/**
 * api-payments.js — Payment database operations ONLY.
 */

async function collectPayment({ patient_id, amount, method, purpose }) {
  try {
    const clinicId = await getClinicId();
    const user = await getCurrentUser();
    const client = await waitForClient();

    const { data: pat, error: pe } = await client
      .from('patients').select('wallet_balance').eq('id', patient_id).single();
    if (pe) throw pe;

    const walletBefore = pat?.wallet_balance || 0;
    const isTopup = (purpose === 'Wallet Top-up');
    const walletAfter = isTopup ? walletBefore + amount : walletBefore;

    const { error } = await client.from('payments').insert({
      clinic_id:   clinicId,
      patient_id,
      date:        todayISO(),
      type:        'Credit',
      method:      method || 'Cash',
      amount,
      purpose:     purpose || 'Wallet Top-up',
      wallet_before: walletBefore,
      wallet_after:  walletAfter,
      recorded_by:   user?.id || null
    });
    if (error) throw error;

    if (isTopup) {
      await client.from('patients')
        .update({ wallet_balance: walletAfter }).eq('id', patient_id);
    }

    return { success: true, walletAfter };
  } catch (err) {
    console.error('❌ collectPayment:', err);
    return { success: false, error: err.message };
  }
}

async function getPatientPayments(patientId, from, to) {
  try {
    const client = await waitForClient();
    let q = client.from('payments')
      .select('*')
      .eq('patient_id', patientId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false });
    if (from) q = q.gte('date', from);
    if (to)   q = q.lte('date', to);
    const { data, error } = await q.limit(50);
    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('❌ getPatientPayments:', err);
    return [];
  }
}

async function getPaymentsReport(from, to) {
  try {
    const clinicId = await getClinicId();
    const client = await waitForClient();

    const { data, error } = await client
      .from('payments')
      .select('*, patient:patients(first_name, last_name, uhid)')
      .eq('clinic_id', clinicId)
      .gte('date', from)
      .lte('date', to)
      .order('date', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('❌ getPaymentsReport:', err);
    return [];
  }
}

window.collectPayment     = collectPayment;
window.getPatientPayments = getPatientPayments;
window.getPaymentsReport  = getPaymentsReport;

console.log('✅ api-payments.js loaded');
