import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";

initializeApp();
const db = getFirestore();

export const changePasswordSecurely = onCall(
  { region: "asia-northeast3" },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    const uid = request.auth.uid;
    const authTime = Number(request.auth.token.auth_time ?? 0);
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (!authTime || nowSeconds - authTime > 300) {
      throw new HttpsError("failed-precondition", "비밀번호 변경 전 현재 비밀번호로 다시 인증해 주세요.");
    }

    const password = request.data?.newPassword;
    if (typeof password !== "string" || password.length < 12 || password.length > 128) {
      throw new HttpsError("invalid-argument", "새 비밀번호는 12~128자로 설정해 주세요.");
    }

    const day = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const ref = db.collection("passwordChangeLimits").doc(uid);
    const reservation = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.exists ? snap.data() : undefined;
      const count = data?.day === day ? Number(data.count ?? 0) : 0;
      if (count >= 3) throw new HttpsError("resource-exhausted", "하루 비밀번호 변경 한도(3회)를 초과했습니다. 다음 날 다시 시도해 주세요.");
      const nextCount = count + 1;
      tx.set(ref, { day, count: nextCount, updatedAt: FieldValue.serverTimestamp() });
      return nextCount;
    });

    try {
      await getAuth().updateUser(uid, { password });
      return { success: true, changedToday: reservation, remainingToday: 3 - reservation };
    } catch (error) {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists && snap.data()?.day === day && snap.data()?.count === reservation) {
          if (reservation === 1) tx.delete(ref);
          else tx.update(ref, { count: reservation - 1, updatedAt: FieldValue.serverTimestamp() });
        }
      });
      throw new HttpsError("internal", "비밀번호 변경을 완료하지 못했습니다. 다시 인증한 뒤 시도해 주세요.");
    }
  }
);
