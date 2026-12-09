# Singapore Airlines PTFS Website Starter

An independent Roblox virtual airline project. It is not affiliated with or endorsed by Singapore Airlines Limited.

## Run locally (Windows)
1. Install Node.js.
2. Extract this ZIP.
3. Open Command Prompt in the extracted project folder.
4. Run `npm install`.
5. Copy `.env.example` to `.env`.
6. Set a long random `SESSION_SECRET` in `.env`.
7. Run `npm start`.
8. Open http://localhost:3000.

## Structure
- `html/`: 108 HTML pages, including the completed starter homepage at `index.html`.
- `server/`: backend module placeholders and initial role policy definitions.
- `data/`: empty JSON starter files; no fake users or staff.
- `config/`: project configuration.
- `assets/`: images and logos.
- `docs/`: file index.

## Important
The homepage and shared loading-screen design are included. The remaining pages are starter scaffolds. Discord OAuth, persistent database storage, account creation, bookings, staff workflows and full authorization still need implementation. Never grant access based only on a selected portal or a role supplied by the browser. Verify identity and permissions on the server for every protected page and API route.
