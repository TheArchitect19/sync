# SyncOne

> Project scope to be defined.

## Tooling

| Purpose            | Tool                         |
| ------------------ | ---------------------------- |
| JS package manager | [pnpm](https://pnpm.io) (v10) |
| Python packages    | [uv](https://docs.astral.sh/uv/) — **do not use pip** |

## Prerequisites

- Node.js 22+
- pnpm 10+ (`corepack enable` or `npm i -g pnpm`)
- uv (`powershell -c "irm https://astral.sh/uv/install.ps1 | iex"`)

## Getting started

```bash
git clone https://github.com/harshrajsahu/SyncOne.git
cd SyncOne
pnpm install        # one pnpm workspace; never use npm or yarn
pnpm dev            # SyncOne UI on http://localhost:5175
pnpm test           # unit tests (Vitest)
pnpm build          # type-check + production build
```

Demo data: copy `frontend/.env.example` to `frontend/.env.local`, add the Supabase anon key, and run
`frontend/supabase/demo.sql` once in the Supabase SQL editor.

### Python (when added)

```bash
uv sync              # create .venv and install dependencies
uv add <package>     # add a dependency (instead of pip install)
uv run <command>     # run inside the project environment
```

## Project structure

```
SyncOne/
├── CLAUDE.md              product knowledge: modules, design system, build plan
├── frontend/              SyncOne UI (Vite + React); see frontend/CLAUDE.md
├── mockups/               approved UI mockup (syncone-ui.html)
├── package.json           root scripts (pnpm dev / build / typecheck / test)
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── README.md
└── .gitignore
```
