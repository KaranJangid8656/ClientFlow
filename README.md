# ClientFlow

**Client onboarding, managed from your workspace or through Claude.**

ClientFlow is a multi-tenant B2B workspace for accounting, consulting, legal and professional services teams. It centralizes client profiles, onboarding workflows, checklists, documents and tasks. Claude can operate the same records through an authenticated Model Context Protocol (MCP) endpoint.

ClientFlow contains no LLM SDK, model or AI API integration. Claude handles reasoning in the user's own Claude client. ClientFlow validates requests, enforces organization access and persists the results.

## Live demo

| Resource | Link |
| --- | --- |
| ClientFlow workspace | [Open live app](https://clientflow-tdkr.onrender.com) |
| MCP endpoint | [https://clientflow-tdkr.onrender.com/api/mcp](https://clientflow-tdkr.onrender.com/api/mcp) |
| Source | [GitHub repository](https://github.com/KaranJangid8656/ClientFlow) |

The login page offers **Sign in to demo**. This is a shared workspace with sample data. Please do not upload confidential information. The MCP URL requires a ClientFlow bearer token and will return HTTP 401 when opened without one.

## Contents

- [Product walkthrough](#product-walkthrough)
- [Architecture](#architecture)
- [Features](#features)
- [MCP tools](#mcp-tools)
- [Connect Claude](#connect-claude)
- [Local development](#local-development)
- [Deployment](#deployment)
- [Testing](#testing)
- [Security and limitations](#security-and-limitations)
- [Project structure](#project-structure)

## Product walkthrough

1. Open the [live workspace](https://clientflow-tdkr.onrender.com/login) and select **Sign in to demo**.
2. Explore Dashboard, Clients, Onboarding, Documents, Tasks and Activity.
3. In **Settings**, create an MCP access token and copy it immediately.
4. Add the public MCP endpoint to Claude as a custom connector using the token as a bearer credential.
5. Ask Claude to create a client and workflow. Open the client in ClientFlow and edit a checklist item.
6. Ask Claude to retrieve the onboarding status to confirm the change was saved.

### Demo prompt

> Using ClientFlow, create a client called ABC Technologies with email abc@example.com and business type Technology. Create a workflow called New Business Onboarding with a deadline of January 10, 2027. Add Company registration certificate, PAN card, GST registration certificate, Bank statements and Financial statements as checklist items.

If ABC Technologies already exists in the shared demo, use a different company name to avoid duplicates.

## Architecture

### System overview

```mermaid
flowchart LR
    U[Workspace user] --> UI[Next.js workspace]
    C[Claude client] -->|Streamable HTTP + bearer token| MCP[MCP endpoint]
    UI -->|Session cookie| API[Next.js API routes]
    MCP --> AUTH[Authentication and organization scope]
    API --> AUTH
    AUTH --> S[Shared domain services]
    S --> P[Prisma ORM]
    P --> DB[(PostgreSQL)]
    S --> F[Private document storage]
    F --> S3[(S3 in production)]
    F --> L[(Local private files in development)]
```

The web UI and MCP tools share server-side service functions. Organization identity comes from a verified session or bearer token. Record IDs supplied by clients are checked against that organization.

### Claude-to-dashboard flow

```mermaid
sequenceDiagram
    actor User
    participant Claude
    participant MCP as ClientFlow MCP
    participant DB as PostgreSQL
    participant UI as ClientFlow UI
    participant API as ClientFlow API
    User->>Claude: Create client and onboarding checklist
    Claude->>MCP: create_client
    MCP->>MCP: Validate token, input and organization
    MCP->>DB: Insert client and activity log
    DB-->>MCP: Client ID
    MCP-->>Claude: Created client
    Claude->>MCP: create_onboarding with checklist items
    MCP->>DB: Insert workflow and checklist
    DB-->>MCP: Saved records
    MCP-->>Claude: Workflow and checklist
    Claude-->>User: Confirm creation
    User->>UI: Open client and edit checklist
    UI->>API: Update checklist item
    API->>DB: Validate access and persist update
    DB-->>API: Saved item
    API-->>UI: Updated item
    User->>Claude: Get onboarding status
    Claude->>MCP: get_onboarding_status
    MCP->>DB: Read latest records
    MCP-->>Claude: Updated progress
```

### Data relationships

```mermaid
erDiagram
    USER ||--o{ ORGANIZATION_MEMBER : belongs_to
    ORGANIZATION ||--o{ ORGANIZATION_MEMBER : has
    USER ||--o{ SESSION : owns
    USER ||--o{ API_TOKEN : creates
    ORGANIZATION ||--o{ API_TOKEN : scopes
    ORGANIZATION ||--o{ CLIENT : owns
    ORGANIZATION ||--o{ ACTIVITY_LOG : records
    CLIENT ||--o{ ONBOARDING_WORKFLOW : has
    ONBOARDING_WORKFLOW ||--o{ CHECKLIST_ITEM : contains
    CLIENT ||--o{ DOCUMENT : owns
    CHECKLIST_ITEM o|--o{ DOCUMENT : relates_to
    CLIENT ||--o{ TASK : has
    ORGANIZATION_MEMBER o|--o{ TASK : assigned_to
```

### Technology stack

| Layer | Technology |
| --- | --- |
| Interface | Next.js, React, TypeScript, Tailwind CSS, shadcn-style components, Lucide |
| Forms | React Hook Form, Zod |
| Backend | Next.js route handlers, Node.js, shared TypeScript services |
| Persistence | PostgreSQL, Prisma migrations and PostgreSQL adapter |
| MCP | Official MCP TypeScript SDK, stateless Streamable HTTP |
| Authentication | bcrypt password hashes, HTTP-only sessions, hashed bearer tokens |
| Files | Private S3-compatible storage in production, private local directory in development |
| Hosting | Live single-service Render deployment, optional Vercel frontend |

## Features

| Module | Capabilities |
| --- | --- |
| Authentication | Register an organization, sign in and out, protected workspace |
| Dashboard | Client and workflow metrics, pending documents, overdue tasks, recent activity |
| Clients | Create, search, edit, delete and view profiles |
| Onboarding | Manage workflows, deadlines, assignments, checklist statuses and progress |
| Documents | Request, upload, associate with checklist items, download, review and delete |
| Tasks | Create, assign, filter and update task status |
| Activity | Chronological audit trail of important operations |
| Settings | Manage team members and create or revoke MCP tokens |

## MCP tools

Endpoint: `POST /api/mcp` using Streamable HTTP. The SDK handles protocol initialization and tool discovery. Send the ClientFlow token in the `Authorization` header as `Bearer <token>`.

| Tool | Purpose |
| --- | --- |
| `create_client` | Create a client profile |
| `list_clients` | Search and filter clients |
| `get_client_details` | Retrieve the client, related records and activity |
| `create_onboarding` | Create a workflow with checklist items |
| `add_checklist_item` | Add a checklist item to a workflow |
| `update_checklist_item` | Change a checklist item's status |
| `create_task` | Create a client task with an optional assignee |
| `update_task` | Change task status |
| `get_onboarding_status` | Retrieve progress, completed tasks and outstanding items |
| `list_documents` | List document metadata for a client |
| `update_document_status` | Update document verification status |
| `get_dashboard_summary` | Retrieve organization-level metrics |

Assignment IDs refer to organization membership IDs. Dates accept ISO timestamps or `YYYY-MM-DD`. Tool input schemas are available through MCP discovery.

## Connect Claude

### Claude web or remote connector

1. Sign in to ClientFlow and open **Settings → Create token**.
2. Give the token a name, save it and copy the value. It is displayed only once.
3. In Claude, open **Settings → Connectors → Add custom connector**.
4. Enter `https://clientflow-tdkr.onrender.com/api/mcp` as the server URL.
5. Choose **API key** and **Authorization: Bearer**. Paste the token alone.
6. Add the connector, enable it in a chat and ask Claude to list clients.

Menu labels can vary by account. See the [official Claude connector guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).

### Local Claude Code

Run ClientFlow locally and create a token in the local workspace. A compatible local MCP client can use this `.mcp.json` configuration.

```json
{
  "mcpServers": {
    "clientflow": {
      "type": "http",
      "url": "http://localhost:3000/api/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_CLIENTFLOW_TOKEN"
      }
    }
  }
}
```

Keep the real configuration out of Git. Claude Code can connect to the local server; Claude's cloud-hosted remote connector requires a reachable public endpoint.

## Local development

### Prerequisites

- Node.js 22 or newer and npm
- PostgreSQL, or Docker Compose for the included local database

### Setup

```bash
npm ci
```

Copy `.env.example` to `.env`. On PowerShell

```powershell
Copy-Item .env.example .env
```

For the included PostgreSQL container

```bash
docker compose up -d
npm run db:generate
npm run db:migrate
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and register an organization. If using an existing PostgreSQL instance, set `DATABASE_URL` in `.env` before running migrations and skip Docker Compose.

### Optional demo workspace

Set `DEMO_EMAIL` and `DEMO_PASSWORD` in `.env`, then run

```bash
npm run seed:demo
```

The seed script creates a separate organization with sample records and refuses to overwrite an existing account. To display a demo login card, also set `PUBLIC_DEMO_ENABLED=true`, `PUBLIC_DEMO_EMAIL` and `PUBLIC_DEMO_PASSWORD` to the dedicated demo account's values.

These values become public when the card is enabled. Never use a real customer account for the demo.

## Deployment

The live demo currently runs the full Next.js app on Render with managed PostgreSQL. A Vercel frontend can be added using the same database and Render API.

### Render

1. Create a managed PostgreSQL database and a Node **Web Service** from this repository.
2. Set the build command to `npm ci && npm run build`.
3. Set the start command to `npm run db:migrate && npm run start -- -p $PORT` so migrations run before startup.
4. Set `DATABASE_URL` to the internal database URL, `NODE_VERSION` to `22` and `APP_URL` to the service's HTTPS origin.
5. Configure private S3 storage with `S3_BUCKET`, `S3_REGION` and restricted AWS credentials or an IAM role. Production uploads require this configuration.
6. Deploy, then verify the login page and authenticated MCP discovery.

For a public evaluator workspace, create a separate sample account and set `PUBLIC_DEMO_ENABLED`, `PUBLIC_DEMO_EMAIL` and `PUBLIC_DEMO_PASSWORD` on the server. The login card exposes those credentials to visitors.

### Optional Vercel frontend

Import the repository as a Next.js project. Set `DATABASE_URL` to the same database using a connection reachable from Vercel, `APP_URL` to the frontend's HTTPS origin and `BACKEND_URL` to the Render service origin. Set these before building. The frontend proxies `/api/*` to Render and reads workspace data from PostgreSQL.

Keep database URLs and storage credentials in the hosting provider's environment settings. Never commit `.env` or token-bearing `.mcp.json` files.

## Testing

```bash
npm run typecheck
npm run build
```

The integration suite requires a running app and a migrated **test** PostgreSQL database. By default it targets `http://localhost:3100`.

```powershell
$env:TEST_URL = "http://localhost:3100"
npm test
```

The suite exercises MCP initialization, discovery and all 12 tools, organization isolation, document upload and download, assignments and workspace edits. It creates test records in the target database. Use a test database because production file storage requires S3.

The live deployment has also been checked for demo sign-in, database-backed workspace data, MCP discovery and `list_clients`. A temporary verification token was revoked after testing.

## Security and limitations

- Passwords use bcrypt. Sessions use HTTP-only, SameSite cookies with the Secure flag in production.
- Session and MCP tokens are random and stored as hashes. Tokens grant access to the issuing organization and can be revoked in Settings.
- Service operations scope records to the authenticated organization. Mutations record activity.
- PostgreSQL-backed rate limits protect authentication and API operations.
- Documents are served through an authorized download route. Uploads have a 10 MB limit and an extension/signature allowlist.
- The public demo account is shared. Use sample data only and disable demo access after review.
- This MVP uses fixed bearer tokens. A wider rollout should add OAuth with short-lived scoped tokens, malware scanning, account recovery, monitoring, retention policies and rate-limit cleanup.
- Production S3 upload/download should be verified in the target environment before handling sensitive documents.

## Project structure

```text
app/                  Next.js pages and API routes
  api/mcp/            Authenticated Streamable HTTP endpoint
  api/auth/           Registration, login and logout
  api/files/          Private upload and download
  workspace/          Protected workspace pages
components/           Workspace UI, forms and dialogs
lib/                  Authentication, services, MCP tools and storage
prisma/               Relational schema and SQL migrations
scripts/              Optional demo seed
tests/                End-to-end integration suite
render.yaml           Render service configuration
compose.yaml          Local PostgreSQL container
```
