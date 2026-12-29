# Tools UI

The personal tools dashboard for the platform: Folio for markdown notes and Stencil for templated text.

[![React Version](https://img.shields.io/badge/React-19.3-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-Build-646CFF?style=flat-square&logo=vite)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4.3-38B2AC?style=flat-square&logo=tailwind-css)](https://tailwindcss.com/)

## Overview

The tools UI interacts with the `tools` gRPC backend via the API gateway. Sign-in happens on the Console, and each tool is shown only to users who have its permission (`tools.folio`, `tools.stencil`); publishing Folio notes needs `tools.folio-publish`. Admins see every tool.

## Architecture

This section explains the technologies and physical layout of the tools UI.

- **Framework**: Built with React 19 and compiled using Vite for hot-module replacement
- **Package manager**: Managed and executed using `bun`
- **Styling**: Styled with Tailwind CSS v4, utilizing `shadcn` tooling and `@base-ui/react` primitives, with a violet accent
- **State**: Uses `@tanstack/react-query` for asynchronous state management and `@tanstack/react-form` for form handling
- **Routing**: Client-side navigation handled by TanStack Router (file-based routes in `src/routes`; its navigation blocker backs the unsaved-changes guard)
- **Workers**: Stencil renders in a Web Worker so large inputs never block the page

### Project structure

- `public/`: Static assets
- `src/`: React component source code
  - `src/components/folio/`, `src/lib/folio/`: Folio explorer, editor, vault (encryption) and publishing UI and helpers
  - `src/components/stencil/`, `src/lib/stencil/`: Stencil panes, pattern parser and renderer, and the render worker
- `index.html`: Application entrypoint template
- `package.json`: Dependencies and scripts
- `vite.config.ts`: Vite configuration; fails the build when a required variable is missing or invalid
- `env.config.ts`: Required environment variables and their check, shared by `vite.config.ts` and `src/lib/env.ts`

## Features

This section outlines the capabilities of the tools UI.

- **Performance**: Bootstrapped with Vite and React 19 Compiler plugins for rendering performance; the markdown viewer and code highlighting load on demand.
- **Design**: Built using `@base-ui/react` and Tailwind CSS, with a dark-only theme and flat, full-height panes.
- **App links**: The sidebar's Apps section, above Logout, links to Console and every other app you can open. The list comes from the same Auth `/projects` call as Console's Apps page, so a new service appears without a code change. Non-admins see only active apps, and project icons are lucide icons loaded on demand.
- **Folio**: Markdown notes in virtual folders built from note paths, client-side title search, a GFM viewer with code highlighting, and create, rename, move and delete for notes and folders.
- **Caching**: The note list loads once per visit. Note bodies are cached by note and version in IndexedDB and are never refetched while the version is unchanged. IndexedDB is cleared on logout, on logout in another tab, and when a different user signs in.
- **Editing**: An exclusive edit lock per note, renewed every 60 seconds while editing, with take-over from a stale session. An AI client editing over MCP holds the same lock and shows up as `MCP`. Saving happens only on Save or Ctrl/Cmd+S. Unsaved text is mirrored to a local draft for crash recovery and offered back on reopen.
- **Encrypted notes**: Any note can be encrypted from its menu. The content is encrypted in the browser with AES-GCM under a key that only your encryption password (PBKDF2-SHA256) or your recovery key can unlock, so the server, backups and admins only ever see ciphertext; titles and folders stay readable. The recovery key is shown once at setup. Unlocked notes lock again on Lock, when the tab closes, or after 15 minutes without activity, and as soon as the tab comes back into view after the session was ended elsewhere, and the cache and drafts of encrypted notes only ever hold ciphertext. Forget both the password and the recovery key and the encrypted notes are gone for good.
- **Publishing**: Users with the `tools.folio-publish` permission can publish a non-encrypted note as a public, read-only page on `folio.adityapunmiya.com` with a permanent link. The page is a snapshot of the saved note; outdated copies are marked and can be updated from the note menu. Published notes get a globe badge, and a Published Notes sheet lists them with copy, open and unpublish. Publish actions are hidden when the server reports publishing as not configured, and encrypting a published note asks to unpublish it first.
- **Import and export**: `.md` export per note and multi-file `.md` import into the current folder, paced to respect rate limits.
- **Stencil**: Renders delimited data through a text pattern entirely in the browser, with saved patterns and a cheat sheet. The pattern editor soft-wraps long lines, while the data pane keeps each row on one line. Pasted data is never sent to the server.

## Platform routing

The tools dashboard is structured around its tools:

- `/folio`: Browse, read and edit notes (`?folder=` and `?note=` deep-link the selection)
- `/stencil`: Render data through a pattern and manage saved patterns

## Getting started

This section explains how to run the tools UI locally.

### Prerequisites

- [Bun](https://bun.sh/) to manage dependencies and run scripts

### Configuration

Copy `.env.sample` to `.env` and fill in these variables. The build fails when a required one is missing or invalid.

| Variable             | Description                              | Required |
| :------------------- | :--------------------------------------- | :------: |
| `VITE_AUTH_API_URL`  | Endpoint for the public auth API routes  | **Yes**  |
| `VITE_TOOLS_API_URL` | Endpoint for the public tools API routes | **Yes**  |
| `VITE_CONSOLE_URL`   | Base URL of the deployed console UI      | **Yes**  |

### Running locally

Install dependencies and start the development server:

```bash
bun install
bun run dev
```

### Lint and type-check

```bash
bun run lint
bunx --bun tsc -b
```

### Build for production

Compile the application into static HTML, CSS, and JS assets for deployment:

```bash
bun run build
```
