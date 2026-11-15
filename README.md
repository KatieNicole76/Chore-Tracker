# Our Home: family chore tracker

A Django + Postgres API (hosted on Railway) and a mobile-first React + TypeScript + Vite frontend, set up like the Recipe App.

```
Chore Tracker/
├── manage.py, Procfile, requirements.txt   Django API (deploys to Railway)
├── choreapp/                               settings, urls
├── chores/                                 models, API views, sample seed, tests
├── frontend/                               React app (deploys to Netlify or similar)
└── docs/DATA_MODEL.md                      data model and rules
```

## Run locally

Backend (SQLite locally; first time only: create the venv and install):

```bash
python -m venv venv
venv/Scripts/python -m pip install -r requirements.txt
cp .env.example .env        # then set SECRET_KEY
venv/Scripts/python manage.py migrate
venv/Scripts/python manage.py runserver 127.0.0.1:8010
```

Frontend (`frontend/.env.development` sets `VITE_API_URL=http://localhost:8010`):

```bash
cd frontend
npm install
npm run dev
```

Open the app, choose **New home** and tick "Start with sample rooms and chores".
Family members join with the invite code on the Family screen. Run the backend tests with `venv/Scripts/python manage.py test chores`.

## Load your family's data

Instead of adding everything in the app by hand, describe your home in one file and import it.

1. Copy `household.example.yaml` to `household.yaml`. It's in `.gitignore`, so your family's details never go into git.
2. Fill in members, floors, rooms and chores. The comments at the top of the example explain each field
   (`every: 3 days`, `minutes: 1 h`, `last_done: yesterday`, `owner: Leo`, ...).
3. Try it locally first:

   ```bash
   venv/Scripts/python manage.py import_household household.yaml --dry-run
   venv/Scripts/python manage.py import_household household.yaml
   ```

4. Import into Railway's database. In Railway, open the **Postgres** service → **Variables** and copy
   `DATABASE_PUBLIC_URL`. Then run the same command from your computer with that URL:

   ```bash
   DATABASE_URL="<paste DATABASE_PUBLIC_URL here>" venv/Scripts/python manage.py import_household household.yaml --dry-run
   DATABASE_URL="<paste DATABASE_PUBLIC_URL here>" venv/Scripts/python manage.py import_household household.yaml
   ```

   (Deploy the API once first, so the tables exist.)

- The command prints the household's **invite code** and a **temporary password** for each new login that has no
  password in the file. Share those with your family. They can change it on the Family screen (**Change password**).
- Running it again after editing the file updates things with the same names. It never deletes anything; remove things in the app.
- The household is found through the logins in the file. If one of those usernames already exists, its household is
  updated. Otherwise a new household is created.

## Room icons

Room icons are the SVG files in `frontend/src/rooms/`. To add one, drop an SVG into that folder: it shows up in the
New room picker automatically, and its file name becomes the icon's key. Black SVGs from any source work, filled or
outlined. When the app loads, it evens each icon out: it trims the empty space, then adjusts the lines toward one
common thickness (`TARGET_WEIGHT` in `frontend/src/ui/roomIcons.ts`). Give an icon a friendlier tooltip name in
`LABELS` in the same file.

## Deploy

**Railway (API + Postgres)**
1. New project → deploy from this repo (root directory = repo root). The `Procfile` runs migrations, collects static files and starts gunicorn.
2. Add a **Postgres** database and link it to the service. Railway sets `DATABASE_URL` automatically.
3. Variables: `SECRET_KEY`, `DEBUG=False`, `ALLOWED_HOSTS=<your-api>.up.railway.app`,
   `CSRF_TRUSTED_ORIGINS=https://<your-api>.up.railway.app`, `CORS_EXTRA_ORIGINS=https://<your-frontend-domain>`.
4. Optional: `railway run python manage.py createsuperuser` for `/admin/`.

**Frontend (Netlify, like the Recipe App)**: base directory `frontend`, build command `npm run build`, publish `frontend/dist`,
and the env var `VITE_API_URL=https://<your-api>.up.railway.app`. `public/_redirects` handles client-side routes.
