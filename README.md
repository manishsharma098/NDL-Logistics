# NDL Logistics

Fleet and trip records for one company owner and the drivers they assign.

Owners sign in with email and password. Drivers sign in with the mobile number and password the owner sets. There is no public registration page.

## Setup

1. Create a Supabase project and disable public email sign-ups.
2. In Authentication → URL configuration, allow `http://localhost:3000/auth/callback`.
3. Run `supabase/migrations/20261218120000_init.sql` in the SQL editor.
4. Copy `.env.example` to `.env.local` and fill in the project URL, anon key, and service role key.
5. Set `OWNER_EMAIL`, `OWNER_PASSWORD`, `OWNER_NAME`, and `COMPANY_NAME`, then run `npm run provision:owner`.
6. Run `npm run dev` and sign in at `/login`.

The service role key stays on the server. It is used to create driver accounts and to record meter readings after OCR. It is not sent to the browser.

## Trip record

The owner creates every trip. A driver then photographs the empty vehicle, the loading, the starting KM meter, the unloading, and the final KM meter. Gallery upload is not offered for those photos. The trip cannot start or finish until the database checks pass.

Total KM is final KM minus starting KM. A negative result is rejected. A distance above the company review limit stays in review until the owner approves it. Starting KM is locked once the trip is in progress. Low-confidence or corrected meter readings wait for the owner.

OCR uses Tesseract by default. Set `OCR_PROVIDER=http` and `OCR_HTTP_URL` to send the same photo to another service. The expected JSON is `{ "reading": 25450, "confidence": 0.91, "rawText": "25450" }`. A failed read returns no number.

## Location

The web app records departure, delivery, and periodic positions only while the driver keeps the trip page open. It does not track in the background after the browser is closed or the phone locks. The location table accepts a later `android` client for a native driver app.

## Storage

Trip photos and documents are in private buckets. Pages load them with short-lived signed URLs.
# NDL-Logistics
