# Local development — HOONIVERSE

## 1. Requirements

- Node.js 20.9 or newer
- npm
- Access to the HOONIVERSE Firebase project

## 2. Configure environment

Copy `.env.example` to `.env.local` and fill in the Firebase Web App configuration from Firebase Console → Project settings → General → Your apps.

The known Project ID is:

```text
hooniverse-6dc53
```

The Project ID alone does not complete Firebase initialization. Create/register a Web App in this Firebase project and copy its Web App configuration values into `.env.local`. These browser configuration values are not service-account credentials. Never put a service-account private key in a `NEXT_PUBLIC_*` variable or commit it to Git.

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
