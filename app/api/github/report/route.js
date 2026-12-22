import { NextResponse } from "next/server";
import { decryptToken, encryptToken, getAdminClient, getAuthenticatedUser, githubRequest } from "@/lib/github-integration";

export const runtime = "nodejs";

function safeFileName(value) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "execucao";
}

function markdown(execution, projectName) {
  const result = { passou: "Passou", falhou: "Falhou", pendente: "Pendente" }[execution.result] || execution.result;
  return `# Relatório de execução QA\n\n- **Projeto:** ${projectName}\n- **Cenário:** ${execution.test_case_title}\n- **Resultado:** ${result}\n- **Executado em:** ${new Date(execution.executed_at).toISOString()}\n- **Execução QA Hub:** ${execution.id}\n\n## Observações\n\n${execution.observations?.trim() || "Sem observações."}\n`;
}

export async function POST(request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: "Entre novamente no QA Hub." }, { status: 401 });
  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Pedido inválido." }, { status: 400 }); }
  if (typeof body?.executionId !== "string") return NextResponse.json({ error: "Execução inválida." }, { status: 400 });

  try {
    const admin = getAdminClient();
    const { data: execution, error: executionError } = await admin
      .from("test_executions")
      .select("id, test_case_id, test_case_title, result, executed_at, observations, executed_by")
      .eq("id", body.executionId)
      .eq("executed_by", user.id)
      .single();
    if (executionError || !execution) return NextResponse.json({ error: "Execução não encontrada ou sem acesso." }, { status: 404 });

    const { data: testCase, error: testError } = await admin.from("test_cases").select("project_id").eq("id", execution.test_case_id).single();
    if (testError || !testCase) return NextResponse.json({ error: "Projeto da execução não encontrado." }, { status: 404 });
    const { data: project, error: projectError } = await admin.from("projects")
      .select("id, name, owner_id, github_owner, github_repository, github_branch, github_reports_path")
      .eq("id", testCase.project_id).single();
    if (projectError || !project) return NextResponse.json({ error: "Projeto não encontrado." }, { status: 404 });
    if (project.owner_id !== user.id) {
      const { data: membership, error: membershipError } = await admin.from("project_members")
        .select("project_id")
        .eq("project_id", project.id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (membershipError || !membership) return NextResponse.json({ error: "Você não tem mais acesso a este projeto." }, { status: 403 });
    }
    if (!project.github_owner || !project.github_repository) return NextResponse.json({ skipped: true, reason: "repository_not_configured" });

    const { data: connection, error: connectionError } = await admin.from("github_connections")
      .select("encrypted_access_token, encrypted_refresh_token, access_token_expires_at")
      .eq("user_id", project.owner_id).single();
    if (connectionError || !connection) return NextResponse.json({ error: "Conecte sua conta GitHub em Projetos." }, { status: 409 });

    let token = decryptToken(connection.encrypted_access_token);
    if (connection.access_token_expires_at && new Date(connection.access_token_expires_at).getTime() <= Date.now() + 60_000) {
      if (!connection.encrypted_refresh_token) return NextResponse.json({ error: "A autorização GitHub expirou. Reconecte a conta em Projetos." }, { status: 409 });
      const refreshResponse = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: process.env.GITHUB_OAUTH_CLIENT_ID,
          client_secret: process.env.GITHUB_OAUTH_CLIENT_SECRET,
          grant_type: "refresh_token",
          refresh_token: decryptToken(connection.encrypted_refresh_token),
        }),
      });
      const refreshed = await refreshResponse.json();
      if (!refreshResponse.ok || !refreshed.access_token) throw new Error(refreshed.error_description || refreshed.error || "GitHub token refresh failed.");
      token = refreshed.access_token;
      const { error: updateError } = await admin.from("github_connections").update({
        encrypted_access_token: encryptToken(refreshed.access_token),
        encrypted_refresh_token: refreshed.refresh_token ? encryptToken(refreshed.refresh_token) : connection.encrypted_refresh_token,
        access_token_expires_at: refreshed.expires_in ? new Date(Date.now() + Number(refreshed.expires_in) * 1000).toISOString() : null,
        updated_at: new Date().toISOString(),
      }).eq("user_id", project.owner_id);
      if (updateError) throw updateError;
    }
    const path = [project.github_reports_path || "qa-hub/reports", `${safeFileName(execution.executed_at)}-${execution.id}.md`].join("/");
    const content = Buffer.from(markdown(execution, project.name)).toString("base64");
    await githubRequest(token, `/repos/${encodeURIComponent(project.github_owner)}/${encodeURIComponent(project.github_repository)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, {
      method: "PUT",
      body: JSON.stringify({ message: `qa: relatório ${execution.result} (${execution.test_case_title})`, content, branch: project.github_branch || "main" }),
    });
    return NextResponse.json({ success: true, path });
  } catch (error) {
    console.error("GitHub report publish failed:", error.message);
    const message = error.status === 404
      ? "A execução foi salva, mas o GitHub não encontrou o repositório ou a branch. Confira owner, nome do repositório e branch no projeto, e confirme que a conta GitHub conectada tem acesso."
      : "A execução foi salva, mas o relatório não pôde ser publicado no GitHub.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
