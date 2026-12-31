# TeamOS

An AI operating system for teams: projects, tasks, chat, calendar, meetings, documents, reports, and an assistant that answers from your team's own records.

React 19, Vite, Tailwind CSS, Express 5, MongoDB (Mongoose), Socket.IO, Groq.

## Run it on your computer

You need **Node.js 22.12 or newer** and **MongoDB**.

1. Open a terminal in this folder.

2. Install everything and create `server/.env`:

   ```
   npm run setup
   ```

3. Start MongoDB. Any one of these works:
   - MongoDB Community Server, installed and running on your computer
   - Docker: `docker compose up -d`
   - MongoDB Atlas: put your connection string in `MONGODB_URI` in `server/.env`

4. Turn on Groq (optional, but needed for full AI answers). Create a key at https://console.groq.com/keys and put it in `server/.env`:

   ```
   GROQ_API_KEY=your_key
   ```

   To test the key, run `npm run check:ai`. It says exactly what is wrong if Groq does not answer.

5. Add the sample workspace, "Launch Studio":

   ```
   npm run seed
   ```

6. Start the app, then open http://localhost:5173

   ```
   npm run dev
   ```

### Sample accounts

The password for all of them is `Demo@1234`.

| Email | Role |
|---|---|
| admin@launchstudio.demo | Admin |
| manager@launchstudio.demo | Manager |
| frontend@launchstudio.demo | Team member |
| backend@launchstudio.demo | Team member |
| designer@launchstudio.demo | Team member |

To see real-time chat, log in as two people in two different browsers (or one normal and one private window).

`npm run seed` can be run again at any time. It resets only Launch Studio.

## Settings in `server/.env`

| Name | What it does |
|---|---|
| `MONGODB_URI` | Database address |
| `JWT_SECRET` | Signs logins. At least 32 characters. `npm run setup` creates one |
| `CLIENT_URL` | Address of the web app. Used for CORS and for links in emails |
| `PORT` | API port, 5000 by default. If you change it, also change the proxy in `client/vite.config.js` |
| `GROQ_API_KEY` | Turns on Groq. Stays on the server and is never sent to the browser |
| `GROQ_MODEL` | `openai/gpt-oss-120b` by default. Any Groq model with tool use works |
| `GROQ_FALLBACK_MODEL` | Tried when the first model is over its limit |
| `UPLOAD_DIR` | Where uploaded files are stored |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Email for invitations and password resets. Without it, the links are printed in the server window during development |
| `TRUST_PROXY` | Number of reverse proxies in front of the server. Needed for correct rate limits when deployed |

macOS: AirPlay Receiver often uses port 5000. If the server says the port is in use, turn AirPlay Receiver off or change `PORT`.

## Folders

```
client/                React app
  src/components/      Buttons, dialogs, task board, chat, assistant
  src/pages/           One file for each screen
  src/layouts/         Sidebar and top bar
  src/context/         Login, workspace, socket and toast state
  src/hooks/           Data loading and forms
  src/services/        API client
  src/demo/            Browser-only demo (not part of the normal build)
server/                Express API
  config/              Environment and database
  models/              Mongoose models and indexes
  routes/              URLs, and validation of every request (schemas.js)
  controllers/         Request and response
  services/            Business rules, permissions, AI, scheduler, email
  middleware/          Login, roles, validation, uploads, rate limits, errors
  sockets/             Real-time chat, typing and presence
  scripts/seed.js      Sample data
  tests/               End-to-end API tests
shared/                Rules used by both sides
  metrics.js           Every number on the dashboard, in reports and in AI answers
  actions.js           Checks changes the assistant proposes
  localAnswers.js      Built-in answers for when Groq is not available
  demoData.js          Launch Studio
```

Keep `client`, `server` and `shared` side by side: both apps import from `shared`.

## How the assistant works

1. The server loads only the projects, tasks, meetings and messages this person may see (`services/workspaceData.js`). Private direct messages are not included.
2. Groq receives the question and a set of functions, such as `search_tasks` and `get_projects` (`services/aiTools.js`). The functions read that prepared data and nothing else.
3. Groq writes the answer from the function results.
4. For a change, Groq can only propose it. The proposal is saved as pending, shown as a card, and carried out only after that person presses Approve. Permissions are checked again at that moment.

Without a Groq key, or if Groq cannot be reached, a built-in engine answers common questions from the same records. Each answer says which engine wrote it. With Groq on, the text of the question and the matching workspace data are sent to Groq.

## Roles

| | Admin | Manager | Team member |
|---|---|---|---|
| Projects they can see | All | All | Their own |
| Create projects, tasks and meetings | Yes | Yes | No |
| Update a task | Any | Any | Status and subtasks of their own |
| Chat, comment, upload, add events | Yes | Yes | Yes |
| Members, invitations, workspace settings | Yes | No | No |

## API

All routes start with `/api`. After login, send `Authorization: Bearer <token>` and `X-Workspace-Id: <id>`. The full list is in `server/routes/index.js`.

| Area | Routes |
|---|---|
| Login | `POST /auth/register`, `/auth/login`, `/auth/forgot-password`, `/auth/reset-password`, `GET /auth/me` |
| Projects, tasks | `GET, POST /projects`, `GET, PUT, DELETE /projects/:id`, and the same for `/tasks` |
| Chat | `GET, POST /channels`, `GET, POST /messages` |
| Calendar | `GET, POST /events`, `PUT, DELETE /events/:id`, and `/meetings` |
| Files | `GET, POST /documents`, `GET /documents/:id/download` |
| Assistant | `POST /ai/chat`, `/ai/insights`, `/ai/summarize`, `/ai/actions/:id/approve`, `/ai/actions/:id/reject` |

## Tests

With MongoDB running:

```
npm test
```

The tests use their own database, `teamos_test`, which they empty. They cover sign-up, invitations, roles, separation between organizations, tasks, calendar sync, real-time chat, files, meetings and the assistant (with a local stand-in for Groq).

## Put it online

One Node server delivers both the API and the web app:

```
npm run build
npm start
```

Any host that runs Node 22 and keeps WebSocket connections open will do. Set `NODE_ENV=production`, a new `JWT_SECRET`, `CLIENT_URL` (your public https address), `MONGODB_URI`, `GROQ_API_KEY`, the SMTP settings, and `TRUST_PROXY=1` if the host puts a proxy in front.

Before real use:
- Do not run the seed script on a public server. Its passwords are public.
- Uploaded files are stored on the server's disk. Use a host with a persistent disk, or change `middleware/upload.js` to use object storage.
- Run one server process. To run several, add the Socket.IO Redis adapter and a shared store for rate limits.
- Put your own privacy policy in place, and back up the database.
## Live Link: https://ai-workspace-mw7b.onrender.com

<img width="955" height="460" alt="Dashboard" src="https://github.com/user-attachments/assets/b753bfe4-2a58-4399-9ba8-b642bd5b8cc3" />
<img width="959" height="463" alt="Landing_page" src="https://github.com/user-attachments/assets/526d15d3-b401-446a-a20e-581d0f6c12c7" />
<img width="953" height="498" alt="Login_page" src="https://github.com/user-attachments/assets/a353e2c2-b32d-48c3-96b6-ab80e4e121b5" />
<img width="953" height="472" alt="Messenger_page" src="https://github.com/user-attachments/assets/d1c4a2bc-8cbc-4844-a8a2-e793ab5a9e50" />
<img width="958" height="457" alt="Projects_page" src="https://github.com/user-attachments/assets/75e116b7-57f6-4da1-be5a-11a6ea1b2e60" />
<img width="958" height="467" alt="Tasks_page" src="https://github.com/user-attachments/assets/2e15a121-8f94-46db-aa4d-9f014c12d113" />
<img width="953" height="464" alt="Calendar_page" src="https://github.com/user-attachments/assets/b70e8c06-31cf-4caf-9cd7-3de353c7555a" />
<img width="953" height="455" alt="Meetings" src="https://github.com/user-attachments/assets/70bb4330-0dd7-4925-9cc0-cb1ad8d89acd" />
<img width="953" height="461" alt="Documents_page" src="https://github.com/user-attachments/assets/740b04ab-8189-47c6-a854-cf3363ca65af" />
<img width="953" height="461" alt="Team members" src="https://github.com/user-attachments/assets/92ff6e00-a4f8-4098-ba3a-8a0cc6714a92" />
<img width="956" height="449" alt="TeamOS AI_page" src="https://github.com/user-attachments/assets/c9d8c048-ddd7-4a4d-93dd-5042f3251f83" />
<img width="954" height="468" alt="Reports and analytics" src="https://github.com/user-attachments/assets/523e0bb9-6874-482f-85ff-040b83a1f691" />
<img width="956" height="452" alt="Settings_page" src="https://github.com/user-attachments/assets/3cc0b583-ad90-4bac-b79c-dc47fcd8cea0" />












