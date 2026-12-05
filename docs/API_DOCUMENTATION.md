# API Specification & Reference

Base API Route: `/api/v1`

## 1. Authentication Endpoints

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/v1/auth/login` | Authenticate platform or school user | Public |
| `POST` | `/api/v1/auth/refresh` | Rotate refresh token and get new access token | Cookie/Body |
| `POST` | `/api/v1/auth/logout` | Revoke refresh token and clear cookies | Authenticated |
| `GET` | `/api/v1/auth/me` | Fetch authenticated session profile & permissions | Authenticated |
| `POST` | `/api/v1/auth/forgot-password` | Request password reset token | Public |
| `POST` | `/api/v1/auth/reset-password` | Reset password using valid token | Public |

## 2. Super Admin Dashboard Endpoints

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/v1/super-admin/dashboard` | Aggregated KPI stats (Schools, Revenue, MRR, Users) | SUPER_ADMIN |
| `GET` | `/api/v1/super-admin/dashboard/revenue` | Monthly revenue breakdown chart data | SUPER_ADMIN |
| `GET` | `/api/v1/super-admin/dashboard/school-growth`| Monthly school registration growth | SUPER_ADMIN |

## 3. School Management Endpoints

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/v1/super-admin/schools` | List schools with search, filter, pagination | SUPER_ADMIN |
| `POST` | `/api/v1/super-admin/schools` | Provision school transactionally (School, Profile, Admin, Sub) | SUPER_ADMIN |
| `GET` | `/api/v1/super-admin/schools/:id` | Get full details of a specific school | SUPER_ADMIN |
| `PATCH`| `/api/v1/super-admin/schools/:id` | Update school details | SUPER_ADMIN |
| `PATCH`| `/api/v1/super-admin/schools/:id/status`| Activate, suspend, or deactivate school | SUPER_ADMIN |
| `POST` | `/api/v1/super-admin/schools/:id/invitations`| Re-send activation invite to school admin | SUPER_ADMIN |

## 4. Subscriptions & Plans Endpoints

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/v1/super-admin/plans` | List all subscription plans | SUPER_ADMIN |
| `POST` | `/api/v1/super-admin/plans` | Create a new subscription plan tier | SUPER_ADMIN |
| `PATCH`| `/api/v1/super-admin/plans/:id` | Update plan pricing, quotas, features | SUPER_ADMIN |
| `GET` | `/api/v1/super-admin/subscriptions` | List all active/expired school subscriptions | SUPER_ADMIN |
| `POST` | `/api/v1/super-admin/subscriptions/:id/renew`| Renew or extend subscription | SUPER_ADMIN |

## 5. Payments & Invoices Endpoints

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/v1/super-admin/payments` | List payment transactions | SUPER_ADMIN |
| `POST` | `/api/v1/super-admin/payments/create-order`| Create Razorpay payment order | SUPER_ADMIN |
| `POST` | `/api/v1/super-admin/payments/verify` | Verify payment signature and mark completed | SUPER_ADMIN |
| `GET` | `/api/v1/super-admin/payments/invoices` | List generated invoices | SUPER_ADMIN |

## 6. Modules & Features Endpoints

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/v1/super-admin/features` | List global platform features | SUPER_ADMIN |
| `POST` | `/api/v1/super-admin/features` | Register a new platform feature | SUPER_ADMIN |
| `POST` | `/api/v1/super-admin/features/override` | Assign feature override to a specific school | SUPER_ADMIN |

## 7. Platform Users, Notifications & Audit Logs

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/v1/super-admin/users` | List platform staff users | SUPER_ADMIN |
| `POST` | `/api/v1/super-admin/users` | Create/invite platform staff user | SUPER_ADMIN |
| `GET` | `/api/v1/super-admin/notifications`| List platform notifications & announcements | SUPER_ADMIN |
| `POST` | `/api/v1/super-admin/notifications`| Broadcast announcement to target schools | SUPER_ADMIN |
| `GET` | `/api/v1/super-admin/audit-logs` | Retrieve append-only audit activity log | SUPER_ADMIN |
