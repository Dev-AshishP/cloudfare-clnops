# Little Seeds Clinic App — Complete Project Documentation

> **Version:** 1.0  
> **Last Updated:** February 2026  
> **Stack:** HTML + Alpine.js + Tailwind CSS + Supabase  
> **Type:** Progressive Web App (PWA), Mobile-First  

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack & Why](#2-tech-stack--why)
3. [Folder & File Structure](#3-folder--file-structure)
4. [Database Schema](#4-database-schema)
5. [Data Flow — How It All Connects](#5-data-flow--how-it-all-connects)
6. [Script Load Order](#6-script-load-order)
7. [File-by-File Purpose](#7-file-by-file-purpose)
8. [Director Page — Features & Flow](#8-director-page--features--flow)
9. [Reception Page — Features & Flow](#9-reception-page--features--flow)
10. [Shared Components](#10-shared-components)
11. [Business Logic Rules](#11-business-logic-rules)
12. [Session Scheduling — Recurring Logic](#12-session-scheduling--recurring-logic)
13. [UHID Generation Logic](#13-uhid-generation-logic)
14. [DPDP Compliance — Patient Delete](#14-dpdp-compliance--patient-delete)
15. [Authentication & Role System](#15-authentication--role-system)
16. [Caching Strategy](#16-caching-strategy)
17. [Deployment Steps](#17-deployment-steps)
18. [PWA Setup](#18-pwa-setup)
19. [How to Add a New Feature](#19-how-to-add-a-new-feature)
20. [Common Fixes & Troubleshooting](#20-common-fixes--troubleshooting)
21. [Rules — What Never to Do](#21-rules--what-never-to-do)

---

## 1. Project Overview

**Little Seeds** is a clinic management PWA designed for paediatric therapy clinics. It replaces spreadsheets and disconnected tools with a single mobile-friendly app used on phones by the clinic director and reception staff.

### Who Uses It

| Role | Page | What They Do |
|---|---|---|
| **Director** | `director.html` | Full control — sessions, reports, patients, staff |
| **Reception** | `reception.html` | Check patients in, collect payments, add new patients |
| **Therapist** | *(future)* | View own sessions, add clinical notes |

### Core Problems It Solves

- Session attendance tracking per therapist
- Wallet-based prepaid billing (deduct on attendance)
- Postpaid dues tracking
- Payment collection (Cash / UPI / Card)
- Reports — session attendance + payment breakdown
- Patient records with DPDP-compliant delete
- Recurring session scheduling (daily, 3× week, biweekly, monthly)

---

## 2. Tech Stack & Why

| Technology | Role | Why Chosen |
|---|---|---|
| **HTML + Tailwind CSS** | UI layout and styling | No build step needed, works as static files |
| **Alpine.js** | Reactive UI logic | Lightweight, no build step, reads like HTML |
| **Supabase** | Backend database + auth | Postgres DB with REST API, no custom server needed |
| **Google Fonts (DM Sans)** | Typography | Clean, readable on small screens |

### What This App Is NOT

- No React, Next.js, Vue, or any framework requiring npm build
- No custom backend server
- No app store — runs as a PWA in mobile browser
- No complex state management library

---

## 3. Folder & File Structure

```
your-app/
│
├── index.html              ← Login page (Supabase auth)
├── director.html           ← Director full page (4 tabs)
├── reception.html          ← Reception full page (3 tabs)
│
└── js/
    ├── cache.js            ← In-memory cache (speed)
    ├── utils.js            ← ALL helper functions (format, date, UHID)
    ├── supabase.js         ← DB connection singleton
    ├── auth.js             ← Login, logout, roles, session
    ├── api-patients.js     ← Patient DB operations
    ├── api-sessions.js     ← Session DB operations
    ├── api-payments.js     ← Payment DB operations
    ├── api-stats.js        ← Reports and dashboard stats
    ├── drawer.js           ← Patient drawer + staff drawer (shared)
    ├── director.js         ← All Alpine.js logic for director page
    └── reception.js        ← All Alpine.js logic for reception page
```

**Total: 2 HTML files + 11 JS files = 13 files**

### The Golden Rule of This Structure

> Every function exists in **exactly one file**. If you need it somewhere else, you call it — you don't copy it.

---

## 4. Database Schema

### `clinics`
| Column | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| name / clinic_name | text | Used for UHID prefix generation |
| shift_start / shift_end | time | Clinic hours |
| daily_target | numeric | Revenue goal |
| currency_symbol | text | Default ₹ |

### `staff`
| Column | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| clinic_id | uuid | Foreign key → clinics |
| auth_user_id | uuid | Links to Supabase Auth user |
| first_name, last_name | text | |
| role | text | `Director` / `Reception` / `Therapist` |
| mobile, email | text | |
| specialization | text | e.g. Physiotherapy, OT, Speech |
| status | text | `Active` / `Inactive` |
| join_date, dob | date | |

### `patients`
| Column | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| clinic_id | uuid | Foreign key → clinics |
| uhid | text | Auto-generated e.g. `LS-001` |
| first_name, last_name | text | |
| mobile | text | Required |
| parent_name | text | Guardian name |
| date_of_birth | date | Used to calculate age |
| gender | text | Male / Female / Other |
| billing_type | text | `Prepaid` / `Postpaid` / `Package` |
| assigned_rate_code | text | Links to master_rates |
| custom_override | numeric | Patient-specific rate (overrides master) |
| wallet_balance | numeric | Prepaid wallet (deducted on attendance) |
| current_dues | numeric | Postpaid outstanding amount |
| status | text | `Active` / `Inactive` |
| address, city | text | |
| is_whatsapp_on_primary | boolean | |
| alternate_number | text | |

### `sessions`
| Column | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| clinic_id | uuid | Foreign key |
| patient_id | uuid | Foreign key → patients |
| therapist_id | uuid | Foreign key → staff |
| session_date | date | |
| start_time | time | HH:MM format |
| duration | integer | Minutes (default 60) |
| amount | numeric | Session fee (from master_rates or custom) |
| status | text | `Scheduled` / `Completed` / `Cancelled` |
| attendance_status | text | `Present` / `Absent` / null |
| therapy_name | text | e.g. Physiotherapy |
| rate_code | text | Links to master_rates |
| is_recurring | boolean | Part of a recurring series? |
| recurring_series_id | text | Groups all sessions in one series |
| absent_reason | text | Optional reason for absence |
| cancellation_reason | text | Optional cancellation reason |
| notes | text | Session notes |

### `payments`
| Column | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| clinic_id | uuid | Foreign key |
| patient_id | uuid | Foreign key → patients |
| date | date | Payment date |
| type | text | `Credit` (money received) |
| method | text | `Cash` / `UPI` / `Card` |
| amount | numeric | |
| purpose | text | `Wallet Top-up` / `Session Fee` / `Other` |
| wallet_before | numeric | Wallet balance before payment |
| wallet_after | numeric | Wallet balance after payment |
| recorded_by | uuid | Staff who recorded it |

### `master_rates`
| Column | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| clinic_id | uuid | Foreign key |
| rate_code | text | e.g. `PT-STD` |
| therapy_name | text | e.g. `Physiotherapy` |
| duration | integer | Session duration in minutes |
| std_price | numeric | Standard per-session rate |
| pkg_price | numeric | Package rate |
| status | text | `Active` / `Inactive` |

### `clinical_notes`
| Column | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| patient_id | uuid | Foreign key |
| therapist_id | uuid | Foreign key |
| date | date | |
| note_type | text | |
| subjective | text | SOAP format |
| plan | text | SOAP format |
| is_milestone | boolean | Mark as milestone |

---

## 5. Data Flow — How It All Connects

```
USER ACTION (tap/click in HTML)
        │
        ▼
Alpine.js function in director.js or reception.js
        │
        ▼
API function in api-patients.js / api-sessions.js / api-payments.js
        │
        ▼
waitForClient() → gets Supabase client from supabase.js
        │
        ▼
Supabase query → PostgreSQL database
        │
        ▼
Data returned → Alpine.js reactive variable updates
        │
        ▼
HTML re-renders automatically (Alpine.js reactivity)
```

### Concrete Example: Mark Session Present

```
1. Director taps ✅ on session card
2. director.html calls markPresent(session)     ← director.js
3. markPresent() calls markSessionAttended(id)  ← api-sessions.js
4. api-sessions.js:
   a. Fetches session to get patient_id + amount
   b. Fetches patient to get wallet_balance + billing_type
   c. Updates session: status='Completed', attendance_status='Present'
   d. If billing_type='Prepaid': deducts amount from wallet_balance
   e. Clears cache for that date
5. director.js shows toast "✅ Aarav marked Present"
6. director.js calls loadSessions() to refresh list
7. HTML updates automatically
```

---

## 6. Script Load Order

Both `director.html` and `reception.html` load scripts in this exact order. **Order matters** because each file depends on the one before it.

```html
<!-- 1. Foundation -->
<script src="js/cache.js"></script>       ← cacheGet, cacheSet, cacheClear
<script src="js/utils.js"></script>       ← todayISO, formatCurrency, etc.

<!-- 2. Connection -->
<script src="js/supabase.js"></script>    ← waitForClient, getClient

<!-- 3. Auth (needs cache + supabase) -->
<script src="js/auth.js"></script>        ← requireRole, getClinicId, logout

<!-- 4. API (needs auth + supabase) -->
<script src="js/api-patients.js"></script>
<script src="js/api-sessions.js"></script>
<script src="js/api-payments.js"></script>
<script src="js/api-stats.js"></script>

<!-- 5. Shared UI (needs all API files) -->
<script src="js/drawer.js"></script>

<!-- 6. Page logic (needs everything above) -->
<script src="js/director.js"></script>    ← or reception.js
```

---

## 7. File-by-File Purpose

### `cache.js`
Stores data in memory (RAM) so the app doesn't hit the database every second.

```javascript
cacheSet(key, data, ttlMs)   // Store with expiry
cacheGet(key)                // Get (returns null if expired)
cacheClear(key)              // Delete one or all
fetchWithCache(key, ttl, fn) // Fetch-or-use-cache pattern
```

**TTL values used:**
- Sessions for a date: 60 seconds
- Staff list: 5 minutes
- Master rates: 10 minutes
- Staff profile: 5 minutes
- Clinic name: 1 hour

---

### `utils.js`
**Every single helper function lives here and ONLY here.** No helper functions in any other file.

| Function | What it does |
|---|---|
| `todayISO()` | Returns today as `YYYY-MM-DD` |
| `formatDate(str)` | `2024-02-15` → `15 Feb 2024` |
| `formatDateShort(str)` | `2024-02-15` → `15 Feb` |
| `monthRangeISO(offset)` | This month (0), last month (-1) as {from, to} |
| `calcAge(dob)` | Date of birth → age in years |
| `formatTime(str)` | `09:30` → `9:30 AM` |
| `formatCurrency(n)` | `5000` → `₹5,000` |
| `getInitials(f, l)` | `Aarav Sharma` → `AS` |
| `fullName(patient)` | `{first_name, last_name}` → `Aarav Sharma` |
| `getWalletColor(bal)` | Returns Tailwind color class based on balance |
| `getWalletBg(bal)` | Returns Tailwind bg+text class for wallet badge |
| `statusBadgeClass(status)` | Returns badge color for Scheduled/Completed/etc |
| `makeUHIDPrefix(clinicName)` | `Little Seeds` → `LS` |
| `waLink(mobile, msg)` | Generates WhatsApp URL |
| `buildRecurringDates(start, end, pattern)` | Returns array of ISO dates |

---

### `supabase.js`
Creates ONE Supabase client and reuses it everywhere (singleton pattern).

Credentials come from `localStorage` — set once by admin:
```javascript
localStorage.setItem('clinic_sb_url', 'https://xxx.supabase.co')
localStorage.setItem('clinic_sb_anon', 'your-anon-key')
```

**Functions:**
- `waitForClient()` — async, waits for client to be ready, use in all API files
- `getClient()` — sync, returns client (may be null if not initialized)

---

### `auth.js`
Handles all authentication and role management.

**Functions:**
| Function | What it does |
|---|---|
| `getCurrentUser()` | Returns Supabase auth user object |
| `getStaffProfile()` | Returns staff row for logged-in user (cached 5 min) |
| `getClinicId()` | Returns clinic_id for current user |
| `getClinicName()` | Returns clinic name string (cached 1 hr) |
| `requireAuth()` | Redirects to index.html if not logged in |
| `requireRole(['Director'])` | Redirects if wrong role, returns profile |
| `logout()` | Signs out, clears cache, redirects to index.html |
| `startInactivityTimer(30)` | Auto-logout after 30 min inactivity |

**Role → Home Page Map:**
```javascript
Director  → director.html
Reception → reception.html
Therapist → therapist.html  (future)
```

---

### `api-patients.js`
All patient database operations.

| Function | Parameters | Returns |
|---|---|---|
| `getPatients(filters)` | `{status, searchTerm, lowBalance}` | Array of patients |
| `getPatientById(id)` | patient UUID | Single patient object |
| `searchPatients(query, limit)` | search string | Array (typeahead) |
| `createPatient(formData)` | form fields | `{success, patient, error}` |
| `updatePatient(id, patch)` | id + fields to update | `{success, patient, error}` |
| `deletePatient(id)` | patient UUID | `{success, error}` |
| `getPatientStats(id, from, to)` | id + date range | `{total, present, absent, cancelled, totalPaid}` |
| `getMasterRates()` | none | Array of rate objects |
| `generateNextUHID()` | none | Next UHID string e.g. `LS-004` |

---

### `api-sessions.js`
All session database operations.

| Function | Parameters | Returns |
|---|---|---|
| `getSessions(from, to, staffId)` | date range + optional therapist | Array with nested patient + therapist |
| `getSessionsForDate(date)` | ISO date | Array (cached 60s) |
| `createSession(payload)` | session fields | `{success, error}` |
| `createRecurringSessions(payload, dates)` | payload + date array | `{success, count, seriesId}` |
| `updateSession(id, patch)` | id + fields | `{success, session, error}` |
| `markSessionAttended(id)` | session UUID | `{success, newBalance, walletDebited}` |
| `markSessionAbsent(id, reason)` | session UUID | `{success, error}` |
| `cancelSession(id, reason)` | session UUID | `{success, error}` |
| `getStaffList()` | none | Array of active staff (cached 5 min) |
| `getPatientSessions(id, from, to)` | patient id + range | Array of sessions |

---

### `api-payments.js`
All payment database operations.

| Function | Parameters | Returns |
|---|---|---|
| `collectPayment({patient_id, amount, method, purpose})` | payment details | `{success, walletAfter, error}` |
| `getPatientPayments(id, from, to)` | patient id + range | Array of payments |
| `getPaymentsReport(from, to)` | date range | Array with nested patient name |

---

### `api-stats.js`
Stats and report queries for dashboards.

| Function | Returns |
|---|---|
| `getDirectorStats()` | `{todaysSessions, todaysCollection, activePatients, lowBalance, totalDues}` |
| `getSessionsReport(from, to)` | `{sessions[], summary{total,present,absent,cancelled}, patientBreakdown[]}` |
| `getFinancialSummary(from, to)` | `{totalReceived, totalDues}` |

---

### `drawer.js`
Defines two Alpine.js mixins that are merged into page data objects.

**`patientDrawerMixin()`** — patient side drawer with 4 tabs
**`staffDrawerMixin()`** — staff side drawer

Used in both pages like this:
```javascript
function directorApp() {
  return {
    ...patientDrawerMixin(),   // merge all drawer state + functions
    ...staffDrawerMixin(),
    // director-specific state below
  }
}
```

This means the drawer is **defined once in drawer.js** and both pages use it. Any bug fix in the drawer is fixed in one place.

---

### `director.js`
All Alpine.js logic for the director page. Contains `directorApp()` function.

**State groups:**
- `loading`, `profile`, `clinicName`, `activeTab`, `toast`
- Sessions: `sessions`, `sessionsLoading`, `sessionDate`
- Add Session Modal: `showAddSession`, `sessionForm`, `staffList`, `masterRates`
- Session Edit: `editingSession`, `sessionEditPatch`
- Reports: `reportSubTab`, `reportRange`, `sessionReport`, `paymentReport`, `financialSummary`
- Patients: `patients`, `patientSearchTerm`, `patientStatsMap`, `showAddPatient`, `addPatientForm`
- Staff: `staffMembers`, `showAddStaff`, `addStaffForm`

---

### `reception.js`
All Alpine.js logic for the reception page. Contains `receptionApp()` function.

**State groups:**
- Sessions: check-in view
- Payment: `paySearch`, `selectedPatient`, `payAmount`, `payMethod`, `payPurpose`
- Add Patient: `addPatientForm`, `masterRates`

---

## 8. Director Page — Features & Flow

### Tab 1: Sessions (Default — Opens First)

```
[Today] [📅 Date Picker]  [+ Add Session]

Session Card:
┌────────────────────────────────────────────┐
│ 9:00 AM  [Physiotherapy badge]             │
│ Aarav Sharma  ← tap → opens patient drawer │
│ Dr. Priya Singh                            │
│ [Scheduled]   [✅] [❌] [✏️]               │
└────────────────────────────────────────────┘

Card left border color:
  Blue   = Scheduled
  Green  = Completed
  Red    = Cancelled (dimmed)
```

**Tap ✅** → calls `markSessionAttended()`
- Sets status = Completed, attendance_status = Present
- If patient billing_type = Prepaid → deducts session amount from wallet
- Shows toast "Aarav marked Present"
- Refreshes session list

**Tap ❌** → calls `markSessionAbsent()`
- Sets status = Completed, attendance_status = Absent
- No wallet deduction
- Refreshes list

**Tap ✏️** → opens Session Edit Modal (inline)
- Can change: date, time, therapist, therapy name, amount, status, attendance, notes

**Tap patient name** → opens Patient Drawer

---

### Tab 2: Reports

**Always visible top bar:**
```
💰 Total Received: ₹45,000  |  ⚠️ Total Dues: ₹12,500
```
Loads on tab open. Based on selected date range.

**Date Range:** `[This Month]` `[Last Month]` `[Custom dates]`
Changing range reloads both session and payment reports simultaneously.

**Sub-tab: Session Reports**
```
4 clickable tiles:
[Planned: 45] [Present: 38] [Absent: 5] [Cancelled: 2]
Tap a tile → filters patient-wise table to show only that status
Tap again → clears filter (shows all)

Patient-Wise Table:
Name         | Total | ✅ | ❌ | 🚫
Aarav Sharma |   8   |  7 |  1 |  0
Dia Patel    |   6   |  5 |  0 |  1
```

**Sub-tab: Payment Reports**
```
4 clickable tiles:
[Total: ₹45k] [Cash: ₹25k] [UPI: ₹18k] [Other: ₹2k]
Tap a tile → filters payment list below

Payment List:
Date    | Patient      | Amount | Method | Purpose
15 Feb  | Aarav Sharma | ₹2,000 | Cash   | Wallet Top-up
```

---

### Tab 3: Patients

```
[🔍 Search bar]              [+ Add Patient]

Patient Row:
┌──────────────────────────────────────────┐
│ AS  Aarav Sharma            ₹5,000 (green)│
│     UHID: LS-001 · Prepaid               │
│     📅 8  ✅ 7  ❌ 1  🚫 0  ₹16,000     │
└──────────────────────────────────────────┘
Tap row → opens Patient Drawer
```

Stats shown (📅 ✅ ❌ 🚫) are for **current month** only, loaded in background per patient.

**Wallet color:**
- Green ≥ ₹1,000
- Amber ₹500–999
- Red < ₹500

---

### Tab 4: Staff

```
Staff List:
┌────────────────────────────────────────┐
│ PS  Dr. Priya Singh                    │
│     Physiotherapist · 9876543210       │
└────────────────────────────────────────┘
Tap → Staff Drawer
```

---

## 9. Reception Page — Features & Flow

### Tab 1: Check-in (Default)

Same session card layout as Director but:
- Buttons: `[✅ In]` and `[❌]`
- No edit button
- Tap patient name → limited Patient Drawer (no Notes tab, no Edit, no Delete)
- Patient drawer has `[💳 Collect Payment]` button → takes to Payment tab

### Tab 2: Collect Payment

**Step 1 — Search patient:**
```
[Search name / mobile / UHID]
Results show: Name + UHID + current wallet balance
Tap → selects patient, moves to Step 2
```

**Step 2 — Collect:**
```
┌──────────────────────────────────────┐
│ AS  Aarav Sharma                     │
│     LS-001        Wallet: ₹2,000    │
└──────────────────────────────────────┘

Amount: [₹ _____]   ← large input

Purpose: [Wallet Top-up] [Session Fee] [Other]

Method: [💵 Cash] [📲 UPI] [💳 Card]

[Collect ₹0]
```

After collect:
- Payment record inserted in `payments` table
- If purpose = Wallet Top-up → wallet_balance updated on patient
- Success message shows new wallet balance
- Patient card refreshes

### Tab 3: Add Patient

Simple registration form:
- First Name (required), Last Name
- Mobile (required)
- Parent / Guardian Name
- Date of Birth, Gender
- Billing Type (Prepaid / Postpaid / Package)
- Rate Code (dropdown from master_rates)
- City

On submit:
- UHID auto-generated
- Patient inserted in DB
- Success message shows UHID

---

## 10. Shared Components

### Patient Drawer
**Defined ONCE in each HTML file (director.html and reception.html).**
Slides in from the right side. Contains 4 tabs (Director) or 3 tabs (Reception).

| Tab | Director | Reception |
|---|---|---|
| Overview | ✅ Full info + Edit + Delete | ✅ Read-only + Collect Payment button |
| Sessions | ✅ With range filter | ✅ With range filter |
| Payments | ✅ With range filter | ✅ With range filter |
| Notes | ✅ Clinical notes | ❌ Hidden |

**Opening the drawer:**
- From patient list → `openDrawer(patient)`
- From session card → `openDrawerFromSession(session)`
- Both call the same function in `drawer.js`

**WhatsApp Templates (Director only):**
- General message
- Payment reminder
- Schedule change
- Report due

### Staff Drawer (Director only)
Slides from right. Shows:
- Name, Role, Specialization, Mobile, Email
- Edit button → edits those fields inline
- Today's Sessions list for that therapist

### Modals (All defined ONCE per page)

| Modal | Present In |
|---|---|
| Add Session (with recurring) | Director only |
| Edit Session | Director only |
| Add Patient | Both pages |
| Add Staff | Director only |

All modals slide up from bottom (mobile-friendly sheet pattern).

---

## 11. Business Logic Rules

### Session Fee Resolution (Priority Order)

```
1. Patient has custom_override set?
   → Use custom_override amount
   
2. Patient has assigned_rate_code?
   → Look up in master_rates
   → If billing_type = 'Package' → use pkg_price
   → Else → use std_price
   
3. Manual override in Add Session form
   → Director can change amount before saving
```

### Wallet Deduction (Prepaid Only)

```
On markSessionAttended():
  IF patient.billing_type === 'Prepaid':
    new_balance = wallet_balance - session.amount
    UPDATE patients SET wallet_balance = new_balance
    
  IF billing_type === 'Postpaid':
    No wallet change (dues tracked separately via current_dues)
    
  IF attendance = Absent:
    No wallet deduction regardless of billing type
```

### Wallet Top-up

```
On collectPayment() with purpose = 'Wallet Top-up':
  1. Record payment in payments table
  2. wallet_after = wallet_before + amount
  3. UPDATE patients SET wallet_balance = wallet_after
  
For other purposes (Session Fee, Other):
  1. Record payment in payments table only
  2. No wallet update
```

### Low Balance Threshold
Wallet < ₹500 is considered "low balance" and shown in red.

---

## 12. Session Scheduling — Recurring Logic

When adding a session, Director selects frequency:

| Option | What it creates |
|---|---|
| **One-time** | Single session row |
| **Daily** | One row per Mon–Fri between start and end date |
| **3× Week** | One row per Monday, Wednesday, Friday |
| **Biweekly** | One row every 14 days from start date |
| **Monthly** | One row on same date each month |

**All recurring sessions share a `recurring_series_id`** — useful for future bulk edit/cancel feature.

Safety cap: Maximum 200 sessions created in one batch.

**Function:** `buildRecurringDates(startDate, endDate, pattern)` in `utils.js`

---

## 13. UHID Generation Logic

```
1. Get clinic name from clinics table
   e.g. "Little Seeds"
   
2. Generate prefix: first letter of each word, max 4 chars
   "Little Seeds" → "LS"
   "Sunshine Therapy Centre" → "STC"
   
3. Find highest existing UHID number for this clinic
   Query: SELECT uhid FROM patients WHERE uhid LIKE 'LS-%'
   Parse number from end: LS-007 → 7
   
4. Increment: 7 + 1 = 8
   Format: LS-008 (zero-padded to 3 digits)
   
5. If query fails → fallback: LS-[timestamp]
```

**Function:** `generateNextUHID()` in `api-patients.js`, uses `makeUHIDPrefix()` from `utils.js`

---

## 14. DPDP Compliance — Patient Delete

India's **Digital Personal Data Protection Act** requires that patient data be deletable on request.

**What happens when Director taps "Delete Patient (DPDP)":**

```
1. Confirmation dialog shown:
   "⚠️ PERMANENTLY DELETE Aarav Sharma?
   This will delete ALL their sessions, payments, and clinical notes.
   This CANNOT be undone."

2. If confirmed → deletePatient(id) in api-patients.js:
   a. DELETE FROM clinical_notes WHERE patient_id = id
   b. DELETE FROM payments WHERE patient_id = id  
   c. DELETE FROM sessions WHERE patient_id = id
   d. DELETE FROM patients WHERE id = id
   
3. Drawer closes
4. Patient list refreshes
5. Toast: "Aarav Sharma and all related data permanently deleted"
```

**Only Director role can delete patients.**

---

## 15. Authentication & Role System

### Login Flow
```
User opens index.html
→ Enters email + password
→ Supabase auth.signInWithPassword()
→ On success: check staff table for auth_user_id match
→ Get profile.role
→ Redirect based on role:
    Director  → director.html
    Reception → reception.html
    Therapist → therapist.html (future)
```

### Page Protection
Each page calls `requireRole()` on load:
```javascript
// director.html
this.profile = await requireRole(['Director']);

// reception.html  
this.profile = await requireRole(['Reception', 'Director']);
// (Director can also access reception if needed)
```

If role doesn't match → immediately redirected to correct home page.

### Inactivity Logout
After 30 minutes of no touch/click/scroll activity → automatic logout.
Reset timer on: click, touchstart, keydown, scroll.

### Staff Profile Caching
Staff profile is cached for 5 minutes. This means role checks are fast after the first load — no DB hit every time.

---

## 16. Caching Strategy

```
Data Type           | Cache Duration | Cache Key Pattern
──────────────────────────────────────────────────────
Sessions for date   | 60 seconds     | sessions::YYYY-MM-DD
Staff list          | 5 minutes      | staff::clinic_id
Master rates        | 10 minutes     | master_rates::clinic_id
Staff profile       | 5 minutes      | staff_profile::user_id
Clinic name         | 1 hour         | clinic_name::clinic_id
```

### Cache Invalidation
After any write operation (create/update/delete), the relevant cache key is cleared:
```javascript
cacheClear('sessions::2024-02-15');  // After session update
cacheClear('patients::clinic_id');   // After patient create/update
cacheClear('staff::clinic_id');      // After staff update
```

Cache is stored in **memory (RAM)** only — cleared on page refresh. This keeps things simple and avoids stale data issues.

---

## 17. Deployment Steps

### Prerequisites
- A Supabase project with all tables created
- A web hosting service (Netlify, Vercel, GitHub Pages, or any static host)
- Your Supabase project URL and anon key

### Step 1 — Host the Files
Upload the entire folder structure to your hosting:
```
director.html
reception.html
js/ (entire folder with all 11 .js files)
```

### Step 2 — Configure Supabase Credentials
Open `director.html` in a browser. Open browser console (F12) and run:
```javascript
localStorage.setItem('clinic_sb_url', 'https://YOUR-PROJECT.supabase.co')
localStorage.setItem('clinic_sb_anon', 'YOUR-ANON-KEY')
```
This is done once per device. The credentials persist in localStorage.

### Step 3 — Set Up Supabase Auth
In Supabase dashboard:
1. Go to Authentication → Users
2. Create user accounts for each staff member
3. In your `staff` table, make sure `auth_user_id` matches the UUID from Authentication

### Step 4 — Seed Master Rates
In Supabase table editor, add rows to `master_rates`:
```
rate_code: PT-STD | therapy_name: Physiotherapy | std_price: 600 | duration: 60
rate_code: OT-STD | therapy_name: Occupational Therapy | std_price: 600 | duration: 60
rate_code: ST-STD | therapy_name: Speech Therapy | std_price: 500 | duration: 45
```

### Step 5 — Test Login
1. Open `index.html` (your existing login page)
2. Log in with a Director account
3. Should redirect to `director.html`
4. Check browser console for any errors

### Step 6 — PWA Setup (Optional but Recommended)
See Section 18 below.

---

## 18. PWA Setup

To make the app installable on mobile (Add to Home Screen):

### Create `manifest.json` in root folder:
```json
{
  "name": "Little Seeds",
  "short_name": "Little Seeds",
  "start_url": "/director.html",
  "display": "standalone",
  "background_color": "#0f766e",
  "theme_color": "#0f766e",
  "icons": [
    {
      "src": "icon-192.png",
      "sizes": "192x192",
      "type": "image/png"
    },
    {
      "src": "icon-512.png",
      "sizes": "512x512",
      "type": "image/png"
    }
  ]
}
```

### Add to both HTML files (inside `<head>`):
```html
<link rel="manifest" href="manifest.json">
<link rel="apple-touch-icon" href="icon-192.png">
```

### On iPhone:
Open in Safari → Share → Add to Home Screen

### On Android:
Open in Chrome → Menu → Add to Home Screen

---

## 19. How to Add a New Feature

### Adding a new field to patient form

1. Add column to `patients` table in Supabase
2. Add input in `addPatientForm` object in `director.js` and `reception.js`
3. Add the HTML input in the Add Patient modal in `director.html` and `reception.html`
4. Add the field to the `payload` in `createPatient()` in `api-patients.js`
5. Done — 4 places, all logical, no duplication

### Adding a new API function

1. Decide which file it belongs to (patients / sessions / payments / stats)
2. Write the function in that file
3. Add `window.functionName = functionName;` at bottom of file
4. Call it from `director.js` or `reception.js`
5. Never write it in more than one file

### Adding a new report

1. Write the DB query in `api-stats.js`
2. Add state variables in `director.js`
3. Add the UI in the Reports tab section of `director.html`
4. Call the function in `loadReports()` in `director.js`

### Adding a new tab to Director page

1. Add a button in the bottom nav bar in `director.html`
2. Add a `x-show="activeTab === 'newtab'"` section in the content area
3. Add a case in `switchTab()` in `director.js`
4. Add the state variables and functions in `director.js`

---

## 20. Common Fixes & Troubleshooting

### "Client not ready" error
**Cause:** Supabase credentials missing in localStorage  
**Fix:** Run in console:
```javascript
localStorage.setItem('clinic_sb_url', 'https://xxx.supabase.co')
localStorage.setItem('clinic_sb_anon', 'your-key')
```

### "No staff profile found" — redirected to login
**Cause:** User exists in Supabase Auth but `auth_user_id` not set in `staff` table  
**Fix:** In Supabase → staff table → set `auth_user_id` = the UUID from Authentication → Users

### Sessions not loading
**Check:**
1. Browser console for errors
2. `clinic_id` on sessions matches logged-in user's `clinic_id`
3. Supabase Row Level Security (RLS) — if enabled, policies must allow SELECT

### UHID generating wrong prefix
**Fix:** Check `clinics` table — make sure `clinic_name` field is filled (not just `name`). The code reads `clinic_name` first, falls back to `name`.

### Wallet not deducting after marking Present
**Check:** Patient's `billing_type` in the database. Must be exactly `Prepaid` (capital P). If it's `prepaid` or `PREPAID`, the comparison fails.

### Reports showing zero
**Check:** Date range. `getFinancialSummary()` uses `from` and `to` dates from the selected range. Make sure payments in DB have `date` field filled (not just `created_at`).

### Drawer not closing on back button (Android)
This is a known mobile browser behavior. Future fix: use `history.pushState()` and listen to `popstate` event to close drawer.

---

## 21. Rules — What Never to Do

These rules keep the codebase from becoming the mess it was before.

### ❌ NEVER duplicate a function
If `formatCurrency` is in `utils.js`, do not write it again anywhere else. Import it — it's globally available via `window.formatCurrency`.

### ❌ NEVER put logic inside HTML `<script>` tags
All JavaScript goes in `.js` files. HTML files contain only HTML + Alpine.js bindings (`x-data`, `x-show`, `@click`, etc.)

### ❌ NEVER put DB calls in `director.js` or `reception.js`
These files only call API functions. DB queries belong in `api-*.js` files only.

### ❌ NEVER put helper functions in API files
`api-sessions.js` calls `todayISO()` from `utils.js`. It does not define `todayISO()`.

### ❌ NEVER copy the drawer HTML to another section
The patient drawer is written once per page. If you need it to open from a different place, call `openDrawer(patient)` — don't copy the HTML.

### ❌ NEVER write `window.X = X` twice for the same function
Each file has one block at the bottom with all its exports. Once. Not twice.

### ❌ NEVER hardcode session rates
Always read from `master_rates` table. The rate logic order is: `custom_override` → `assigned_rate_code` → `std_price`. Never write `if therapy === 'PT' then 600`.

### ❌ NEVER delete patient data without going through `deletePatient()`
That function ensures all related records (sessions, payments, notes) are deleted too for DPDP compliance.

---

## Quick Reference Card

```
Need to fix a date format?       → utils.js (formatDate)
Need to fix wallet color?        → utils.js (getWalletColor)
Need to fix a DB query?          → api-*.js (relevant file)
Need to fix drawer behaviour?    → drawer.js
Need to fix what happens on tap? → director.js or reception.js
Need to fix page layout/HTML?    → director.html or reception.html
Need to fix login/auth?          → auth.js
Need to fix DB connection?       → supabase.js
Need to fix cache TTL?           → the api-*.js file that sets it
```

---

*End of Documentation — Little Seeds Clinic App v1.0*
