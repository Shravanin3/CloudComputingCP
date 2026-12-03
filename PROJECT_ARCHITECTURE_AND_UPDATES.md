# MSME FinTech SaaS Platform — Cloud Services & Project Updates

> **Live AWS Frontend (CloudFront):** https://d1anr1a4ph1ttf.cloudfront.net  
> **Live AWS Backend (ECS Express Mode):** https://ms-348ef7b075394516915c2d97f3cc8cb3.ecs.ap-south-1.on.aws  
> **Demo Credentials:** `ramesh@ganeshkirana.com` / `password123`

---

## 1. Cloud & Infrastructure Services Used

### Primary AWS Production Architecture (`ap-south-1` — Mumbai)

| Layer | AWS Service | Resource / Identifier | Role & Cloud Computing Concept |
| :--- | :--- | :--- | :--- |
| **Frontend Hosting** | **Amazon S3** | `msme-fintech-web-331315010249` | **Object Storage / Static Hosting** — Stores the compiled Expo Web production bundle (`mobile/dist`). Public access is blocked; only CloudFront can read objects via Origin Access Control (OAC). |
| **Edge CDN & TLS** | **Amazon CloudFront** | `EI3ABMJJKYLO1` (`d1anr1a4ph1ttf.cloudfront.net`) | **Global CDN & HTTPS Termination** — Serves the frontend globally over HTTPS, caches static assets, sets `index.html` as default root object, and rewrites `403/404` responses to `/index.html` for SPA routing. |
| **Container Registry** | **Amazon ECR** | `331315010249.dkr.ecr.ap-south-1.amazonaws.com/msme-fintech-backend` | **Private Container Registry** — Stores versioned multi-stage Docker images built from `backend/Dockerfile`. |
| **Backend Compute** | **Amazon ECS Express Mode** | `msme-fintech-api` (`ms-348ef7b075394516915c2d97f3cc8cb3.ecs.ap-south-1.on.aws`) | **Serverless Container PaaS** — Runs the Node.js + Express + Prisma container on Fargate on port `5000` with an Application Load Balancer, auto scaling, and `/health` liveness checks. |
| **Managed Database** | **Amazon RDS (PostgreSQL)** | `msme-fintech-db.cdug4wsysb60.ap-south-1.rds.amazonaws.com` (`msmedb`) | **DBaaS & Pool-Model Multi-Tenancy** — Single-AZ PostgreSQL instance storing all shop data, isolated per tenant via PostgreSQL Row-Level Security (`SET LOCAL app.current_tenant`). |
| **Networking & Firewall** | **Amazon VPC & Security Groups** | `msme-rds-sg` (`sg-0b2b0223f8b6270be`) | **Network Isolation** — Controls inbound TCP port `5432` access to the RDS database. |
| **Identity & Access** | **AWS IAM** | `github-ecr-pusher`, `ecsTaskExecutionRole` | **Least-Privilege Access** — Scopes GitHub Actions to ECR push (`AmazonEC2ContainerRegistryPowerUser`) and grants ECS permission to pull ECR images and publish logs. |
| **Observability** | **Amazon CloudWatch** | ECS Express Service Logs | **Logging & Monitoring** — Captures backend stdout/stderr logs, database connection status, and container health metrics. |
| **CI/CD Automation** | **GitHub Actions** | `.github/workflows/aws-ecr.yml` | **Automated Build & Push** — On push to `member1-frontend`, builds `backend/Dockerfile` and pushes `:latest` and commit SHA tags to Amazon ECR. |

### Alternative / Earlier Cloud & Local Services

| Service | Purpose |
| :--- | :--- |
| **Render** (`cloudcomputingcp.onrender.com`, `cloudcomputingcp-1.onrender.com`) | Alternative PaaS/Static hosting setup (`render.yaml`) used for initial cloud deployment without credit card requirements. |
| **Neon PostgreSQL** | Serverless cloud PostgreSQL database used during development and Render deployment. |
| **Docker Compose** (`docker-compose.yml`) | Local PostgreSQL 15 container (`msme-postgres`) for offline local database development. |

---

## 2. End-to-End Architecture & Request Flow

```mermaid
flowchart TD
    Dev["Developer Push (member1-frontend)"] --> GHA["GitHub Actions (.github/workflows/aws-ecr.yml)"]
    GHA --> ECR["Amazon ECR (msme-fintech-backend)"]
    ECR --> ECS["Amazon ECS Express Mode (Port 5000, /health)"]

    User["User Browser / Mobile"] -- "HTTPS (UI)" --> CF["Amazon CloudFront"]
    CF -- "OAC" --> S3["Amazon S3 (mobile/dist)"]
    User -- "HTTPS REST API + JWT" --> ECS
    ECS -- "ACID Tx + SET LOCAL app.current_tenant" --> RDS[("Amazon RDS PostgreSQL (msmedb)")]
```

1. **Frontend Delivery:** User opens `https://d1anr1a4ph1ttf.cloudfront.net`. CloudFront fetches `index.html` and bundled JS/assets from the private S3 bucket via OAC.
2. **Authentication:** Login (`POST /api/v1/auth/login`) hits the ECS Express Mode HTTPS endpoint. The backend verifies credentials (`bcryptjs`) against RDS and issues a signed **JWT** containing `userId`, `tenantId`, and `role`.
3. **Tenant-Isolated Operations:** Every API request carries `Authorization: Bearer <token>`. The backend extracts `tenantId` and runs operations inside `withTenantContext()` (`backend/src/config/database.ts`), which opens an ACID Prisma transaction and executes `SET LOCAL app.current_tenant = '<tenantId>'` so PostgreSQL RLS isolates each shop's data.

---

## 3. Chronological Summary of Project Updates

### Feature & Application Updates
- **`7d6c056` — Complete Backend Integration & Live Data Flow:** Connected all mobile screens (Auth, Dashboard, POS, Inventory, Customers, Suppliers, Expenses, Reports) to live REST APIs with JWT storage (`expo-secure-store`).
- **`c66e7ba` — Modern FinTech UI & Interactive Charts:** Upgraded the UI and added interactive financial charts across screens connected to PostgreSQL.
- **`6a96627` — Mobile Store & Cross-Platform Fixes:** Fixed mock store data persistence, web `Alert` handling, and edit screen UI refreshes.
- **`829602b` — POS Checkout, Financial Graphs & Backend Stability:**
  - **POS:** Added Cash received & change-to-return calculation, dynamic Shop UPI QR code + customer UPI ID / UTR reference storage, and *Udhaar* (credit) ledger with inline customer creation.
  - **Analytics:** Added Bezier sales trend charts, 4-pillar financial bar charts, payment breakdown pie charts, and health progress rings.
  - **Backend Optimization:** Batched product queries during checkout, used nested `saleItem` creation in a single transaction, and increased Prisma transaction timeout to 30s.

### Cloud, Database & Deployment Updates
- **Database Resilience (`backend/.env`, `backend/prisma/schema.prisma`, `backend/src/server.ts`):**
  - Added `DIRECT_URL` support in `schema.prisma` (`directUrl = env("DIRECT_URL")`) and startup connection retry logic (5 attempts) in `server.ts`.
- **Docker & Prisma Alpine Compatibility (`cd505f7`):**
  - Updated `backend/Dockerfile` to install `openssl` (`apk add --no-cache openssl`) in both `builder` and `runner` stages so Prisma detects OpenSSL 3.0 (`libssl.so.3`).
  - Added `binaryTargets = ["native", "linux-musl-openssl-3.0.x"]` in `backend/prisma/schema.prisma`.
  - Updated `mobile/src/services/api/apiClient.ts` to respect remote `EXPO_PUBLIC_API_BASE_URL` values on Web as well as Mobile and increased Axios timeout to `60000` ms.
- **Render & Expo Web Build Support (`892a571`):**
  - Added `build:web` (`expo export --platform web`) to `mobile/package.json` and created `render.yaml` for Render Docker + Static Site deployment.
- **AWS CI/CD & Production Deployment (`c0fd4bf` + AWS Console Setup):**
  - Created `.github/workflows/aws-ecr.yml` to build and push the backend Docker image to Amazon ECR (`msme-fintech-backend`).
  - Provisioned **Amazon RDS PostgreSQL** (`msme-fintech-db`), pushed Prisma schema (`npx prisma db push`), and seeded demo data (`npm run seed`).
  - Deployed backend container to **Amazon ECS Express Mode** (`ms-348ef7b075394516915c2d97f3cc8cb3.ecs.ap-south-1.on.aws`).
  - Built `mobile/dist` pointing to the ECS Express URL, uploaded to **Amazon S3**, and published via **Amazon CloudFront** (`d1anr1a4ph1ttf.cloudfront.net`).
- **Mobile SDK & Local Tooling Updates:**
  - Upgraded `mobile/package.json` to **Expo SDK 58** (`expo@^58.0.0`, `react-native@0.88.1`) for Expo Go compatibility.
  - Added `mobile/connect_usb.bat` (ADB reverse port forwarding for `5000` and `8081`) and increased Gradle wrapper `networkTimeout` in `mobile/android/gradle/wrapper/gradle-wrapper.properties` to `120000` ms for local Android APK builds.
