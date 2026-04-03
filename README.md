# Viteride Backend (Node.js + Express)

## Quick start

1. Copy `.env.example` to `.env` and fill secret values.
2. Update `.env` with your `MONGODB_URI` (local or Atlas).
3. `npm install`
4. `npm run dev`

### Local MongoDB start (macOS)

- `brew services start mongodb-community@7.0`
- `brew services status mongodb-community@7.0`

### Atlas example URI

`MONGODB_URI=mongodb+srv://<user>:<pass>@mycluster.mongodb.net/viteride?retryWrites=true&w=majority`

## API docs

- Swagger UI: `http://localhost:4000/api/docs`
- Postman collection: `postman_collection.json`

## Architecture

- `src/server.js`: bootstrap
- `src/app.js`: middleware + route wiring
- `src/controllers`: business logic
- `src/routes`: API router definitions
- `src/middleware`: auth + error
- `src/models`: in-memory user/ride store (replace with DB later)

## Auth

- POST `/api/auth/register` body: `name,email,password,role` (user/driver/superadmin)
- POST `/api/auth/login` body: `email,password`

## Secure endpoints

- Bearer token required in `Authorization: Bearer <token>`

## Ride workflow

- POST `/api/rides/request` (user)
- GET `/api/rides/me` (user/driver)
- POST `/api/rides/assign` (superadmin)
- PATCH `/api/rides/status` (user driver superadmin)
- GET `/api/rides/all` (superadmin)
