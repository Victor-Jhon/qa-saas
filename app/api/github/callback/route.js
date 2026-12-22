import { NextResponse } from "next/server";
import { encryptToken, getAdminClient, githubRequest, verifyOAuthState } from "@/lib/github-integration";

export const runtime = "nodejs";

export async function GET(request) {
  const url = new URL(request.url);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || url.origin;
  const cookie = request.cookies.get("qahub_github_oauth")?.value;
  const oauthState = verifyOAuthState(cookie);
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const redirect = (status) => {
    const response = NextResponse.redirect(new URL(`/projects?github=${status}`, appUrl));
    response.cookies.delete("qahub_github_oauth");
    return response;
  };
  if (!oauthState?.userId || !state || state !== oauthState.state || !code) return redirect("error");

  try {
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: process.env.GITHUB_OAUTH_CLIENT_ID, client_secret: process.env.GITHUB_OAUTH_CLIENT_SECRET, code }),
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) throw new Error(tokenData.error || "GitHub authorization failed.");
    const githubUser = await githubRequest(tokenData.access_token, "/user");
    const admin = getAdminClient();
    const { error } = await admin.from("github_connections").upsert({
      user_id: oauthState.userId,
      github_login: githubUser.login,
      encrypted_access_token: encryptToken(tokenData.access_token),
      encrypted_refresh_token: tokenData.refresh_token ? encryptToken(tokenData.refresh_token) : null,
      access_token_expires_at: tokenData.expires_in
        ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString()
        : null,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    return redirect("connected");
  } catch (error) {
    console.error("GitHub OAuth callback failed:", error.message);
    return redirect("error");
  }
}
