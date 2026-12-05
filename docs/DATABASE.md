# Database Schema and Design Documentation

## 1. Overview

The platform uses PostgreSQL with Prisma ORM. The schema is organized into logical functional domains:

1. **Platform Administration & Security**: `platform_users`, `roles`, `permissions`, `role_permissions`, `refresh_tokens`, `password_reset_tokens`.
2. **Tenancy & Schools**: `schools`, `school_profiles`, `school_users`, `school_invitations`.
3. **Subscriptions & Monetization**: `subscription_plans`, `subscriptions`, `feature_definitions`, `subscription_features`, `school_feature_overrides`.
4. **Billing & Invoicing**: `payments`, `invoices`.
5. **Platform Operations**: `notifications`, `audit_logs`.
6. **School Core Resources (Tenant Partitioned)**: `academic_years`, `classes`, `sections`, `students`, `teachers`.

---

## 2. Entity Relationship Summary

- **`schools` (1) ──── (1) `school_profiles`**: 1-to-1 relationship storing geographic and contact metadata.
- **`schools` (1) ──── (1) `subscriptions`**: 1-to-1 relationship storing the active plan, status, and custom quota overrides.
- **`subscription_plans` (1) ──── (N) `subscriptions`**: 1-to-many relationship defining pricing tiers.
- **`schools` (1) ──── (N) `school_users`**: 1-to-many relationship holding user credentials partitioned by `schoolId`.
- **`schools` (1) ──── (N) `payments` & `invoices`**: Billing history per school.
- **`schools` (1) ──── (N) `students` / `teachers` / `classes`**: Tenant-scoped operational entities.

---

## 3. Data Integrity & Constraints

- **Foreign Keys**: Configured with `ON DELETE CASCADE` for school-owned operational records when a school is explicitly archived or purged.
- **Indexes**:
  - B-tree indexing on `schoolId` across all tenant-scoped tables.
  - Unique composite index on `(schoolId, email)` prevents email collisions across different schools while enabling users to belong to different schools if needed.
  - Unique composite index on `(schoolId, code)` ensures code uniqueness per school.
- **Timestamps**: All records track `createdAt` and `updatedAt` in UTC format.
