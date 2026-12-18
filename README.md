# AccessBridge

AccessBridge is a personalised digital accessibility platform. The current milestone includes an accessible dashboard, settings that adapt the interface and persist in this browser, and a learning workspace loaded from PostgreSQL with transcripts and comprehension questions. Authentication is not included yet.

## Technologies

- **React** builds the browser interface from reusable components.
- **Vite** runs the frontend development server and builds the site for production.
- **Tailwind CSS** provides utility classes for styling.
- **Node.js** runs JavaScript outside the browser.
- **Express** handles HTTP requests and provides the backend API.
- **PostgreSQL** stores learning materials and their exercises; the Express server connects with the `pg` package.

## Requirements

Install Node.js (version 20.19 or newer is recommended) and npm. This project was set up to use JavaScript, not TypeScript.

## Installation

Open a terminal in the project root and install dependencies for both parts:

```sh
npm.cmd install --prefix client
npm.cmd install --prefix server
```

On Windows PowerShell, use `npm.cmd` if your execution policy blocks the `npm` PowerShell script. In Command Prompt or other operating systems, use `npm` instead.

Create the backend environment file before connecting to PostgreSQL:

1. Copy `server/.env.example` to `server/.env`.
2. Keep `PORT=3000`, `PGHOST=localhost`, `PGPORT=5432`, `PGDATABASE=accessbridge`, and `PGUSER=postgres` if those are your local settings.
3. Replace the value of `PGPASSWORD` with the password you set for the PostgreSQL role named `postgres` in pgAdmin. Do not include quotes around the value. If you use another database role, set `PGUSER` and `PGPASSWORD` to that role's credentials.
4. Save the file. Do not paste the password into source files, frontend settings, or chat.

For example, the file has this shape (the password line below is only a placeholder):

```dotenv
PORT=3000
PGHOST=localhost
PGPORT=5432
PGDATABASE=accessbridge
PGUSER=postgres
PGPASSWORD=replace_with_your_postgres_password
```

The checked-in `server/.env.example` is safe to share; local `.env` files are ignored by Git. The optional `client/.env.example` can be copied to `client/.env` if you need to change `VITE_API_BASE_URL`. Database credentials must stay in the server environment and must never be added to client variables. Vite's `/api` proxy keeps the database connection on the backend.

## Create the tables and sample content

Run these commands from the project root after `server/.env` contains your local database password:

```powershell
npm.cmd run db:migrate --prefix server
npm.cmd run db:seed --prefix server
```

The migration creates the learning and exercise tables. The seed script can be run again without duplicating the sample lesson and its questions.

## Start the project

Open two terminals in the project root.

In the first terminal, start the backend:

```sh
npm.cmd run dev:server
```

In the second terminal, start the frontend:

```sh
npm.cmd run dev:client
```

Open the local URL printed by Vite (usually `http://localhost:5173`). The dashboard displays the backend service status. The backend runs on port `3000` by default. If you change `PORT` in `server/.env`, also update the backend URL in `client/vite.config.js` so the development proxy points to the same port.

The backend health check reports whether PostgreSQL is connected. The Learning workspace loads lesson summaries and lesson/exercise details from the Express API. If the database is unavailable, the page displays an error and a retry button.

## Try the accessibility features

1. Use the sidebar to move between Dashboard, Learning and Accessibility settings. Keyboard users can press Tab to reach the navigation and Enter or Space to activate a choice; the current page heading receives focus after navigation.
2. In Accessibility settings, change text size or switch high contrast, larger targets, and simplified navigation on or off. The changes apply immediately and are saved in this browser.
3. Refresh the page to confirm your choices are restored. Choose **Reset to defaults** to clear the custom choices.
4. Open Learning to read the sample lesson. Expand **Read lesson transcript**, choose an answer for each question, and select **Check answer** for feedback.
5. If read-aloud controls are enabled and supported by your browser, select **Read aloud** and **Stop reading**. If unsupported, the lesson text and transcript remain available.

Preferences are stored locally in the current browser using `localStorage`; they are not associated with an account or sent to the server.

## Test the health-check API

With the backend running, open this URL in a browser:

```text
http://localhost:3000/api/health
```

It should return JSON similar to:

```json
{"status":"ok","message":"AccessBridge backend is running","database":"connected"}
```

The same endpoint can be tested from PowerShell:

```powershell
Invoke-RestMethod http://localhost:3000/api/health
```

After applying the migration and seed, test the learning APIs in PowerShell:

```powershell
Invoke-RestMethod http://localhost:3000/api/learning-materials
Invoke-RestMethod http://localhost:3000/api/learning-materials/1
Invoke-RestMethod http://localhost:3000/api/learning-materials/1/exercises
```

The first request lists materials, the second returns one material with its exercises, and the third returns just that material's exercises. IDs are numeric. Unknown IDs return `404`; invalid IDs return `400`.

## Project structure

```text
client/    React + Vite frontend, adaptive settings and API-backed learning workspace
server/    Express API, PostgreSQL connection pool, and migration/seed commands
database/  SQL migration and repeatable sample seed
README.md  Setup, usage and project notes
.gitignore Keeps dependencies, build output, and local environment files out of Git
```
