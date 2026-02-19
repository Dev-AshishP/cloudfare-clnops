/**
 * reception.js — All Alpine.js logic for reception.html.
 */

function receptionApp() {
  return {
    loading:    true,
    profile:    null,
    activeTab:  'checkin',
    toast:      null,
    toastTimer: null,

    // Check-in tab
    sessions:        [],
    sessionsLoading: false,
    sessionDate:     '',

    // Collect payment tab
    paySearch:       '',
    paySearchResults: [],
    selectedPatient: null,
    payAmount:       '',
    payMethod:       'Cash',
    payPurpose:      'Wallet Top-up',
    payLoading:      false,
    payError:        '',
    paySuccess:      '',

    // Add patient tab
    addPatientForm: {
      first_name: '', last_name: '', mobile: '', parent_name: '',
      date_of_birth: '', gender: '', billing_type: 'Prepaid',
      assigned_rate_code: '', city: '',
    },
    masterRates:       [],
    addPatientError:   '',
    addPatientLoading: false,
    addPatientSuccess: '',

    // Drawer mixin merged
    ...patientDrawerMixin(),

    // ── Init ─────────────────────────────────────────────────────────────────

    async init() {
      try {
        this.profile     = await requireRole(['Reception', 'Director']);
        this.sessionDate = todayISO();
        await Promise.all([this.loadSessions(), this.loadMasterRates()]);
        startInactivityTimer(30);
      } catch (err) {
        console.error('Reception init:', err);
      } finally {
        this.loading = false;
      }
    },

    // ── Toast ─────────────────────────────────────────────────────────────────

    showToast(msg, type = 'success') {
      clearTimeout(this.toastTimer);
      this.toast = { msg, type };
      this.toastTimer = setTimeout(() => { this.toast = null; }, 3000);
    },

    // ── Check-in ──────────────────────────────────────────────────────────────

    async loadSessions() {
      this.sessionsLoading = true;
      this.sessions = await getSessionsForDate(this.sessionDate);
      this.sessionsLoading = false;
    },

    setToday() {
      this.sessionDate = todayISO();
      this.loadSessions();
    },

    async markPresent(session) {
      const r = await markSessionAttended(session.id);
      if (r.success) {
        this.showToast(`✅ ${session.patient?.first_name} checked in`);
        await this.loadSessions();
      } else {
        this.showToast('❌ ' + r.error, 'error');
      }
    },

    async markAbsent(session) {
      const r = await markSessionAbsent(session.id, null);
      if (r.success) {
        this.showToast(`${session.patient?.first_name} marked Absent`);
        await this.loadSessions();
      } else {
        this.showToast('❌ ' + r.error, 'error');
      }
    },

    // ── Collect Payment ───────────────────────────────────────────────────────

    async searchForPayment() {
      if (this.paySearch.length < 2) { this.paySearchResults = []; return; }
      this.paySearchResults = await searchPatients(this.paySearch, 6);
    },

    selectPatientForPayment(p) {
      this.selectedPatient  = p;
      this.paySearch        = '';
      this.paySearchResults = [];
      this.payAmount        = '';
      this.payError         = '';
      this.paySuccess       = '';
    },

    async submitPayment() {
      this.payError   = '';
      this.paySuccess = '';
      this.payLoading = true;
      try {
        if (!this.selectedPatient) throw new Error('Select a patient first');
        const amt = parseFloat(this.payAmount);
        if (!amt || amt <= 0) throw new Error('Enter a valid amount');

        const r = await collectPayment({
          patient_id: this.selectedPatient.id,
          amount:     amt,
          method:     this.payMethod,
          purpose:    this.payPurpose,
        });

        if (!r.success) throw new Error(r.error);
        this.paySuccess = `✅ ₹${amt} collected. New wallet: ₹${r.walletAfter}`;
        this.payAmount  = '';
        // Refresh patient balance
        const updated = await getPatientById(this.selectedPatient.id);
        if (updated) this.selectedPatient = updated;
        this.showToast(`✅ ₹${amt} collected`);
      } catch (err) {
        this.payError = err.message;
      } finally {
        this.payLoading = false;
      }
    },

    clearPaymentPatient() {
      this.selectedPatient  = null;
      this.paySearch        = '';
      this.paySearchResults = [];
      this.payAmount        = '';
      this.payError         = '';
      this.paySuccess       = '';
    },

    // ── Add Patient ───────────────────────────────────────────────────────────

    async loadMasterRates() {
      this.masterRates = await getMasterRates();
    },

    async submitAddPatient() {
      this.addPatientError   = '';
      this.addPatientSuccess = '';
      this.addPatientLoading = true;
      try {
        const r = await createPatient(this.addPatientForm);
        if (!r.success) throw new Error(r.error);
        this.addPatientSuccess = `✅ Patient registered! UHID: ${r.patient.uhid}`;
        this.addPatientForm = {
          first_name: '', last_name: '', mobile: '', parent_name: '',
          date_of_birth: '', gender: '', billing_type: 'Prepaid',
          assigned_rate_code: '', city: '',
        };
      } catch (err) {
        this.addPatientError = err.message;
      } finally {
        this.addPatientLoading = false;
      }
    },

    // ── Tab switch ────────────────────────────────────────────────────────────

    async switchTab(tab) {
      this.activeTab = tab;
      if (tab === 'checkin') await this.loadSessions();
    },

    // ── Formatters ────────────────────────────────────────────────────────────
    fmt(n)    { return formatCurrency(n); },
    fDate(d)  { return formatDate(d); },
    fTime(t)  { return formatTime(t); },
    badge(s)  { return statusBadgeClass(s); },
    initials(f, l) { return getInitials(f, l); },
    wColor(b) { return getWalletColor(b); },
    wBg(b)    { return getWalletBg(b); },
  };
}
