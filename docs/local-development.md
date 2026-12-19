# Local development — HOONIVERSE

## 1. Requirements

- Node.js 20.9 or newer
- npm
- Access to the HOONIVERSE Firebase project

## 2. Configure environment

Copy `.env.example` to `.env.local`. The supplied Firebase Web App configuration is now prefilled in `.env.example`; keep the values aligned with Firebase Console → Project settings → General → Your apps.

The Firebase Web App configuration for project `hooniverse-6dc53` is prefilled in `.env.example`. The browser Firebase API key is part of the public web-app configuration, not an Admin credential; configure API restrictions and allowed website referrers in Google Cloud when the production domain is known. Never put a service-account private key in a `NEXT_PUBLIC_*` variable or commit it to Git.

## 3. Install and run

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## 4. Current implementation status

- Next.js app shell and responsive HOONIVERSE landing UI are in place.
- Firebase Web SDK initialization is prepared and remains inactive until the Web App configuration is supplied.
- Firestore and Storage rules currently deny all access. This is intentional; do not loosen them until authenticated, owner-scoped flows are implemented and tested.
- Sign-in, uploads, Firestore CRUD, creator dashboard data, and production deployment are not yet implemented.

## 5. Billing safety

Do not enable paid services or change the Firebase billing plan as part of local setup. Firebase App Hosting and Storage usage may require Blaze billing. Have an adult account owner review billing, budgets and usage alerts before any paid-plan change.
