# NoBroker API

## Configuration

Copy `.env.example` to `.env` and set `MONGODB_URI`, both JWT secrets, and
`ADMIN_SETUP_KEY` to private values. Use separate, randomly generated values
for `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET`. Keep `.env` out of source
control. User access and refresh token lifetimes are configured by
`ACCESS_TOKEN_EXPIRY` and `REFRESH_TOKEN_EXPIRY`.

The user model hashes passwords with bcrypt on save and provides
`isPasswordCorrect`, `generateAccessToken`, and `generateRefreshToken` methods.
Password and refresh-token fields are excluded from normal query results.

## Admin authentication

Create the initial admin exactly once using the setup key:

```http
POST /api/v1/admin/auth/setup
x-admin-setup-key: <ADMIN_SETUP_KEY>
Content-Type: application/json

{"username":"admin","password":"a-long-password"}
```

Admin passwords must be 8-72 UTF-8 bytes and are stored as bcrypt hashes.
Sign in at `POST /api/v1/admin/auth/login` with the same JSON fields; the
response contains a JWT valid for one day. Send it in the
`Authorization: Bearer YOUR_JWT` header when creating properties.

## Properties

- `GET /api/v1/properties` lists properties, newest first. Supports `page`,
  `limit` (maximum 100), `search` (matches name, location, or home type),
  `location` (location-only match), `minRent`, and `maxRent` query parameters.
- `GET /api/v1/properties/:id` returns one property.
- `POST /api/v1/properties` creates a property and requires an admin JWT.
- `PATCH /api/v1/properties/:id/contact` lets the listing admin add or update
  that property's phone number.

The create request accepts `name`, `location`, `furnishing`, `apartment_type`,
`water_supply`, `floor`, `gate_security`, `bathroom`, `preferred_tenant`,
`parking`, `rent`, `deposit`, and required `contactPhone`. Owner contact
details are returned from the property detail endpoint only to an authenticated
user or admin; public search results omit phone numbers.

## Renter accounts

- `POST /api/v1/users/auth/register` creates a user account. Provide `fullName`,
  `username`, `email`, and `password`.
- `POST /api/v1/users/auth/login` accepts `identifier` (username or email) and
  `password`, and returns an access token.
- `POST /api/v1/users/auth/refresh` rotates the HttpOnly refresh-token cookie.
- `POST /api/v1/users/auth/logout` revokes the refresh token and clears its
  cookie.

The React app provides user registration/login and reveals owner phone numbers
only after sign-in. Admin access remains separate from renter accounts. Refresh
token signing requires `REFRESH_TOKEN_SECRET`; access and refresh token expiry
use `ACCESS_TOKEN_EXPIRY` and `REFRESH_TOKEN_EXPIRY`.

For deployment, set `CORS_ORIGIN` on Render to a comma-separated allowlist of
frontend origins, including `https://nobroker-weld.vercel.app` and any local
development origin you use. Re-deploy the backend after changing it.

## Frontend

The React/Vite app lives in `client/`. Start the API from `server/` with
`npm run dev`, then start the frontend from `client/` with `npm run dev`.
Vite reads the backend port from `server/.env`; set `API_PORT` or
`API_PROXY_TARGET` in the environment to override it. Production builds point
to `https://nobroker-z6k0.onrender.com/api/v1`.
To serve the built frontend from Express, run `npm run build` in `client/`
first; Express serves the generated `client/dist` directory.
