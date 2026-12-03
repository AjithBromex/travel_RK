import { NextResponse, type NextRequest } from "next/server";
import {
  verifyUserAccessServer,
  resolveActiveLoginEmailServer,
  checkEmailForAliasRegistrationServer,
} from "@/lib/firebase/server-admin";
import { invalidateAdminStoreCache } from "@/lib/admin/store";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      uid,
      email,
      idToken,
      isRegistration,
      displayEmail,
      displayName,
      username,
      role,
    } = body;

    // Validate that the session payload contains legitimate user identifier
    if (!uid && !email && !idToken) {
      return NextResponse.json(
        { error: "Authentication credentials or user identification required to initialize session." },
        { status: 400 }
      );
    }

    // Verify user is active and has NOT been deleted, blocked, or revoked by admin
    const access = await verifyUserAccessServer({
      uid,
      email,
      idToken,
      isRegistration: Boolean(isRegistration),
      displayEmail: displayEmail ? String(displayEmail) : undefined,
      displayName: displayName ? String(displayName) : undefined,
      username: username ? String(username) : undefined,
      role: role ? String(role) : undefined,
    });
    if (isRegistration && access.allowed) {
      invalidateAdminStoreCache("users");
    }
    if (!access.allowed) {
      const deniedRes = NextResponse.json(
        { error: access.reason || "This account has been deleted or disabled by the administrator." },
        { status: 403 }
      );
      deniedRes.cookies.set("firebase_auth", "", {
        path: "/",
        maxAge: 0,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      });
      return deniedRes;
    }

    const res = NextResponse.json({ ok: true });
    // 7 days expiration
    const maxAge = 60 * 60 * 24 * 7;
    res.cookies.set("firebase_auth", "true", {
      path: "/",
      maxAge,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      httpOnly: false, // Allows both client and server to verify session
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Failed to set session" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { action, identifier, email, username } = body;

    if (action === "resolve_login") {
      const resolved = await resolveActiveLoginEmailServer(String(identifier || ""));
      return NextResponse.json(resolved);
    }

    if (action === "check_registration") {
      const result = await checkEmailForAliasRegistrationServer({
        email: String(email || ""),
        username: username ? String(username) : undefined,
      });
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "Unknown auth action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Auth resolution failed" }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const res = NextResponse.json({ ok: true });
    res.cookies.set("firebase_auth", "", {
      path: "/",
      maxAge: 0,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Failed to clear session" }, { status: 500 });
  }
}
