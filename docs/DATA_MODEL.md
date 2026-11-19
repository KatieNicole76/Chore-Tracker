# Our Home: data model

The backend is Django + Postgres on Railway (SQLite locally). The models are in `chores/models.py`; the
matching TypeScript types are in `frontend/src/domain/types.ts`. Primary keys are short strings, so the app
can create rows with its own ids and show them right away, before the server replies.

## Tables

| Model | Key fields | Notes |
|---|---|---|
| `Household` | `id`, `name`, `invite_code` | Family members join with the invite code shown on the Family screen. |
| `Member` | `household`, `user?`, `name`, `initial`, `role` (`admin`/`adult`/`kid`), `age?`, `color` | `user` is empty for family members without a login (e.g. young kids). The person who creates the home is the admin. |
| `Floor` | `household`, `name`, `sort_order` | Users can create floors. |
| `Room` | `household`, `floor`, `name`, `icon`, `tint`, `sort_order` | `icon` is the file name of an SVG in `frontend/src/rooms/` (e.g. `oven`). Unknown values show the door icon. |
| `Task` | `household`, `room`, `type`, `name`, `estimate_min`, `archived`, plus the type-specific fields below | One table for all three task types. Deleting a task archives it. |
| `Completion` | `task`, `member`, `completed_at`, `minutes`, `session_id` | The only history. Scores, due states and weekly totals are all calculated from it. |

### Task fields by type

| | Upkeep | Maintenance | One-time |
|---|---|---|---|
| `freq_kind` (`daily`/`weekly`/`monthly`/`every`/`asNeeded`), `freq_n`, `freq_unit` (days/weeks/months) | ✓ | ✓ | |
| `priority` (low/medium/high) | | | ✓ |
| `when_kind` + `when_date` (an **optional** due date; most have none) | | | ✓ |
| `owner` (null = Anyone) | never (database constraint) | optional | optional |

Cleaning sessions (Start cleaning) are kept on the device that started them. The completions they create are
saved to the server and tagged with `session_id`.

## API (`/api/…`, JWT auth like the Recipe App)

- `POST token/`, `POST token/refresh/`: sign in. The access token lasts 1 day. Each refresh also returns a new refresh token valid for 1 year, so regular use keeps people signed in indefinitely. The app only signs someone out if their login is truly invalid, never because of a network or server error.
- `POST register/`: create a login. Sends `name` plus either `householdName` (and `sample: true` to fill in the sample home) or `inviteCode` to join an existing home.
- `GET users/me/`
- `GET|PATCH household/`: everything the app needs in one response: household, `me`, members, floors, rooms, tasks, and completions from the last 400 days.
- `POST household/reset-sample/`: admin only.
- `POST members/` adds a family member without a login. `PATCH members/<id>/` changes a name or color.
- `POST floors/`, `PUT|DELETE rooms/<id>/`, `PUT|DELETE tasks/<id>/` (PUT creates or updates).
- `POST tasks/<id>/toggle/` with `{memberId, dayStart, completionId, sessionId?}` checks a task off for today, or undoes today's check.
- `PATCH completions/<id>/` with `{completedAt}` changes the day a task was done (not in the future). The app uses this when you tap the "Done today" chip or "Change" under Last done in task settings.

The app applies each change on screen first, then sends it to the API. If a request fails, it reloads the
household from the server. It also reloads every 30 seconds and whenever the app comes back to the front,
so check-offs from other phones show up.

## Rules (`frontend/src/domain/schedule.ts`, `session.ts`)

- **Interval:** daily = 1 day, weekly = 7, monthly = 30, every N days/weeks/months = N × 1/7/30.
- **As needed:** never due, not in Today's list or Start cleaning, and doesn't count toward the Clean score. It can still be ticked off, which records when it was last done.
- **Due ratio** = days since last completion ÷ interval. A task that's never been done counts from when it was added, so it comes due after its first cycle.
- **Upkeep chip:** "Done today" / "Due today" / "Tomorrow" / "In N days". The words *late* and *overdue* are never used.
- **Room Clean score:** the average freshness over the room's upkeep only. A task that isn't due yet (ratio < 1) counts as 1; once due it's `clamp(1 − ratio / 2, 0, 1)` — 50% on its due day, 0% once a full extra interval has passed. A room with nothing due is 100%. 75%+ is Clean, 40–74% is Due, under 40% is "Needs care".
- **Maintenance:** "Now" if due within 7 days, otherwise "Future". Rooms show the number due.
- **Suggested tasks:** when adding a room, typical chores for its icon are offered (`frontend/src/domain/suggestions.ts`). Every room gets Tidy up, Sweep floor and Mop floor (Outside gets a patio sweep instead).
- **Start cleaning:** take the most-needed upkeep in the chosen rooms that fits the time, one room at a time, in floor order. Chosen rooms that get no tasks show "None".
- **Family totals:** minutes completed per member since Monday. The top member gets the crown. Tapping a person shows their past 7 days, grouped by day.
- **Starting data:** completions created when a home is set up (sample home: `session_id='sample'`; household import: `'import'`) only set each chore's last-done date. They never count toward Family totals or a person's history.

## Possible next steps

- Edit and remove members, and transfer the admin role.
- Push reminders.
- Room delete and reorder in the UI (the API supports delete).
- Replace polling with live updates (for example Django Channels) if 30-second syncing feels slow.
