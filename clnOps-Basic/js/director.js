/**
 * director.js — All Alpine.js logic for director.html.
 * No DB calls here — all go through api-*.js files.
 */

function directorApp() {
  return {
    // ── Core state ────────────────────────────────────────────────────────────
    loading:      true,
    profile:      null,
    clinicName:   'Little Seeds',
    view:    'sessions',
    menuOpen:     false,
    pageError:    '',
    toast:        null,
    toastTimer:   null,

    // ── Sessions tab ──────────────────────────────────────────────────────────
    sessions:         [],
    sessionsView:     [],
    sessionsLoading:  false,
    sessionDate:      '',
    sessionsTab:      'list',
    staffSnapshot:    [],

    // Add Session Modal
    showAddSession:    false,
    sessionForm: {
      patient_id:    '', patient_label: '',
      therapist_id:  '', therapy_name: '',
      rate_code:     '', amount:        0,
      session_date:  '', start_time:    '',
      duration:      60,
      recurrence:    'once',
      recur_end:     '',
      recurDays:     [],
      notes:         '',
    },

      sessionFormError:   '',
      sessionFormLoading: false,
      patientSearch:      '',
      patientResults:     [],
      staffList:          [],
      masterRates:        [],

    // Session quick-edit
    editingSession:    null,
    sessionEditPatch:  {},
    sessionEditError:  '',

    // ── Reports tab Sessions Payments and other ───────────────────────────────────────────────────────────
    reportRange:      'thisMonth',
    reportFrom:       '',
    reportTo:         '',
    reportLoading:    false,
    reportSessions:   [],
    reportSummary:    { total:0, present:0, absent:0, cancelled:0 },
    sessionReportFilter: '',
    payRange:         'thisMonth',
    payFrom:          '',
    payTo:            '',
    payMethodFilter:     null,
    loadingPayments:  false,
    paymentsView:     [],
    paymentSummary:   { totalReceived:0, totalDues:0, dues:[] },
    stats:            { todaysSessions:0, completedSessions:0, activePatients:0, todaysCollection:0, lowBalance:0 },
    paymentMethodFilter: null, // null | 'Cash' | 'UPI' | 'Other'

    // ── Patients tab ──────────────────────────────────────────────────────────
    patients:          [],
    patientsLoading:   false,
    patientSearchTerm: '',
    reportPatientSearch: '',
    reportPatientView:   false,
    showAddPatient:    false,
    addPatientForm: {
      first_name: '', last_name: '', mobile: '', parent_name: '',
      date_of_birth: '', gender: '', billing_type: 'Prepaid',
      assigned_rate_code: '', address: '', city: '',
    },
    addPatientError:   '',
    addPatientLoading: false,
    filteredPatients:  [], // patientId → stats

    // ── Staff tab ─────────────────────────────────────────────────────────────
    staffMembers:    [],
    staffLoading:    false,
    showAddStaff:    false,
    currentStaffRow:   null,
    addStaffForm: {
      first_name: '', last_name: '', mobile: '',
      email: '', role: 'Therapist', specialization: '',
    },
    addStaffError:   '',
    addStaffLoading: false,
    staffViewMode:     'hourly',


    // ── FAB Button ─────────────────────────────────────────────────────────────
    fabOpen:           false,

    //-- Collect payment modal_---------------------------------------------------
        
    showCollectPayment: false,
    collectForm: { patient: null, amount: '', method: 'Cash', purpose: 'Wallet Top-up' },
    collectPaySearch:   '',
    collectPayResults:  [],
    collectError:       '',
    collectSuccess:     '',
    collectLoading:     false,

    // ── Drawer mixins (merged in init) ────────────────────────────────────────
    ...patientDrawerMixin(),
    ...staffDrawerMixin(),

    // ── Init ──────────────────────────────────────────────────────────────────

    async init() {
      try {
    this.profile    = await requireRole(['Director']);
    this.clinicName = await getClinicName();
    this.sessionDate = todayISO();
    await Promise.all([
      this.loadSessions(),
      this.loadStaffDropdown(),
      this.loadMasterRates(),
      this.loadDashboardStats(),
    ]);
    startInactivityTimer(30);
  } catch (err) {
    console.error('Director init failed:', err);
    this.pageError = err.message || 'Init failed';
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

    // ── Sessions ──────────────────────────────────────────────────────────────

    async loadSessions() {
    this.sessionsLoading = true;
    this.sessions = await getSessionsForDate(this.sessionDate);
    this.sessionsView = this.sessions;
    this.sessionsLoading = false;
  },

    async setSessionDate(date) {
      this.sessionDate = date;
      await this.loadSessions();
    },

    setToday() {
      this.sessionDate = todayISO();
      this.loadSessions();
    },

    shiftSessionDate(n) {
  const d = new Date(this.sessionDate + 'T00:00:00');
  d.setDate(d.getDate() + n);
  this.sessionDate = d.toISOString().split('T')[0];
  this.loadSessions();
},

sessionsGroupedByHour() {
  const groups = {};
  (this.sessionsView || []).forEach(s => {
    const h = s.start_time ? parseInt(s.start_time.split(':')[0], 10) : 0;
    const label = formatTime(h + ':00');
    if (!groups[h]) groups[h] = { hourLabel: label, sessions: [] };
    groups[h].sessions.push(s);
  });
  return Object.values(groups).sort((a, b) => {
    const ha = parseInt(a.sessions[0]?.start_time || '0');
    const hb = parseInt(b.sessions[0]?.start_time || '0');
    return ha - hb;
  });
},

sessionLabel(s) {
  if (s.therapy_name) return s.therapy_name.substring(0, 2).toUpperCase();
  if (s.rate_code) return s.rate_code.split('-')[0];
  return '';
},

therapyBadgeClass(s) {
  const t = (s.therapy_name || '').toLowerCase();
  if (t.includes('physio') || t.includes('pt')) return 'badge-pt';
  if (t.includes('occup')  || t.includes('ot')) return 'badge-ot';
  if (t.includes('speech') || t.includes('st')) return 'badge-st';
  if (t.includes('behav')  || t.includes('bt')) return 'badge-bt';
  if (t.includes('sensor') || t.includes('si')) return 'badge-si';
  return 'badge-other';
},

sessionStatusClass(s) {
  if (s.status === 'Completed' || s.attendance_status === 'Present') return 'bg-green-50 text-green-700';
  if (s.attendance_status === 'Absent') return 'bg-orange-50 text-orange-700';
  if (s.status === 'Cancelled') return 'bg-red-50 text-red-600';
  return 'bg-blue-50 text-blue-700';
},

sessionStatusText(s) {
  if (s.attendance_status === 'Present')  return '✓ Done';
  if (s.attendance_status === 'Absent')   return 'Absent';
  if (s.status === 'Cancelled')           return 'Cancelled';
  return s.status || 'Scheduled';
},

async doCancel(session) {
  if (!confirm('Cancel this session?')) return;
  const r = await cancelSession(session.id, null);
  if (r.success) {
    this.showToast('Session cancelled');
    await this.loadSessions();
  } else {
    this.showToast('❌ ' + r.error, 'error');
  }
},

headerSubtitle() {
  const map = {
    sessions: 'Sessions',
    patients: 'Patient Directory',
    staff:    'Staff',
    payments: 'Payments',
  };
  return map[this.view] || 'Dashboard';
},

navItems: [
  { view: 'sessions', icon: 'fa-calendar-check', label: 'Sessions' },
  { view: 'patients', icon: 'fa-users',           label: 'Patients' },
  { view: 'staff',    icon: 'fa-user-doctor',     label: 'Staff' },
  { view: 'payments', icon: 'fa-indian-rupee-sign', label: 'Payments' },
],

async setView(v) {
  this.view = v;
  if (v === 'sessions') await this.loadSessions();
  if (v === 'patients') await this.loadPatients();
  if (v === 'staff')    await this.loadStaffSnapshot();
  if (v === 'payments') await this.loadPayments();
},

async loadDashboardStats() {
  const s = await getDirectorStats();
  // count completed sessions from today's sessions
  this.stats = {
    todaysSessions:    s.todaysSessions    || 0,
    completedSessions: s.completedSessions || 0,
    activePatients:    s.activePatients    || 0,
    todaysCollection:  s.todaysCollection  || 0,
    lowBalance:        s.lowBalance        || 0,
  };
},

async loadStaffSnapshot() {
  this.staffLoading = true;
  const [staff, todaySessions] = await Promise.all([
    getStaffList(),
    getSessionsForDate(todayISO()),
  ]);
  const now = new Date();
  const curHour = now.getHours();
  this.staffSnapshot = staff.map(member => {
    const memberSessions = todaySessions.filter(s => s.therapist_id === member.id);
    const busyNow = memberSessions.some(s => {
      if (s.status === 'Cancelled') return false;
      const h = parseInt((s.start_time || '0').split(':')[0], 10);
      return h === curHour;
    });
    return { staff: member, sessions: memberSessions, freeAtHour: !busyNow };
  });
  this.staffLoading = false;
},

    async markPresent(session) {
      const r = await markSessionAttended(session.id);
      if (r.success) {
        this.showToast(`✅ ${session.patient?.first_name} marked Present`);
        await this.loadSessions();
      } else {
        this.showToast('❌ ' + r.error, 'error');
      }
    },

    async markAbsent(session) {
      const r = await markSessionAbsent(session.id, null);
      if (r.success) {
        this.showToast(`❌ ${session.patient?.first_name} marked Absent`);
        await this.loadSessions();
      } else {
        this.showToast('❌ ' + r.error, 'error');
      }
    },

    // add recurrence helpers

    setRecurrence(type) {
      this.sessionForm.recurrence = type;
      if (type === 'daily') {
        // Mon-Fri preset, no extra UI needed
        this.sessionForm.recurDays = [1,2,3,4,5];
      } else if (type === 'custom_days') {
        this.sessionForm.recurDays = [];
      } else {
        this.sessionForm.recurDays = [];
      }
    },

    toggleRecurrenceDay(d) {
      const days = this.sessionForm.recurDays || [];
      const idx = days.indexOf(d);
      if (idx >= 0) days.splice(idx, 1); else days.push(d);
      this.sessionForm.recurDays = [...days];
    },

    openAddSessionForStaff(staff) {
      this.openAddSession();
      this.sessionForm.therapist_id = staff.id;
    },

    // ── Add Session Modal ─────────────────────────────────────────────────────

    openAddSession() {
     this.sessionForm = {
        patient_id: '', patient_label: '',
        therapist_id: '', therapy_name: '', rate_code: '', amount: 0,
        session_date: this.sessionDate, start_time: '09:00',
        duration: 60, recurrence: 'once', recur_end: '', recurDays: [], notes: '',
      };
      this.sessionFormError = '';
      this.patientSearch    = '';
      this.patientResults   = [];
      this.showAddSession   = true;
    },

    async searchPatientsForSession() {
      if (this.patientSearch.length < 2) { this.patientResults = []; return; }
      this.patientResults = await searchPatients(this.patientSearch, 8);
    },

    selectPatientForSession(p) {
      this.sessionForm.patient_id    = p.id;
      this.sessionForm.patient_label = fullName(p) + ' (' + p.uhid + ')';
      this.patientSearch   = '';
      this.patientResults  = [];
      // Auto-fill rate from patient's assigned rate
      this.applyPatientRate(p);
    },

    applyPatientRate(patient) {
      if (patient.custom_override) {
        this.sessionForm.amount = patient.custom_override;
        return;
      }
      if (patient.assigned_rate_code) {
        const rate = this.masterRates.find(r => r.rate_code === patient.assigned_rate_code);
        if (rate) {
          this.sessionForm.therapy_name = rate.therapy_name;
          this.sessionForm.rate_code    = rate.rate_code;
          this.sessionForm.amount       = patient.billing_type === 'Package' ? rate.pkg_price : rate.std_price;
          this.sessionForm.duration     = rate.duration || 60;
        }
      }
    },

    onTherapyChange() {
      const rate = this.masterRates.find(r => r.therapy_name === this.sessionForm.therapy_name);
      if (rate) {
        this.sessionForm.rate_code = rate.rate_code;
        this.sessionForm.amount    = rate.std_price;
        this.sessionForm.duration  = rate.duration || 60;
      }
    },

    async submitAddSession() {
      this.sessionFormError   = '';
      this.sessionFormLoading = true;
      try {
        if (!this.sessionForm.patient_id)   throw new Error('Please select a patient');
        if (!this.sessionForm.therapist_id) throw new Error('Please select a therapist');
        if (!this.sessionForm.session_date) throw new Error('Date is required');
        if (!this.sessionForm.start_time)   throw new Error('Time is required');

        const payload = { ...this.sessionForm };
        let result;

       if (payload.recurrence !== 'once') {
        if (!payload.recur_end) throw new Error('End date required for recurring sessions');
        let pattern = payload.recurrence;
        if (pattern === 'custom_days') pattern = payload.recurDays;
        const dates = buildRecurringDates(payload.session_date, payload.recur_end, pattern);
          if (dates.length === 0) throw new Error('No valid dates in that range');
          result = await createRecurringSessions(payload, dates);
          if (result.success) this.showToast(`✅ ${result.count} sessions created`);
        } else {
          result = await createSession(payload);
          if (result.success) this.showToast('✅ Session created');
        }

        if (!result.success) throw new Error(result.error);
        this.showAddSession = false;
        await this.loadSessions();
      } catch (err) {
        this.sessionFormError = err.message;
      } finally {
        this.sessionFormLoading = false;
      }
    },

    // Session quick edit
    openSessionEdit(session) {
      this.editingSession   = session;
      this.sessionEditPatch = {
        session_date:      session.session_date,
        start_time:        session.start_time,
        therapist_id:      session.therapist_id,
        therapy_name:      session.therapy_name || '',
        amount:            session.amount || 0,
        status:            session.status,
        attendance_status: session.attendance_status || '',
        notes:             session.notes || '',
      };
      this.sessionEditError = '';
    },

    async saveSessionEdit() {
      try {
        this.sessionEditError = '';
        const r = await updateSession(this.editingSession.id, this.sessionEditPatch);
        if (!r.success) throw new Error(r.error);
        this.editingSession = null;
        this.showToast('✅ Session updated');
        await this.loadSessions();
      } catch (err) {
        this.sessionEditError = err.message;
      }
    },

    // ── Reports ───────────────────────────────────────────────────────────────
    
    reportPatientBreakdown() {
       let sessions = this.reportSessions || [];
    if (this.sessionReportFilter === 'present')   sessions = sessions.filter(s => s.attendance_status === 'Present');
    if (this.sessionReportFilter === 'absent')     sessions = sessions.filter(s => s.attendance_status === 'Absent');
    if (this.sessionReportFilter === 'cancelled')  sessions = sessions.filter(s => s.status === 'Cancelled');
    const q = (this.reportPatientSearch || '').toLowerCase();
    const map = {};
    sessions.forEach(s => {
      const pid = s.patient_id;
      const name = ((s.patient?.first_name||'') + ' ' + (s.patient?.last_name||'')).toLowerCase();
      if (q && !name.includes(q)) return;
      if (!map[pid]) map[pid] = { patientId: pid, patient: s.patient, total:0, present:0, absent:0, cancelled:0 };
      map[pid].total++;
      if (s.attendance_status === 'Present')  map[pid].present++;
      if (s.attendance_status === 'Absent')   map[pid].absent++;
      if (s.status === 'Cancelled')           map[pid].cancelled++;
    });
    return Object.values(map).sort((a,b) => (a.patient?.first_name||'').localeCompare(b.patient?.first_name||''));
  },

    // async loadReports() {
    //   this.reportLoading = true;
    //   try {
    //     const { from, to } = this.getReportRange();
    //     const [sessRep, payments, financial] = await Promise.all([
    //       getSessionsReport(from, to),
    //       getPaymentsReport(from, to),
    //       getFinancialSummary(from, to),
    //     ]);
    //     this.sessionReport    = sessRep;
    //     this.paymentReport    = payments;
    //     this.financialSummary = financial;
    //   } finally {
    //     this.reportLoading = false;
    //   }
    // },

    // getReportRange() {
    //   if (this.reportRange === 'thisMonth')  return monthRangeISO(0);
    //   if (this.reportRange === 'lastMonth')  return monthRangeISO(-1);
    //   if (this.reportRange === 'custom')     return { from: this.reportFrom, to: this.reportTo };
    //   return monthRangeISO(0);
    // },

    // setReportRange(range) {
    //   this.reportRange = range;
    //   this.sessionReportFilter = null;
    //   this.paymentMethodFilter = null;
    //   this.loadReports();
    // },

    // setSessionReportFilter(f) {
    //   this.sessionReportFilter = this.sessionReportFilter === f ? null : f;
    // },

    // setPaymentMethodFilter(m) {
    //   this.paymentMethodFilter = this.paymentMethodFilter === m ? null : m;
    // },

    // filteredSessionReportRows() {
    //   if (!this.sessionReportFilter) return this.sessionReport.patientBreakdown;
    //   return this.sessionReport.patientBreakdown.filter(r => {
    //     if (this.sessionReportFilter === 'present')   return r.present > 0;
    //     if (this.sessionReportFilter === 'absent')    return r.absent > 0;
    //     if (this.sessionReportFilter === 'cancelled') return r.cancelled > 0;
    //     return true;
    //   });
    // },

    // filteredPayments() {
    //   if (!this.paymentMethodFilter) return this.paymentReport;
    //   if (this.paymentMethodFilter === 'Other') {
    //     return this.paymentReport.filter(p => !['Cash','UPI'].includes(p.method));
    //   }
    //   return this.paymentReport.filter(p => p.method === this.paymentMethodFilter);
    // },

    // paymentTotals() {
    //   const all = this.paymentReport;
    //   const sum = arr => arr.reduce((s, p) => s + (p.amount || 0), 0);
    //   return {
    //     total: sum(all),
    //     cash:  sum(all.filter(p => p.method === 'Cash')),
    //     upi:   sum(all.filter(p => p.method === 'UPI')),
    //     other: sum(all.filter(p => !['Cash','UPI'].includes(p.method))),
    //   };
    // },

    // async onReportTabChange(tab) {
    //   this.reportSubTab = tab;
    //   if (!this.paymentReport.length && !this.sessionReport.sessions.length) {
    //     await this.loadReports();
    //   }
    // },

async loadSessionReport() {
  this.reportLoading = true;
  try {
    let from, to;
    if (this.reportRange === 'thisMonth')  { const r = monthRangeISO(0);  from = r.from; to = r.to; }
    if (this.reportRange === 'lastMonth')  { const r = monthRangeISO(-1); from = r.from; to = r.to; }
    if (this.reportRange === 'nextMonth')  { const r = monthRangeISO(1);  from = r.from; to = r.to; }
    if (this.reportRange === 'custom')     { from = this.reportFrom;       to = this.reportTo; }
    const rep = await getSessionsReport(from, to);
    this.reportSessions = rep.sessions || [];
    this.reportSummary  = rep.summary  || { total:0, present:0, absent:0, cancelled:0 };
  } finally {
    this.reportLoading = false;
  }
},

reportGroupedByDate() {
  let sessions = this.reportSessions || [];
  if (this.sessionReportFilter === 'present')   sessions = sessions.filter(s => s.attendance_status === 'Present');
  if (this.sessionReportFilter === 'absent')     sessions = sessions.filter(s => s.attendance_status === 'Absent');
  if (this.sessionReportFilter === 'cancelled')  sessions = sessions.filter(s => s.status === 'Cancelled');
  const map = {};
  sessions.forEach(s => {
    const d = s.session_date;
    if (!map[d]) map[d] = { date: d, sessions: [], presentCount: 0, absentCount: 0, _open: false };
    map[d].sessions.push(s);
    if (s.attendance_status === 'Present')  map[d].presentCount++;
    if (s.attendance_status === 'Absent')   map[d].absentCount++;
  });
  return Object.values(map).sort((a, b) => b.date.localeCompare(a.date));
},


    // ── Patients ──────────────────────────────────────────────────────────────

    async loadPatients() {
  this.patientsLoading = true;
  this.patients = await getPatients({ status: 'Active' });
  this.filteredPatients = this.patients;
  this.patientsLoading = false;
},

applyPatientFilter() {
  const q = (this.patientSearchTerm || '').toLowerCase();
  if (!q) { this.filteredPatients = this.patients; return; }
  this.filteredPatients = this.patients.filter(p =>
    (p.first_name + ' ' + (p.last_name||'')).toLowerCase().includes(q) ||
    (p.mobile||'').includes(q) ||
    (p.uhid||'').toLowerCase().includes(q)
  );
},

openAddPatient() {
  this.addPatientForm = {
    first_name:'', last_name:'', mobile:'', parent_name:'',
    date_of_birth:'', gender:'', billing_type:'Prepaid',
    assigned_rate_code:'', therapies:[], sendWelcome:false, city:'',
  };
  this.addPatientError = '';
  this.showAddPatient = true;
},

toggleAddTherapy(th) {
  const list = this.addPatientForm.therapies || [];
  const idx = list.indexOf(th);
  if (idx >= 0) list.splice(idx, 1); else list.push(th);
  this.addPatientForm.therapies = [...list];
},

    async loadAllPatientStats() {
      const range = monthRangeISO(0);
      for (const p of this.patients) {
        const stats = await getPatientStats(p.id, range.from, range.to);
        this.patientStatsMap = { ...this.patientStatsMap, [p.id]: stats };
      }
    },

    pStats(patientId) {
      return this.patientStatsMap[patientId] || { total: 0, present: 0, absent: 0, cancelled: 0, totalPaid: 0 };
    },

    async submitAddPatient() {
      this.addPatientError   = '';
      this.addPatientLoading = true;
      try {
        const r = await createPatient(this.addPatientForm);
        if (!r.success) throw new Error(r.error);
        this.showAddPatient = false;
        this.showToast('✅ Patient ' + r.patient.uhid + ' created');
        await this.loadPatients();
      } catch (err) {
        this.addPatientError = err.message;
      } finally {
        this.addPatientLoading = false;
      }
    },


    // ── Staff ─────────────────────────────────────────────────────────────────

    async loadStaff() {
      this.staffLoading = true;
      cacheClear('staff::' + (await getClinicId()));
      this.staffMembers = await getStaffList();
      this.staffLoading = false;
    },

    async loadStaffDropdown() {
      this.staffList = await getStaffList();
    },

    async loadMasterRates() {
      this.masterRates = await getMasterRates();
    },

    async submitAddStaff() {
      this.addStaffError   = '';
      this.addStaffLoading = true;
      try {
        if (!this.addStaffForm.first_name) throw new Error('First name required');
        if (!this.addStaffForm.mobile)     throw new Error('Mobile required');

        const clinicId = await getClinicId();
        const client   = await waitForClient();
        const { error } = await client.from('staff').insert({
          clinic_id:      clinicId,
          first_name:     this.addStaffForm.first_name,
          last_name:      this.addStaffForm.last_name || '',
          mobile:         this.addStaffForm.mobile,
          email:          this.addStaffForm.email || null,
          role:           this.addStaffForm.role || 'Therapist',
          specialization: this.addStaffForm.specialization || null,
          status:         'Active',
        });
        if (error) throw error;

        this.showAddStaff = false;
        this.showToast('✅ Staff member added');
        await this.loadStaff();
        cacheClear('staff::' + clinicId);
      } catch (err) {
        this.addStaffError = err.message;
      } finally {
        this.addStaffLoading = false;
      }
    },

        // ── Payments Loading ─────────────────────────────────────────────────────────

    async loadPayments() {
      this.loadingPayments = true;
      try {
        let from, to;
        if (this.payRange === 'thisMonth') { const r = monthRangeISO(0);  from = r.from; to = r.to; }
        if (this.payRange === 'lastMonth') { const r = monthRangeISO(-1); from = r.from; to = r.to; }
        if (this.payRange === 'custom')    { from = this.payFrom; to = this.payTo; }
        // paymentsView holds the raw flat list of payments
        this.paymentsView = await getPaymentsReport(from, to);

        // Build dues list (wallet < 500)
        const clinicId = await getClinicId();
        const client   = await waitForClient();
        const { data: duesPats } = await client
          .from('patients')
          .select('id,first_name,last_name,mobile,wallet_balance')
          .eq('clinic_id', clinicId)
          .eq('status', 'Active')
          .lt('wallet_balance', 500);
        this.paymentSummary = {
          totalReceived: (this.paymentsView||[]).reduce((s,p) => s+(p.amount||0), 0),
          totalDues:     (duesPats||[]).reduce((s,p) => s+Math.abs(Math.min(0, p.wallet_balance||0)), 0),
          dues:          duesPats || [],
        };
      } finally {
        this.loadingPayments = false;
      }
    },

    payTotals() {
      const all = this.paymentsView || [];
      const sum = arr => arr.reduce((s, p) => s + (p.amount||0), 0);
      return {
        total: sum(all),
        cash:  sum(all.filter(p => p.method === 'Cash')),
        upi:   sum(all.filter(p => p.method === 'UPI')),
        other: sum(all.filter(p => !['Cash','UPI'].includes(p.method||''))),
      };
    },

    filteredPaymentsList() {
      const all = this.paymentsView || [];
      if (!this.payMethodFilter) return all;
      if (this.payMethodFilter === 'Other') return all.filter(p => !['Cash','UPI'].includes(p.method||''));
      return all.filter(p => p.method === this.payMethodFilter);
    },

  openCollectPayment() {
  this.collectForm = { patient: null, amount: '', method: 'Cash', purpose: 'Wallet Top-up' };
  this.collectPaySearch  = '';
  this.collectPayResults = [];
  this.collectError      = '';
  this.collectSuccess    = '';
  this.showCollectPayment = true;
},

async searchForCollect() {
  if (this.collectPaySearch.length < 2) { this.collectPayResults = []; return; }
  this.collectPayResults = await searchPatients(this.collectPaySearch, 6);
},

selectCollectPatient(p) {
  this.collectForm.patient  = p;
  this.collectPaySearch     = '';
  this.collectPayResults    = [];
},

async submitCollectPayment() {
  this.collectError   = '';
  this.collectSuccess = '';
  this.collectLoading = true;
  try {
    if (!this.collectForm.patient) throw new Error('Select a patient');
    const amt = parseFloat(this.collectForm.amount);
    if (!amt || amt <= 0) throw new Error('Enter a valid amount');
    const r = await collectPayment({
      patient_id: this.collectForm.patient.id,
      amount:     amt,
      method:     this.collectForm.method,
      purpose:    this.collectForm.purpose,
    });
    if (!r.success) throw new Error(r.error);
    this.collectSuccess = `✅ ₹${amt} recorded. New wallet: ${fmt(r.walletAfter)}`;
    this.collectForm.amount = '';
    this.showToast(`✅ ₹${amt} collected`);
    // refresh payments view if on payments tab
    if (this.view === 'payments') await this.loadPayments();
  } catch (err) {
    this.collectError = err.message;
  } finally {
    this.collectLoading = false;
  }
},

    // ── Formatters (thin wrappers so HTML stays clean) ────────────────────────
    fmt(n)    { return formatCurrency(n); },
    fDate(d)  { return formatDate(d); },
    fTime(t)  { return formatTime(t); },
    badge(s)  { return statusBadgeClass(s); },
    initials(f, l) { return getInitials(f, l); },
    wColor(b)  { return getWalletColor(b); },
    wBg(b)     { return getWalletBg(b); },
    waLink(m, msg) { return window.waLink(m, msg); },
  };
}


