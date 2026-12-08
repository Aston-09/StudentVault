# Student Vault

A student portfolio app for certificates, projects, profiles, and shared organisation spaces. Includes groups, file uploads, and organisation verification.

**Stack:** React 19 · Vite 8 · Tailwind CSS 4 · Supabase

## Setup

Requires Node.js 22.12 or newer, npm, and a Supabase project.

```bash
git clone https://github.com/Aston-09/StudentVault.git
cd StudentVault
npm ci
```

Create `.env.local`:

```dotenv
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

Run [database.sql](database.sql) in the Supabase SQL Editor, then apply these files from [migrations](migrations) in order:

```text
2026-11-29-organisations.sql
2026-11-29-organisation-management.sql
2026-11-29-eight-digit-student-ids.sql
2026-11-29-restrict-signup-trigger.sql
2026-11-29-organisation-groups.sql
2026-11-29-organisation-group-invitations.sql
2026-11-29-organisation-group-home.sql
2026-11-29-organisation-verification.sql
2026-11-29-fix-student-files-read-policy.sql
2026-11-29-admin-direct-approval.sql
2026-11-29-join-organisation-by-name.sql
```

For existing databases, apply only missing migrations and check each script's prerequisites. Older schemas may also need the secure-upload, project-cover, and certificate-description migrations. The initial organisation and group scripts cannot be rerun safely. [supabase/migrations](supabase/migrations) contains later updates, not a complete database setup.

Set Supabase Auth URLs to your app's origin and allow `http://localhost:5173/reset-password` for local password recovery.

```bash
npm run dev
```

Open the URL printed by Vite, normally `http://localhost:5173`.

## Commands

```bash
npm run build     # Build to dist/
npm run preview   # Preview the production build
npm run lint      # Run Oxlint
node --test src/lib/domain.test.js src/lib/passwordReset.test.js src/lib/uploadPolicy.test.js
```

Database regression scripts are in [tests](tests). They require `@electric-sql/pglite`, installed separately or supplied through `PGLITE_MODULE`.

## Preview mode

Set `VITE_PREVIEW_MODE=true` in `.env.development.local` and restart Vite to explore sample data without signing in. Most writes and downloads are disabled; certificate previews stay local and organisations use session storage. Try the join code `studentvault-demo`. Preview mode is disabled in production builds.

## Organisation verification

Link the Supabase CLI to your project, then deploy:

```bash
supabase functions deploy generate-domain-token
supabase functions deploy verify-domain-dns
```

The functions require server-side Supabase URL, anon key, and service role key. Keep the service role key out of frontend variables. Platform reviewers must be added to `public.platform_admin` before using `/admin/verifications`.

## Sharing and deployment

Joining an organisation shares your profile name, department, certificates, projects, and attached files with its members. Email and phone numbers stay private in the directory. Group selections do not restrict organisation-wide portfolio access. Uploads are limited to 10 MB per file.

Deploy `dist/` with the frontend environment variables set at build time. Configure app routes to fall back to `index.html`, and update Supabase Auth URLs for your production domain.
