import { NextResponse } from "next/server";
import { decryptToken, encryptToken, getAdminClient, getAuthenticatedUser, githubRequest } from "@/lib/github-integration";

export const runtime = "nodejs";

function safePathPart(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "sem-pasta";
}

function markdown(project, folderName, cases, executions, sentAt) {
  const results = { passou: "Passou", falhou: "Falhou", pendente: "Pendente" };
  const byCase = new Map();
  for (const execution of executions) {
    const list = byCase.get(execution.test_case_id) || [];
    list.push(execution);
    byCase.set(execution.test_case_id, list);
  }
  const lines = [
    `# Histórico de testes — ${folderName}`,
    "",
    `- **Projeto:** ${project.name}`,
    `- **Pasta de testes:** ${folderName}`,
    `- **Enviado ao GitHub em:** ${sentAt}`,
    `- **Cenários:** ${cases.length}`,
    `- **Execuções:** ${executions.length}`,
  ];
  for (const testCase of cases) {
    lines.push("", `## ${testCase.title}`, "");
    const history = byCase.get(testCase.id) || [];
    if (!history.length) {
      lines.push("_Nenhuma execução registrada._");
      continue;
    }
    for (const execution of history) {
      lines.push(
        `### ${results[execution.result] || execution.result} — ${new Date(execution.executed_at).toISOString()}`,
        "",
        execution.observations?.trim() || "Sem observações.",
      );
    }
  }
  return `${lines.join("\n")}\n`;
}

export async function POST(request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: "Entre novamente no QA Hub." }, { status: 401 });
  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Pedido inválido." }, { status: 400 }); }
  if (typeof body?.projectId !== "string") return NextResponse.json({ error: "Projeto inválido." }, { status: 400 });

  try {
    const admin = getAdminClient();
    const { data: project, error: projectError } = await admin.from("projects")
      .select("id, name, owner_id, github_owner, github_repository, github_branch, github_reports_path")
      .eq("id", body.projectId).single();
    if (projectError || !project) return NextResponse.json({ error: "Projeto não encontrado." }, { status: 404 });
    if (project.owner_id !== user.id) {
      const { data: membership } = await admin.from("project_members").select("project_id")
        .eq("project_id", project.id).eq("user_id", user.id).maybeSingle();
      if (!membership) return NextResponse.json({ error: "Você não tem acesso a este projeto." }, { status: 403 });
    }
    if (!project.github_owner || !project.github_repository) return NextResponse.json({ error: "Configure o repositório GitHub nas opções do projeto." }, { status: 409 });

    const { data: cases, error: casesError } = await admin.from("test_cases")
      .select("id, title, folder_name").eq("project_id", project.id).order("title", { ascending: true });
    if (casesError) throw casesError;
    const caseIds = (cases || []).map((testCase) => testCase.id);
    let executions = [];
    if (caseIds.length) {
      const { data, error } = await admin.from("test_executions")
        .select("id, test_case_id, result, executed_at, observations")
        .in("test_case_id", caseIds).order("executed_at", { ascending: true });
      if (error) throw error;
      executions = data || [];
    }

    const groups = new Map();
    for (const testCase of cases || []) {
      const name = testCase.folder_name?.trim() || "Sem pasta";
      const group = groups.get(name) || [];
      group.push(testCase);
      groups.set(name, group);
    }
    if (!groups.size) return NextResponse.json({ error: "Este projeto ainda não tem cenários para publicar." }, { status: 409 });

    const { data: connection, error: connectionError } = await admin.from("github_connections")
      .select("encrypted_access_token, encrypted_refresh_token, access_token_expires_at")
      .eq("user_id", project.owner_id).single();
    if (connectionError || !connection) return NextResponse.json({ error: "Conecte a conta GitHub do proprietário em Projetos." }, { status: 409 });
    let token = decryptToken(connection.encrypted_access_token);
    if (connection.access_token_expires_at && new Date(connection.access_token_expires_at).getTime() <= Date.now() + 60_000) {
      if (!connection.encrypted_refresh_token) return NextResponse.json({ error: "A autorização GitHub expirou. Reconecte a conta." }, { status: 409 });
      const refreshResponse = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ client_id: process.env.GITHUB_OAUTH_CLIENT_ID, client_secret: process.env.GITHUB_OAUTH_CLIENT_SECRET, grant_type: "refresh_token", refresh_token: decryptToken(connection.encrypted_refresh_token) }),
      });
      const refreshed = await refreshResponse.json();
      if (!refreshResponse.ok || !refreshed.access_token) throw new Error(refreshed.error_description || refreshed.error || "GitHub token refresh failed.");
      token = refreshed.access_token;
      const { error } = await admin.from("github_connections").update({
        encrypted_access_token: encryptToken(refreshed.access_token),
        encrypted_refresh_token: refreshed.refresh_token ? encryptToken(refreshed.refresh_token) : connection.encrypted_refresh_token,
        access_token_expires_at: refreshed.expires_in ? new Date(Date.now() + Number(refreshed.expires_in) * 1000).toISOString() : null,
        updated_at: new Date().toISOString(),
      }).eq("user_id", project.owner_id);
      if (error) throw error;
    }

    const now = new Date();
    const sentAt = now.toISOString();
    const stamp = sentAt.replace(/[-:]/g, "").replace("T", "-").replace(/\.\d{3}Z$/, "Z");
    const basePath = project.github_reports_path || "qa-hub/reports";
    const paths = [];
    for (const [folderName, folderCases] of groups) {
      const folderExecutions = executions.filter((execution) => folderCases.some((testCase) => testCase.id === execution.test_case_id));
      const path = [basePath, safePathPart(project.name), safePathPart(folderName), `historico-${stamp}.md`].join("/");
      const content = Buffer.from(markdown(project, folderName, folderCases, folderExecutions, sentAt)).toString("base64");
      await githubRequest(token, `/repos/${encodeURIComponent(project.github_owner)}/${encodeURIComponent(project.github_repository)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, {
        method: "PUT",
        body: JSON.stringify({ message: `qa: histórico ${folderName} (${sentAt})`, content, branch: project.github_branch || "main" }),
      });
      paths.push(path);
    }
    return NextResponse.json({ success: true, sentAt, paths });
  } catch (error) {
    console.error("GitHub project history publish failed:", error.message);
    return NextResponse.json({ error: error.status === 404
      ? "O GitHub não encontrou o repositório ou a branch configurada. Confira as opções do projeto."
      : "Não foi possível publicar o histórico no GitHub." }, { status: 502 });
  }
}
