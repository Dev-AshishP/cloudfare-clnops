/**
 * drawer.js — Patient drawer Alpine.js mixin.
 * Defined ONCE here. Used in director.html and reception.html.
 * Include this file in both pages.
 */

function patientDrawerMixin() {
  return {
    // ── State ────────────────────────────────────────────────────────────────
    drawerOpen:    false,
    drawerPatient: null,
    drawerTab:     'overview',
    drawerLoading: false,

    // Edit
    editMode:  false,
    editPatch: {},
    editError: '',

    // Sessions in drawer
    drawerSessions:     [],
    drawerSessionRange: 'next7',

    // Payments in drawer
    drawerPayments:      [],
    drawerPaymentRange:  'thisMonth',
    drawerPaymentFrom:   '',
    drawerPaymentTo:     '',

    // Notes
    drawerNotes: [],

    // Session stats (shown in overview)
    drawerStats: { total: 0, present: 0, absent: 0, cancelled: 0, totalPaid: 0 },

    // WhatsApp template
    waTemplate: 'general',

    // ── Open / Close ─────────────────────────────────────────────────────────

    async openDrawer(patient) {
      if (!patient?.id) return;
      this.drawerLoading = true;
      this.drawerTab    = 'overview';
      this.editMode     = false;
      this.editPatch    = {};
      this.editError    = '';
      this.drawerSessions  = [];
      this.drawerPayments  = [];
      this.drawerNotes     = [];

      // Fetch full patient record if partial
      let full = patient;
      if (!patient.billing_type || !patient.parent_name === undefined) {
        full = await getPatientById(patient.id) || patient;
      }
      this.drawerPatient = full;
      this.editPatch = {
        first_name:  full.first_name  || '',
        last_name:   full.last_name   || '',
        mobile:      full.mobile      || '',
        parent_name: full.parent_name || '',
        address:     full.address     || '',
        billing_type: full.billing_type || 'Prepaid',
        assigned_rate_code: full.assigned_rate_code || '',
      };

      // Load stats for overview
      const range = monthRangeISO(0);
      this.drawerStats = await getPatientStats(full.id, range.from, range.to);

      this.drawerOpen    = true;
      this.drawerLoading = false;
    },

    async openDrawerFromSession(session) {
      if (session?.patient?.id) {
        await this.openDrawer(session.patient);
      } else if (session?.patient_id) {
        const p = await getPatientById(session.patient_id);
        if (p) await this.openDrawer(p);
      }
    },

    closeDrawer() {
      this.drawerOpen    = false;
      this.drawerPatient = null;
      this.editMode      = false;
    },

    // ── Tab loading ───────────────────────────────────────────────────────────

    async onDrawerTabChange(tab) {
      this.drawerTab = tab;
      if (tab === 'sessions')  await this.loadDrawerSessions();
      if (tab === 'payments')  await this.loadDrawerPayments();
      if (tab === 'notes')     await this.loadDrawerNotes();
    },

    async loadDrawerSessions() {
      if (!this.drawerPatient) return;
      const today = todayISO();
      let from, to;
      if (this.drawerSessionRange === 'next7') {
        from = today;
        const t = new Date(); t.setDate(t.getDate() + 6);
        to = t.toISOString().split('T')[0];
      } else if (this.drawerSessionRange === 'last30') {
        const f = new Date(); f.setDate(f.getDate() - 29);
        from = f.toISOString().split('T')[0]; to = today;
      } else if (this.drawerSessionRange === 'thisMonth') {
        const r = monthRangeISO(0); from = r.from; to = r.to;
      }
      this.drawerSessions = await getPatientSessions(this.drawerPatient.id, from, to);
    },

    async loadDrawerPayments() {
      if (!this.drawerPatient) return;
      let from, to;
      if (this.drawerPaymentRange === 'thisMonth')  { const r = monthRangeISO(0);  from = r.from; to = r.to; }
      if (this.drawerPaymentRange === 'lastMonth')  { const r = monthRangeISO(-1); from = r.from; to = r.to; }
      if (this.drawerPaymentRange === 'custom')     { from = this.drawerPaymentFrom; to = this.drawerPaymentTo; }
      this.drawerPayments = await getPatientPayments(this.drawerPatient.id, from, to);
    },

    async loadDrawerNotes() {
      if (!this.drawerPatient) return;
      try {
        const client = await waitForClient();
        const { data } = await client
          .from('clinical_notes')
          .select('*, therapist:staff(first_name, last_name)')
          .eq('patient_id', this.drawerPatient.id)
          .order('date', { ascending: false })
          .limit(30);
        this.drawerNotes = data || [];
      } catch { this.drawerNotes = []; }
    },

    // ── Edit patient ──────────────────────────────────────────────────────────

    async savePatientEdits() {
      try {
        this.editError = '';
        const result = await updatePatient(this.drawerPatient.id, this.editPatch);
        if (!result.success) throw new Error(result.error);
        this.drawerPatient = { ...this.drawerPatient, ...this.editPatch };
        this.editMode = false;
      } catch (err) {
        this.editError = err.message || 'Save failed';
      }
    },

    // ── Delete patient (DPDP) ─────────────────────────────────────────────────

    async confirmDeletePatient() {
      if (!this.drawerPatient) return;
      const name = fullName(this.drawerPatient);
      const confirmed = confirm(
        `⚠️ PERMANENTLY DELETE ${name}?\n\nThis will delete ALL their sessions, payments, and clinical notes.\n\nThis CANNOT be undone. Type-confirm to proceed.`
      );
      if (!confirmed) return;
      const result = await deletePatient(this.drawerPatient.id);
      if (result.success) {
        this.closeDrawer();
        // Refresh patient list if method exists on parent
        if (typeof this.loadPatients === 'function') await this.loadPatients();
        alert(`${name} and all related data has been permanently deleted.`);
      } else {
        alert('Delete failed: ' + result.error);
      }
    },

    // ── Helpers ───────────────────────────────────────────────────────────────

    patientAge() {
      if (!this.drawerPatient) return '—';
      if (this.drawerPatient.age) return this.drawerPatient.age + ' yrs';
      if (!this.drawerPatient.date_of_birth) return '—';
      return (calcAge(this.drawerPatient.date_of_birth) ?? '—') + ' yrs';
    },

    whatsappLink() {
      if (!this.drawerPatient?.mobile) return '#';
      const parent = this.drawerPatient.parent_name || 'Parent';
      const child  = fullName(this.drawerPatient);
      const clinic = 'Little Seeds';
      const templates = {
        general:  `Hi ${parent}, ${clinic} here regarding ${child}.`,
        payment:  `Hi ${parent}, ${clinic} here. ${child}'s payment is pending. Please confirm when you plan to pay.`,
        schedule: `Hi ${parent}, ${clinic} here. We need to adjust ${child}'s schedule. Please share your preferred time.`,
        report:   `Hi ${parent}, ${clinic} here. ${child}'s report is due soon. We'll share an update shortly.`,
      };
      return waLink(this.drawerPatient.mobile, templates[this.waTemplate] || templates.general);
    },

    walletBadge() {
      if (!this.drawerPatient) return '';
      return getWalletBg(this.drawerPatient.wallet_balance || 0);
    },
  };
}

/**
 * Staff drawer mixin — defined ONCE here.
 */
function staffDrawerMixin() {
  return {
    staffDrawerOpen:     false,
    staffDrawerData:     null,
    staffDrawerSessions: [],
    staffEditMode:       false,
    staffEditPatch:      {},
    staffEditError:      '',

    async openStaffDrawer(staff, row) {
    this.staffDrawerData = staff;
    this.currentStaffRow = row || null;
    this.staffEditMode   = false;
    this.staffEditError  = '';
    this.staffDrawerOpen = true;
  },

    closeStaffDrawer() {
      this.staffDrawerOpen = false;
      this.staffDrawerData = null;
      this.staffDrawerSessions = [];
    },

    async saveStaffEdits() {
      try {
        this.staffEditError = '';
        const client = await waitForClient();
        const { error } = await client
          .from('staff').update(this.staffEditPatch).eq('id', this.staffDrawerData.id);
        if (error) throw error;
        this.staffDrawerData = { ...this.staffDrawerData, ...this.staffEditPatch };
        cacheClear('staff::' + (await getClinicId()));
        if (typeof this.loadStaff === 'function') await this.loadStaff();
        this.staffEditMode = false;
      } catch (err) {
        this.staffEditError = err.message || 'Save failed';
      }
    },
  };
}

window.patientDrawerMixin = patientDrawerMixin;
window.staffDrawerMixin   = staffDrawerMixin;

console.log('✅ drawer.js loaded');
