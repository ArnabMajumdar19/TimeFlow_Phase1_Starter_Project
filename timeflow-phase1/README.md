# TimeFlow — Phase 1

A dark, responsive time-tracking dashboard prototype built with React, Vite, Tailwind CSS, Recharts, and Lucide icons.

## Requirements
- Node.js 20.19+ or 22.12+
- npm

Check your versions:
```bash
node -v
npm -v
```

## Run locally
1. Extract this ZIP.
2. Open a terminal in the `timeflow-phase1` folder.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Open the local URL printed by Vite (normally http://localhost:5173).

## Included interactions
- Start and stop a timer.
- Timer continues accurately after page refresh by using a saved start timestamp.
- Add a manual time entry.
- Filter recent entries by project.
- Delete a time entry.
- Dashboard totals update from the locally saved entries.
- Data is stored in browser localStorage for this Phase 1 prototype.

## Important Phase 1 boundary
This is a frontend prototype with browser-local data and sample dashboard metrics. It does not yet have a backend, PostgreSQL database, real user accounts, or multi-user synchronization. Those are later phases. Do not use it as a production timekeeping system.

## Next development steps
- Review the screen layout and MVP scope with the team.
- Replace sample metrics with calculated data.
- Add editable entries and project management.
- Build the Node.js/Express API and PostgreSQL schema.
- Add authentication and workspace permissions.
