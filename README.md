# ClientFlow

ClientFlow is a multi-tenant client onboarding workspace. Teams manage clients, workflows, checklists, documents and tasks. Claude can operate the same records through a real authenticated MCP server. The application contains no LLM integration or model credentials.

## Architecture

Next.js serves the responsive workspace and API routes. Prisma persists records in PostgreSQL. The official MCP TypeScript SDK handles initialization, discovery and stateless Streamable HTTP at `/api/mcp`. All tools call the same organization-scoped service functions used by the interface. Private documents are stored in S3 in production and downloaded through an authenticated route. Local development uses the ignored `.private` directory.

## Local setup

Requirements are Node.js 22+, npm and PostgreSQL. Docker is optional.

1. Run `npm ci`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`. For the included local database run `docker compose up -d`.
3. Run `npm run db:generate` and `npm run db:migrate`.
4. Run `npm run dev` and open http://localhost:3000.
5. Register an organization. The registering user becomes its owner. Owners can add team members in Settings using an initial password. Share credentials through a secure channel.

The database migration is in `prisma/migrations`. Keep secrets in environment variables and never commit `.env`.

For an optional, clearly labeled demo workspace, set `DEMO_EMAIL` and `DEMO_PASSWORD` in `.env` and run `npm run seed:demo`. The script creates a separate organization with sample records and refuses to overwrite an existing account. Use a unique password and remove the seed credentials from the environment after use.

## Evaluator access

To show credentials on the login page, create a dedicated demo workspace with the seed script, then set `PUBLIC_DEMO_ENABLED=true`, `PUBLIC_DEMO_EMAIL` and `PUBLIC_DEMO_PASSWORD` to that demo account's credentials on the frontend server. The login page displays the credentials and a **Sign in to demo** button. These values are intentionally public to every visitor.

Use a separate organization containing sample data only. Anyone with access to the login page can edit that workspace and create MCP tokens. Never configure a real customer account here. Disable the flag and rotate the demo password when the review ends. The default is disabled.

## Connect Claude

1. Deploy the API over HTTPS as described below.
2. Sign in to ClientFlow and open Settings. Create an MCP access token and copy it immediately. Tokens are shown once and can be revoked in Settings.
3. In Claude Desktop or Claude web, open Settings → Connectors → Add custom connector. Enter the public URL, for example `https://clientflow-api.onrender.com/api/mcp`.
4. Select API key authentication and send it as `Authorization: Bearer`. Paste the token without the Bearer prefix. Enable the connector in the conversation. Claude's cloud must be able to reach the HTTPS endpoint.

Claude's connector UI varies by plan and organization policy. See the [official connection guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp). The token grants read and write access to its issuing organization. Use a dedicated demo account and revoke the token when finished.

For a compatible HTTP MCP client that accepts a JSON configuration, use the following template. Keep the real token outside version control.

```json
{
  "mcpServers": {
    "clientflow": {
      "type": "http",
      "url": "https://YOUR-API-HOST/api/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_CLIENTFLOW_TOKEN"
      }
    }
  }
}
```

Local HTTP testing can use `http://localhost:3000/api/mcp` with a local MCP client. Claude's remote connector cannot reach localhost.

## Demo

Ask Claude to create ABC Technologies in the technology sector and create a workflow called New Business Onboarding, due January 10, 2027, with Company registration certificate, PAN card, GST registration certificate, Bank statements and Financial statements as checklist items. Supply a contact email and phone if requested. Claude can call `create_client` and `create_onboarding` with all five titles. Open Clients, select ABC Technologies, and change a checklist status. Ask Claude to retrieve the onboarding status to verify the saved change. The dashboard refreshes every 15 seconds while visible.

## MCP tools

The server exposes `create_client`, `list_clients`, `get_client_details`, `create_onboarding`, `add_checklist_item`, `update_checklist_item`, `create_task`, `update_task`, `get_onboarding_status`, `list_documents`, `update_document_status` and `get_dashboard_summary`. Tool schemas are discoverable through MCP. Assignment IDs refer to organization membership IDs. Dates accept ISO timestamps or YYYY-MM-DD.

## Deployment

1. Provision managed PostgreSQL and a private S3 bucket. Enable block public access and encryption. Give the API service credentials limited to the bucket's objects. Configure `S3_BUCKET`, `S3_REGION` and AWS credentials or an IAM role. Use TLS for the database connection.
2. Deploy the repository to Render using `render.yaml` or a Node web service. Set `DATABASE_URL`, the storage variables and `APP_URL` to the final Vercel frontend origin. Build with `npm ci && npm run build` and start with `npm run start -- -p $PORT`. Run `npm run db:migrate` once against the production database before serving traffic. The API and MCP endpoint are hosted by this service.
3. Import the repository into Vercel as a Next.js project. Set `DATABASE_URL` to the same database, `APP_URL` to the Vercel production origin and `BACKEND_URL` to the Render service origin without a trailing slash. Set these before building. The frontend proxies `/api/*` to Render and reads server-rendered workspace data from the shared database. Use stable production domains and HTTPS.
4. Register a dedicated test account on the live frontend. Provide reviewers its credentials privately and share the public frontend and Render `/api/mcp` URLs. Create a token for Claude in Settings.
5. Verify registration, a private upload and download, MCP discovery and the demo flow on the deployed URLs. No hosted deployment is created by the repository alone.

For a single-host deployment, deploy the full Next.js app to Render with the same variables, set `APP_URL` to its origin and leave `BACKEND_URL` empty.

## Verification

`npm run typecheck` and `npm run build` check types and the production build. To run the integration suite, start the app against a migrated **test** PostgreSQL database and run `npm test`. Set `TEST_URL` to the app origin if it differs from http://localhost:3100. The suite creates test organizations and records, initializes the official MCP client, exercises all 12 tools, checks tenant isolation and verifies a workspace edit through MCP. Test data remains in the test database.

## Security notes

Passwords use bcrypt with a cost of 12. Session and MCP tokens are random and stored as SHA-256 hashes. Sessions use HTTP-only, SameSite cookies and secure cookies in production. Mutating web endpoints check browser origins. PostgreSQL-backed rate limits protect authentication, workspace writes and MCP requests. Each operation scopes records to the authenticated organization. Uploads are limited to 10 MB and a file extension and signature allowlist. Files are served as attachments after authorization. Document uploads should be malware scanned before handling sensitive production data. The MVP uses fixed bearer tokens for MCP. For a broader multi-user rollout, add OAuth with short-lived scoped access tokens, account recovery, operational monitoring, retention policies and a rate-limit cleanup job.
