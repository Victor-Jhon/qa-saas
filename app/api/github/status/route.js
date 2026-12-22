import { NextResponse } from "next/server";
import { getAdminClient, getAuthenticatedUser } from "@/lib/github-integration";

export const runtime = "nodejs";

export async function GET(request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: "Entre novamente no QA Hub." }, { status: 401 });
  const { data, error } = await getAdminClient().from("github_connections").select("github_login").eq("user_id", user.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Não foi possível consultar a conexão GitHub." }, { status: 500 });
  return NextResponse.json({ githubLogin: data?.github_login || null });
}
