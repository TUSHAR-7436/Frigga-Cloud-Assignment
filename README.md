# Frigga Cloud Assignment | RaaktSarthi

A family looking for blood may share the same request across several groups. Once the need changes, those messages can keep circulating. RaaktSarthi gives each request a single record with a blood group, unit count, hospital, deadline and status. The requester can withdraw a pending request. Blood banks have a separate portal to review requests and manage inventory.

This assessment extends an existing MERN project. It focuses on account access, request validation and cancellation. The app also includes donor search, profiles and donation camps.

## Run locally

Use Node.js 22.12+ and npm. Start a local MongoDB instance on port 27017. Use an isolated development database and fictional data only. From the project root in a macOS or Linux terminal, run

```sh
cd backend
npm ci
export JWT_SECRET="$(openssl rand -hex 32)"
export MONGODB_URI="mongodb://127.0.0.1:27017/raakt_demo"
export PORT=5001
npm start
```

Keep that terminal open. Wait for the MongoDB connection message. In a second terminal from the project root, run

```sh
cd frontend
npm ci
npm start
```

Open http://localhost:3000/signup. Use email and password. No Firebase setup or seeded accounts are required. To change the API address, set REACT_APP_API_URL before starting React. Its default is http://localhost:5001/api. Keep server secrets out of the frontend and Git.

## Short demonstration

With the local API running, execute `cd backend && npm run demo` from the project root. [The demo](backend/demo.js) creates one synthetic account and leaves one cancelled request in the development database. It stops if any expected response differs.

| Step | Expected result |
| --- | --- |
| Register and sign in | 201, then 200 with a session token |
| Request 1.5 units | 400, with a whole-number validation message |
| Request 2 units of O+ for tomorrow | 201, then a fresh read shows pending |
| Cancel as the owner | 200, then a fresh read shows cancelled |

For a visual walkthrough, sign up as a patient, open /create-request, enter Demo Hospital, Demo Road, 0000000000 and a future time. Submit, open your requests on the dashboard, cancel and refresh. Confirm the request no longer appears in the pending feed.

## How a request travels through the app

1. React Router displays [CreateRequest](frontend/src/pages/CreateRequest.jsx). The browser converts local time to an ISO timestamp. [Axios](frontend/src/services/api.js) attaches the session token.
2. [Express](backend/server.js) routes the call to [requests.js](backend/routes/requests.js). JWT middleware identifies the requester. The server checks units, group, urgency, contact details and deadline.
3. [Mongoose](backend/models/BloodRequest.js) stores a pending document in MongoDB. The dashboard fetches the shared feed and the signed-in user's records separately.
4. Cancellation uses one conditional database update matching the ID, owner and pending status. A repeated or unrelated cancellation cannot match. Bank decisions use separate portal routes.

## Verification and limits

Run `npm test` in backend and `npm run build` in frontend. The 11 passing Node tests exercise Express handlers, bcrypt, JWT, Mongoose validation, invalid inputs and ownership checks. Database calls use test doubles. The React production build passed with warnings. The live MongoDB demo and browser workflow still need verification. The bank portal, camps and exports are outside this test suite.

This prototype displays patient names and contact numbers to signed-in users. Use synthetic data only. It does not verify identity, clinical eligibility or current blood availability. Updates depend on fetching fresh data. Google sign-in was removed because the previous endpoint trusted client-supplied identity fields.

## Code0 development log

Pending. The extension was unavailable during this revision. Codex assisted with the changes and tests. The following are proposed Code0 activities, not completed usage claims.

| Activity to run in Code0 | Independent check to record alongside the suggestion and outcome |
| --- | --- |
| Trace deadline handling from CreateRequest.jsx to requests.js and suggest a boundary test | Try a past time and a future time on the same day. Record the API results. |
| Review both cancellation routes for ownership and stale updates | Run the cancellation tests and attempt a second cancellation in the local demo. |
| Identify missing validation tests for hospital and phone fields | Add the proposed cases, run npm test and record the actual results and any rejected suggestions. |

## License

[MIT](LICENSE)

## Automated checks

The GitHub Actions workflow runs the backend tests, starts a temporary MongoDB service, exercises the API demo and builds React on pushes and pull requests. It has no deployment step. See the Actions tab for actual results.
