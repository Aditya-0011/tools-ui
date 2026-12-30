# Tools UI

The personal tools dashboard for the platform: Folio for markdown notes, Stencil for templated text and Collate for comparing texts and files.

[![React Version](https://img.shields.io/badge/React-19.3-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-Build-646CFF?style=flat-square&logo=vite)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4.3-38B2AC?style=flat-square&logo=tailwind-css)](https://tailwindcss.com/)

## Overview

The tools UI interacts with the `tools` gRPC backend via the API gateway. Sign-in happens on the Console, and each tool is shown only to users who have its permission (`tools.folio`, `tools.stencil`); publishing Folio notes needs `tools.folio-publish`. Admins see every tool. Collate and the home page are open to everyone, without signing in.

## Architecture

This section explains the technologies and physical layout of the tools UI.

- **Framework**: Built with React 19 and compiled using Vite for hot-module replacement
- **Package manager**: Managed and executed using `bun`
- **Styling**: Styled with Tailwind CSS v4, utilizing `shadcn` tooling and `@base-ui/react` primitives, with a violet accent
- **State**: Uses `@tanstack/react-query` for asynchronous state management and `@tanstack/react-form` for form handling
- **Routing**: Client-side navigation handled by TanStack Router (file-based routes in `src/routes`; its navigation blocker backs the unsaved-changes guard)
- **Workers**: Stencil rendering and version comparison run in Web Workers so large inputs never block the page
- **WebAssembly**: Folio versions, and Collate when its WebAssembly engine is chosen, are compared by xdiff, git's own diff library, compiled from C (`xdiff/`). The Content Security Policy in `vercel.json` allows it with `'wasm-unsafe-eval'`

### Project structure

- `public/`: Static assets
- `src/`: React component source code
  - `src/components/folio/`, `src/lib/folio/`: Folio explorer, editor, vault (encryption) and publishing UI and helpers
  - `src/components/stencil/`, `src/lib/stencil/`: Stencil panes, pattern parser and renderer, and the render worker
  - `src/components/diff/`, `src/lib/diff/`: Diff view, the comparison worker and the compiled `xdiff.wasm`
  - `src/components/collate/`, `src/lib/collate/`: Collate panes and file checks
- `xdiff/`: C source, build script and check for `xdiff.wasm`
- `index.html`: Application entrypoint template
- `package.json`: Dependencies and scripts
- `vite.config.ts`: Vite configuration; fails the build when a required variable is missing or invalid
- `env.config.ts`: Required environment variables and their check, shared by `vite.config.ts` and `src/lib/env.ts`

## Features

This section outlines the capabilities of the tools UI.

- **Performance**: Bootstrapped with Vite and React 19 Compiler plugins for rendering performance; the markdown viewer and code highlighting load on demand.
- **Design**: Built using `@base-ui/react` and Tailwind CSS, with a dark-only theme and flat, full-height panes.
- **App links**: The sidebar's Apps section, above Logout, links to Console and every other app you can open. The list comes from the same Auth `/projects` call as Console's Apps page, so a new service appears without a code change. Non-admins see only active apps, and project icons are lucide icons loaded on demand.
- **Folio**: Markdown notes in virtual folders built from note paths, search in titles and content, a GFM viewer with code highlighting, and create, rename, move and delete for notes and folders.
- **Caching**: The note list loads once per visit. Note bodies are cached by note and version in IndexedDB and are never refetched while the version is unchanged. IndexedDB is cleared on logout, on logout in another tab, and when a different user signs in.
- **Editing**: An exclusive edit lock per note, renewed every 60 seconds while editing, with take-over from a stale session. An AI client editing over MCP holds the same lock and shows up as `MCP`. Saving happens only on Save or Ctrl/Cmd+S. Unsaved text is mirrored to a local draft for crash recovery and offered back on reopen.
- **History**: When an AI assistant edits a note, the text from before the edit is kept for 30 days. The note menu opens History, which shows the changes line by line and word by word and can restore a version. Your own edits aren't recorded.
- **Encrypted notes**: Any note can be encrypted from its menu. The content is encrypted in the browser with AES-GCM under a key that only your encryption password (PBKDF2-SHA256) or your recovery key can unlock, so the server, backups and admins only ever see ciphertext; titles and folders stay readable. The recovery key is shown once at setup. Unlocked notes lock again on Lock, when the tab closes, or after 15 minutes without activity, and as soon as the tab comes back into view after the session was ended elsewhere, and the cache and drafts of encrypted notes only ever hold ciphertext. Forget both the password and the recovery key and the encrypted notes are gone for good.
- **Publishing**: Users with the `tools.folio-publish` permission can publish a non-encrypted note as a public, read-only page on `folio.adityapunmiya.com` with a permanent link. The page is a snapshot of the saved note; outdated copies are marked and can be updated from the note menu. Published notes get a globe badge, and a Published Notes sheet lists them with copy, open and unpublish. Publish actions are hidden when the server reports publishing as not configured, and encrypting a published note asks to unpublish it first.
- **Import and export**: `.md` export per note and multi-file `.md` import into the current folder, paced to respect rate limits.
- **Stencil**: Renders delimited data through a text pattern entirely in the browser, with saved patterns and a cheat sheet. The pattern editor soft-wraps long lines, while the data pane keeps each row on one line. Pasted data is never sent to the server.
- **Collate**: Compares two texts or files in the browser; nothing is uploaded. Files are compared by size, then byte by byte up to the first difference. Deep Scan shows what changed inside UTF-8 text files up to 32 MB. The engine is either JavaScript (the `diff` package, which gives up after 3 seconds) or the experimental WebAssembly one, and the time each comparison took is shown next to the result.
- **Public pages**: A route with `staticData: { open: true }` opens without a session. Signed-out visitors get a small header with Sign In instead of the sidebar. Every other route sends them to Console and back.

## Platform routing

The tools dashboard is structured around its tools:

- `/`: The tools you can use as cards, like Console's Apps page; visitors see all of them
- `/folio`: Browse, read and edit notes (`?folder=` and `?note=` deep-link the selection, `&history=true` opens a note's versions)
- `/stencil`: Render data through a pattern and manage saved patterns
- `/collate`: Compare two texts or files (open to everyone)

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

### Rebuild xdiff

`xdiff.wasm` is committed, so this is only needed after changing `xdiff/`. It needs `clang` and `lld` with the WebAssembly target.

```bash
xdiff/build.sh
bun xdiff/check.ts
```

The check compares thousands of random texts with your installed `git diff` and fails on any difference. `xdiff/vendor/` is an unmodified copy of [libgit2/xdiff](https://github.com/libgit2/xdiff) at `68e0f91` (git 2.56.1), licensed under LGPL 2.1 or later; `git-xdiff.h`, `libc.c` and `bridge.c` are ours.

### Build for production

Compile the application into static HTML, CSS, and JS assets for deployment:

```bash
bun run build
```
