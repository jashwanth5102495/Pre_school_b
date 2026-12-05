# Multi-Tenant School Management SaaS – Complete 5-Portal Architecture & Implementation Guide

## 1. Overview & System Hierarchy

The Multi-Tenant School Management SaaS platform supports five distinct role-based portals operated on a single centralized PostgreSQL database and Express backend, protected by strict tenant discriminator isolation (`schoolId` / `tenantId`):

```mermaid
flowchart TD
    CentralAuth["Centralized JWT Auth (/api/v1/auth/login)"]
    
    CentralAuth -->|userType: PLATFORM| SA["1. Super Admin Portal\n(/dashboard, /schools, /subscriptions)"]
    CentralAuth -->|role: SCHOOL_ADMIN| ScA["2. School Admin Portal\n(/school-admin/dashboard, /students, /staff, /fees)"]
    CentralAuth -->|role: HEAD_MASTER| HM["3. Head Master Portal\n(/head-master/dashboard, /leaves, /allocations, /timetable)"]
    CentralAuth -->|role: OFFICE_ADMIN| OA["4. Office Admin Portal\n(/office-admin/dashboard, /admissions, /fees, /certificates)"]
    CentralAuth -->|role: TEACHER| TP["5. Teacher Portal\n(/teacher/dashboard, /attendance, /marks, /homework)"]

    ScA -.->|Institutional Supervision| HM
    ScA -.->|Institutional Supervision| OA
    HM -.->|Academic Moderation| TP
```

---

## 2. Role-Based Access Control (RBAC) Matrix

| Portal Entity / Operation | Super Admin | School Admin | Head Master | Office Admin | Teacher |
|---|:---:|:---:|:---:|:---:|:---:|
| **Platform Provisioning & Schools Management** | ✅ Full | ❌ | ❌ | ❌ | ❌ |
| **Global Subscriptions, Plans & Invoices** | ✅ Full | ❌ | ❌ | ❌ | ❌ |
| **School Operational Dashboard** | ❌ | ✅ Full | ❌ | ❌ | ❌ |
| **Student Roster & Profiles** | ❌ | ✅ Full | ✅ View | ✅ View/Enroll | ✅ Assigned |
| **Staff & Faculty Onboarding** | ❌ | ✅ Full | ✅ View | ❌ | ❌ |
| **Academic Structure (Classes & Sections)** | ❌ | ✅ Full | ✅ Full | ❌ | ❌ |
| **Teacher Allocation & Class Teacher Designation** | ❌ | ✅ Full | ✅ Full | ❌ | ❌ |
| **Timetable Scheduling & Conflict Detection** | ❌ | ✅ View | ✅ Full | ❌ | ✅ View My |
| **Teacher Leave Application** | ❌ | ❌ | ❌ | ❌ | ✅ Apply |
| **Teacher Leave Review & Proxy Assignment** | ❌ | ✅ Full | ✅ Full | ❌ | ❌ |
| **Daily Classroom Attendance Marking** | ❌ | ✅ Overview | ✅ Overview | ❌ | ✅ Mark Assigned |
| **Student Marks & Gradebook Entry** | ❌ | ✅ Overview | ✅ Moderate | ❌ | ✅ Entry Assigned |
| **Marks Review, Curve Moderation & Publication**| ❌ | ✅ Full | ✅ Full | ❌ | ❌ |
| **Admissions Workflow & Application Intake** | ❌ | ✅ View | ❌ | ✅ Full | ❌ |
| **Fee Structure Creation & Maintenance** | ❌ | ✅ View | ❌ | ✅ Full | ❌ |
| **Fee Counter Collection & Receipt Generation** | ❌ | ✅ View | ❌ | ✅ Full | ❌ |
| **Student Documents Verification** | ❌ | ✅ View | ❌ | ✅ Full | ❌ |
| **Official Certificates (Bonafide, TC, Conduct)** | ❌ | ✅ View | ❌ | ✅ Full | ❌ |
| **Classroom Homework & Assignments** | ❌ | ❌ | ❌ | ❌ | ✅ Full |

---

## 3. Dedicated API Endpoints

### 1. Centralized Authentication (`/api/v1/auth`)
- `POST /login` – Multi-role single login endpoint. Inspects `userType` and `role`, issuing JWT access & refresh tokens with tenant discriminator (`schoolId`).
- `POST /refresh-token` – Refresh token rotation with family reuse detection.
- `POST /logout` – Revokes token family.

### 2. Super Admin Portal (`/api/v1/super-admin`)
- `/dashboard/metrics` – Total schools, subscriptions, MRR, student strength, revenue charts.
- `/schools` – CRUD schools, onboarding wizard, status toggle (ACTIVE, SUSPENDED, ARCHIVED).
- `/plans` – Pricing tiers, feature definitions, limits.
- `/payments` – Subscription transactions and invoices.

### 3. School Admin Portal (`/api/v1/school/admin`)
- `GET /dashboard` – Comprehensive school statistics, attendance %, fee collection, recent admissions.
- `GET /students` – Student directory with pagination and filters.
- `POST /students` – Enroll student directly.
- `GET /students/:id` – Student profile with marks, attendances, fees, documents.
- `PUT /students/:id` – Update student profile.
- `GET /staff` – Faculty and staff directory.
- `POST /staff` – Create new school user / faculty profile.
- `GET /classes` – Classes and sections overview with capacity.
- `GET /fees/overview` – Fee collections, structures, recent receipts.
- `GET /attendance/overview` – Day-by-day attendance breakdown.
- `GET /profile` & `PUT /profile` – Institutional metadata and working days.

### 4. Head Master Portal (`/api/v1/school/head-master`)
- `GET /dashboard` – Academic supervision dashboard.
- `GET /leaves` – Teacher leave requests.
- `PUT /leaves/:id` – Approve/reject leave, assign proxy teacher, auto-update leave balance.
- `GET /classes` – Classes and sections list.
- `POST /classes` & `POST /sections` – Create new class and sections.
- `GET /allocations` & `POST /allocations` & `DELETE /allocations/:id` – Teacher subject and section allocation.
- `GET /timetable` – Timetable grid.
- `POST /timetable` – Schedule period with **automatic collision detection** (detects teacher clash, section clash, or room clash).
- `DELETE /timetable/:id` – Delete timetable period.
- `GET /attendance` – Class-by-class attendance supervision and missing log tracker.
- `GET /marks-review` & `GET /marks-review/:id` – Review submitted examination score sheets.
- `PUT /marks-review/:id` – Moderate and publish marks, or reject for teacher revision.

### 5. Office Admin Portal (`/api/v1/school/office`)
- `GET /dashboard` – Office metrics: admissions pipeline, collections, defaulters, pending documents.
- `GET /admissions` & `POST /admissions` – Intake pipeline.
- `PUT /admissions/:id/status` – Approve or reject candidate application.
- `POST /admissions/:id/enroll` – Officially enroll approved candidate onto roster, generate student code, attach fee structures.
- `GET /fees/structures` & `POST /fees/structures` – Define tuition, lab, library, sports fee amounts.
- `GET /fees/students` – Student fee ledger with balance, status, and defaulters filter.
- `POST /fees/collect` – Record fee payment, update balance, generate unique receipt `REC-YYYY-XXXX`.
- `GET /fees/receipts/:receiptNumber` – Retrieve printable receipt with cashier details.
- `GET /documents` & `POST /documents` & `PUT /documents/:id/verify` – Manage and verify certificates/ID proofs.
- `GET /certificates` & `POST /certificates` – Issue authenticated Bonafide, Study, and Transfer certificates.

### 6. Teacher Portal (`/api/v1/school/teacher`)
- `GET /dashboard` – Teacher workspace, today's timetable, pending marks reviews, active homework.
- `GET /assigned` – Classes, sections, and subjects assigned to this teacher.
- `GET /attendance/session` – Daily attendance roster for class & section.
- `POST /attendance/mark` – Save daily student attendance (Present, Absent, Late, Half-Day).
- `GET /marks/exam-subjects` – Examination subjects matching teacher's teaching load.
- `GET /marks/sheet/:examSubjectId` – Student grading roster with automatic letter grades (A+, A, B, etc.).
- `POST /marks/save` – Save draft marks or submit for Head Master moderation.
- `GET /timetable` – Weekly schedule for the logged-in teacher.
- `GET /homework` & `POST /homework` – Assign problem sets and deadlines.
- `GET /leaves` & `POST /leaves` – View leave quota and submit leave applications.

---

## 4. Test Credentials

| Portal Role | Email | Password | Primary Redirection |
|---|---|---|---|
| **Super Admin** | `superadmin@edusaas.com` | `SuperAdmin@2026!` | `/dashboard` |
| **School Admin** | `admin@oakridge.example.edu` | `OakridgeAdmin@2026!` | `/school-admin/dashboard` |
| **Head Master** | `headmaster@oakridge.example.edu` | `HeadMaster@2026!` | `/head-master/dashboard` |
| **Office Admin** | `office@oakridge.example.edu` | `OfficeAdmin@2026!` | `/office-admin/dashboard` |
| **Teacher** | `teacher.math@oakridge.example.edu` | `Teacher@2026!` | `/teacher/dashboard` |
