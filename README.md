# 🎓 Student Vault

A modern, secure web application designed for students to manage, organize, and showcase their academic portfolio — certificates, project work, technical skill stacks, and student credentials in one centralized vault.

Built with **React 19**, **Tailwind CSS v4**, **Vite**, and **Supabase (PostgreSQL + Auth + Storage)** with full **Row Level Security (RLS)**.

---

## 🌟 Key Features

### 📊 Comprehensive Dashboard
- Instant metrics summarizing total verified certificates and documented projects.
- Quick action buttons to add credentials and project artifacts directly from the home view.

### 📜 Certificate Management
- **File Upload & Storage**: Securely upload certificate documents (PDFs, images) directly to Supabase Storage.
- **Categorization**: Dynamically organize certifications by domain or category (e.g., *Web Development*, *Cloud Computing*, *Machine Learning*).
- **Download & Inspect**: One-click download and review of stored certificates.

### 💼 Project Showcase & Tech Stacks
- **Academic & Personal Projects**: Document project titles, descriptions, and duration timelines.
- **Relational Technology Stacks**: Assign multiple technologies and student roles (e.g., *Frontend Developer*, *Lead Engineer*, *DevOps*) per project using a relational mapping (`USES` and `TECHNOLOGY` tables).
- **Project Deliverables**: Upload and link project reports, source archives, or design documents.

### 👤 Student Profile & Contact Directory
- **Academic Credentials**: Edit first name, last name, and department/major with quick-suggestion chips.
- **Multivalued Phone Numbers**: Manage multiple contact numbers (primary, secondary, emergency) linked directly to your student ID.
- **Security & Password Management**: In-app password updates via Supabase Auth with validation and visibility toggles.
- **Copyable Student ID**: One-click copy of a unique 8-digit student number.

### 🔒 Enterprise-Grade Security
- **Supabase Authentication**: Secure email and password signup & login flows.
- **Row Level Security (RLS)**: Strict PostgreSQL security policies ensure each student can only view, create, update, and delete their own records.
- **User-Isolated Storage**: Dedicated storage bucket policies restrict file access to the authenticated student's unique folder.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend Framework** | [React 19](https://react.dev/) |
| **Routing** | [React Router DOM v7](https://reactrouter.com/) |
| **Build Tool** | [Vite](https://vitejs.dev/) |
| **Styling** | [Tailwind CSS v4](https://tailwindcss.com/) |
| **Icons** | [Lucide React](https://lucide.dev/) |
| **Backend & Database** | [Supabase](https://supabase.com/) (PostgreSQL) |
| **Storage & Auth** | Supabase Storage (`student-files`), Supabase Auth |
| **Linter** | [Oxlint](https://oxc.rs/) |

---

## 🗄️ Database Schema Overview

Student Vault utilizes a relational PostgreSQL database schema defined in [`database.sql`](./database.sql):

- **`STUDENT`**: Core student profile records linked to Supabase Auth (`student_id` maps to `auth.uid()`).
- **`STUDENT_PHONE`**: Multivalued relation for storing multiple contact numbers per student.
- **`CATEGORY`**: User-defined classification categories for certificates.
- **`CERTIFICATE`**: Certificate records with issuer details, dates, category foreign keys, and storage paths.
- **`PROJECT`**: Project records with start/end timelines, descriptions, and storage file references.
- **`USES`**: Technology names and student roles stored on each project, protected by project ownership policies.

---

## 🚀 Getting Started

### Prerequisites

Ensure you have the following installed:
- [Node.js](https://nodejs.org/) (version 18 or higher recommended)
- [npm](https://www.npmjs.com/) or [yarn](https://yarnpkg.com/)
- A free [Supabase](https://supabase.com/) account and project

---

### 1. Clone the Repository

```bash
git clone https://github.com/PrimeKartik/StudentVault.git
cd StudentVault
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Supabase & Database

1. Navigate to your [Supabase Dashboard](https://app.supabase.com/) and open your project.
2. Go to the **SQL Editor** tab.
3. Open [`database.sql`](./database.sql) from this repository, copy its contents, paste them into the SQL editor, and run the script. This will:
   - Create all tables (`STUDENT`, `STUDENT_PHONE`, `CATEGORY`, `CERTIFICATE`, `PROJECT`, `USES`).
   - Enable Row Level Security (RLS) on all tables.
   - Apply user-specific access control policies.
   - Configure the `student-files` storage bucket with a 10 MB upload limit, PDF/JPEG/PNG/ZIP MIME types, and file access policies.

For a database created from the previous schema, run [`migrations/2026-11-29-secure-uploads-and-technologies.sql`](./migrations/2026-11-29-secure-uploads-and-technologies.sql) in the SQL Editor instead of rerunning `database.sql`. The migration keeps the old `TECHNOLOGY` table as a read-only archive so its unlinked names are not lost.

Run [`migrations/2026-11-29-project-cover.sql`](./migrations/2026-11-29-project-cover.sql) on an existing database before saving projects with cover photos and project links. New databases include both columns in `database.sql`.

---

### 4. Set Up Environment Variables

Create a `.env.local` file in the root directory:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

> **Note:** Find your Project URL and Anon Key in your Supabase Project Settings under **API**.

---

### 5. Run the Application Locally

```bash
npm run dev
```

Open your browser and navigate to `http://localhost:5173` to explore Student Vault.

For temporary frontend review, set `VITE_PREVIEW_MODE=true` in `.env.development.local` and run `npm run dev`. This opens a sample dashboard, three demo certificates, three demo projects, and a profile without sign-in. Certificate uploads create local preview books that reset when you leave the page; other save, delete, download, and account actions are disabled. Remove the setting (or set it to `false`) and restart Vite to restore login and registration. Preview mode is disabled in production builds.

Certificate descriptions require [`migrations/2026-11-29-certificate-descriptions.sql`](./migrations/2026-11-29-certificate-descriptions.sql) on existing databases. New databases include the field in `database.sql`. Each certificate becomes one selectable book; its open spread shows the uploaded document and its metadata/description. On narrow screens, use the Certificate and Details page buttons.

---

## 📦 Available Scripts

- **`npm run dev`**: Starts the local development server with Vite HMR.
- **`npm run build`**: Compiles the production bundle into the `dist/` directory.
- **`npm run preview`**: Locally previews the production build.
- **`npm run lint`**: Runs Oxlint for code quality and static analysis.

---

## 📂 Project Structure

```text
StudentVault/
├── database.sql            # PostgreSQL schema, RLS policies, & bucket config
├── index.html              # HTML entry point
├── package.json            # Dependencies and npm scripts
├── vite.config.js          # Vite configuration
├── src/
│   ├── App.jsx             # Route definitions & protected route wrappers
│   ├── main.jsx            # React root mount
│   ├── index.css           # Tailwind CSS imports & theme configurations
│   ├── components/
│   │   └── Layout.jsx      # Dashboard sidebar navigation & layout shell
│   ├── contexts/
│   │   └── AuthContext.jsx # Global Supabase authentication provider
│   ├── lib/
│   │   └── supabase.js     # Supabase client initialization
│   └── pages/
│       ├── Dashboard.jsx   # Metrics overview & quick links
│       ├── Certificates.jsx# Certificate upload, categorization & download
│       ├── Projects.jsx    # Projects management & technology roles
│       ├── Profile.jsx     # Student details, phone directory & password updates
│       ├── Login.jsx       # Student authentication login
│       └── Register.jsx    # New student registration & profile creation
```

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

## Organisations

After the existing schema and earlier migrations, run `migrations/2026-11-29-organisations.sql` once in the Supabase SQL Editor. This migration adds organisations, memberships, private RPCs, shared-file read policies, and an auth signup trigger.

Then run `migrations/2026-11-29-organisation-management.sql`. It adds owner-only rename and delete actions and in-app invitations by email. The student must already have an account and accept the invitation before their portfolio becomes visible to members. Organisation deletion removes memberships and the shared space; it does not delete personal projects or certificates.

Run `migrations/2026-11-29-eight-digit-student-ids.sql` after organisation management. It assigns existing and new students unique random 8-digit Student IDs and enables invitations by Student ID. If the earlier sequence-based version was applied, rerunning this updated migration replaces those sequential IDs and removes the sequence. Supabase UUIDs remain internal account keys.

The Student_Vault Supabase project (`jxqgazogwpjuwbvommaa`) received the project-cover, organisations, organisation-management, signup-trigger permission, and eight-digit Student ID migrations on November 29, 2026. These were applied with `supabase db query --linked --file ...`, so they are not recorded in Supabase CLI's migration history. Apply them only to other existing databases; do not rerun the non-idempotent organisation migrations on this project. New databases need `database.sql`, the organisation migrations, `migrations/2026-11-29-eight-digit-student-ids.sql`, `migrations/2026-11-29-restrict-signup-trigger.sql`, then `migrations/2026-11-29-organisation-groups.sql`, `migrations/2026-11-29-organisation-group-invitations.sql`, and `migrations/2026-11-29-organisation-group-home.sql`.

- Owners create, rename, and delete the organisation, assign administrator/member roles, manage membership, and reset invite codes.
- Administrators invite ordinary members by email or Student ID, reset join codes, and remove ordinary members. They cannot change roles or remove owners/other administrators.
- Members browse the directory and shared portfolios and can leave. Owners cannot leave or be demoted.
- Joining or creating explicitly shares profile names, departments, projects, certificates, and attached files with fellow members. Emails and phone numbers stay private. Personal dashboard queries remain scoped to the current student.
- Resetting a code invalidates the previous code. Signed file URLs expire after 60 seconds; a previously issued URL remains valid until expiry after membership removal.
- Registration supports email confirmation using profile metadata and the new signup trigger.

Preview organisations use session storage, separate from Supabase. Join `studentvault-demo` to explore the sample directory. Create an organisation to inspect owner controls. Preview invitations can be staged in that session, but no email is sent. Preview files remain disabled.

Apply `migrations/2026-11-29-join-organisation-by-name.sql` after the organisation verification migration on other existing databases. It adds an authenticated name search with verification status and member counts, plus joining a selected organisation without an invite code. This migration was applied to the linked Student_Vault project on November 29, 2026. For new Supabase databases, use `supabase/migrations/20261129215000_join_organisation_by_name.sql` in migration order.

Database regression checks are in `tests/organisation-access.mjs`. They use an isolated PGlite database with mocked Supabase auth/storage schemas, execute the real base schema and migration, and test privilege escalation, role boundaries, membership removal, private directory fields, invite rotation, and storage isolation. To run, install `@electric-sql/pglite` in a temporary QA folder, set `PGLITE_MODULE` to the file URL of its `dist/index.js`, then run `node tests/organisation-access.mjs`. This QA dependency is not included in the application bundle.

### Groups within an organisation

Run `migrations/2026-11-29-organisation-groups.sql` after the organisation-management migration on an existing database. An owner or administrator can create a group, choose an existing organisation member as Group Head, reassign that head, or delete the group. Any organisation member can join a group and select certificates and projects from their collection to show there. They can update the selection or leave; Group Heads must be reassigned before leaving or being removed from the organisation.

This groups migration was applied to the Student_Vault Supabase project on November 29, 2026 with the Supabase CLI. It is not recorded in CLI migration history; do not rerun it on that project.

Every organisation member can open a group roster and each group member’s selected work. The Group Head role applies only inside that group. The existing organisation directory still shares full member portfolios and files with all organisation members; selecting fewer items for a group does not restrict that broader access.

Apply `migrations/2026-11-29-organisation-group-invitations.sql` after the groups migration on existing databases. Organisation owners and administrators can invite existing organisation members from a group page; invitees accept or decline from the organisation overview. Members can also join any group directly. Direct joins clear a pending invitation. The invitation migration was applied to the Student_Vault Supabase project on November 29, 2026 with the Supabase CLI and is not recorded in CLI migration history.

The organisation overview at `/organisations/:orgId` lists groups and members. `/organisations/:orgId/manage` contains group creation, organisation settings, and member administration. Group details and selected sharing live at `/organisations/:orgId/groups/:groupId`; full member portfolios live at `/organisations/:orgId/members/:memberId`.

Apply `migrations/2026-11-29-organisation-group-home.sql` after the group-invitations migration. New groups require a description; an administrator or Group Head can edit it later. Existing groups initially show a prompt to add one. The group home shows the Group Head and member names. Selecting a name opens only that member’s selected group certificates and projects; selecting your own name opens the sharing checklist. Any member of the parent organisation can see the group roster and selected group work, matching their existing organisation-wide portfolio access. Direct table access remains blocked.

The group-home migration was applied to the Student_Vault Supabase project on November 29, 2026 with the Supabase CLI. It is not recorded in CLI migration history; do not rerun it on that project.

`tests/group-access.mjs` checks group role boundaries, selected sharing, invitation access and responses, ownership, membership cleanup, and deletion with the same `PGLITE_MODULE` setting as `tests/organisation-access.mjs`.
