# LoanAward Verify — Dual-Validation Loan Award Letter System

A full-stack **Loan Award Letter Data Capture & Validation System** built with **NestJS, Prisma, PostgreSQL, and React (Vite)**.

### How It Works
1. **Admin (`SUPER_ADMIN`)** creates staff accounts (`DATA_ENTRY_CLERK`, `VALIDATOR`, `FINAL_VALIDATOR`) and uploads scanned Loan Award Letters (image or PDF).
2. **Data Entry Clerk (`DATA_ENTRY_CLERK`)** opens an uploaded letter (placeholders on the **left**, scanned award letter on the **right**), keys in **Borrower Full Name**, **Vendor**, **Award Date**, and **Total Amount**, and submits.
3. **Validator (`VALIDATOR`)** opens the letter blindly (empty placeholders on the **left**, scanned letter on the **right**), types what appears in the image, and clicks **Validate & Match**:
   - **Case-insensitive exact match:** Uppercase/lowercase differences still match cleanly (`"Alice Mwangi"` == `"ALICE MWANGI"`).
   - **All 4 match:** Each placeholder marks with a **Blue Tick (`✓ Match`)** and status locks to **`VALIDATED`** — **does not go to the 3rd validator**.
   - **Any mismatch:** Matching fields mark **Blue Tick (`✓`)**, mismatched fields mark **Red X (`✗`)**, and the letter escalates to the **3rd & Final Validator**.
4. **3rd & Final Validator (`FINAL_VALIDATOR`)** inspects mismatched fields side-by-side against the scanned letter on the right and makes the final **Approve & Lock** or **Reject** decision.

---

## UN Sustainable Development Goals (SDGs) Alignment

- **SDG 4 — Quality Education (Targets 4.1 & 4.b):** Safeguards accurate, fraud-free processing of student and institutional loan award letters so funding reaches eligible learners without administrative delays or disbursement errors.
- **SDG 8 — Decent Work & Economic Growth & SDG 9 — Industry, Innovation, and Infrastructure:** Replaces manual spreadsheet reconciliation with automated double-blind verification across credit operations.
- **SDG 16 — Peace, Justice, and Strong Institutions (Target 16.6):** Enforces separation of duties, Super Admin provisioning, and an immutable validation audit log.

---

## Demo Credentials (Seeded)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Super Admin** | `superadmin@loanaward.dev` | `password123` |
| **Data Entry Clerk (Step 1)** | `clerk@loanaward.dev` | `password123` |
| **Validator (Step 2 Match)** | `validator@loanaward.dev` | `password123` |
| **3rd & Final Validator (Step 3)** | `finalvalidator@loanaward.dev` | `password123` |

---

## Local Setup & Tests

```bash
# 1. Database (port 5434)
docker run -d --name loan-award-postgres --restart unless-stopped \
  -e POSTGRES_USER=loan_user -e POSTGRES_PASSWORD=loan_password \
  -e POSTGRES_DB=loan_award_db -p 5434:5432 postgres:16-alpine

# 2. Backend API
cd api && cp .env.example .env && npm install
npx prisma generate && npx prisma migrate deploy && npx prisma db seed
npm run start:dev

# 3. Frontend Client
cd client && cp .env.example .env && npm install
npm run dev

# 4. Run Tests
cd api && npm test && npm run test:e2e
cd client && npm test
```
