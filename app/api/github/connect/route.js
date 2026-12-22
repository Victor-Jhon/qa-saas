import { NextResponse } from "next/server";
import { getAuthenticatedUser, signOAuthState } from "@/lib/github-integration";

export const runtime = "nodejs";

export async function POST(request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: "Entre novamente no QA Hub." }, { status: 401 });
  const clientId = process.env.GITHUB_OAUTH_CLIENT_ID;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  if (!clientId || !process.env.GITHUB_OAUTH_CLIENT_SECRET) {
    return NextResponse.json({ error: "Configure GITHUB_OAUTH_CLIENT_ID e GITHUB_OAUTH_CLIENT_SECRET no servidor." }, { status: 503 });
  }

  const state = crypto.randomUUID();
  const response = NextResponse.json({ url: `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(`${appUrl}/api/github/callback`)}&scope=${encodeURIComponent("repo read:user")}&state=${state}` });
  response.cookies.set("qahub_github_oauth", signOAuthState({ state, userId: user.id }), {
    httpOnly: true,
    secure: new URL(appUrl).protocol === "https:",
    sameSite: "lax",
    path: "/api/github/callback",
    maxAge: 600,
  });
  return response;
}
