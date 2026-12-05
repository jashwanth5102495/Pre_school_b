# Multi-Tenant SaaS Architecture Documentation

## 1. High-Level Architecture

The School Management SaaS Platform is an enterprise-grade multi-tenant platform designed to onboard thousands of educational institutions. Each institution gets a completely isolated operational environment while operating on a shared, cost-effective infrastructure.

### The 5 Portals

1. **Super Admin**: Company-level administration. Manages schools, subscriptions, plans, payments, platform users, feature flags, global notifications, and audit logs.
2. **School Admin**: School-level administration. Manages staff, students, fee structures, academic terms, and school settings.
3. **Head Master**: Academic leadership. Oversees curriculum, teacher timetables, student academic performance, exams, and attendance analytics.
4. **Office Admin**: Administrative & back-office operations. Manages fee collection, admissions, inventory, transport, and daily operations.
5. **Teacher**: Classroom and grading operations. Manages class attendance, gradebooks, assignments, and parent communications.

---

## 2. Multi-Tenancy Strategy

### Architectural Model: Shared Database, Shared Schema with Tenant Discriminator

- Every school data table contains `schoolId` as foreign key referencing the `schools` table.
- Composite indexes and unique constraints are defined over `(schoolId, <natural_key>)`. For example:
  - `(schoolId, email)` on `school_users`
  - `(schoolId, studentCode)` on `students`
  - `(schoolId, teacherCode)` on `teachers`
  - `(schoolId, code)` on `classes`

### Request Tenant Isolation Flow

```
HTTP Request
     │
     ▼
[Helmet & CORS Security]
     │
     ▼
[Rate Limiting (express-rate-limit)]
     │
     ▼
[JWT Authentication Middleware]
  - Verifies signed JWT access token
  - Extracts actor: Platform User or School User
     │
     ▼
[Tenant Context Middleware]
  - For School Users: Extracts schoolId from verified JWT
  - Validates school status in DB (must be ACTIVE or TRIAL)
  - Injects `req.tenantId = user.schoolId` into request context
  - For Super Admin: `req.tenantId = null` (Global Platform Context)
     │
     ▼
[Role-Based Access Control (RBAC)]
  - Checks required permissions against user role
     │
     ▼
[Controller / Service / Repository Layer]
  - All DB queries enforce `WHERE schoolId = req.tenantId`
  - Super Admin routes use dedicated platform controllers
```

---

## 3. Security Architecture

1. **Authentication**:
   - Access tokens: Short-lived (15 minutes), signed with `JWT_ACCESS_SECRET`.
   - Refresh tokens: Long-lived (7 days), hashed with SHA-256 before storing in database (`refresh_tokens` table), issued in HttpOnly cookies with token rotation and reuse detection.
2. **Password Security**:
   - Passwords hashed using `bcrypt` (salt rounds = 12). Plaintext passwords are never stored or logged.
3. **Auditing**:
   - Append-only `audit_logs` table tracking every critical mutation (School creation, plan updates, status changes, manual overrides).
4. **Subscription Limits Enforcement**:
   - Resource creation (Students, Teachers, Classes) validates against the active subscription tier limits in atomic transactions before record creation.
