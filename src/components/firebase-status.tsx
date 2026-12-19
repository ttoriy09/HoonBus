"use client";

import { firebaseProjectId, isFirebaseConfigured } from "@/lib/firebase";

export function FirebaseStatus() {
  return <span>{isFirebaseConfigured ? "FIREBASE CONFIGURED" : `PROJECT · ${firebaseProjectId ?? "SETUP REQUIRED"}`}</span>;
}
