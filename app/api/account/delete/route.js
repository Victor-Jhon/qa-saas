import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const authOptions = {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false,
  },
};

function isMissingEvidenceColumn(error) {
  return ["42703", "PGRST204"].includes(error?.code)
    && String(error?.message || error?.details || "").includes("evidence_image_path");
}

export async function POST(request) {
  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return NextResponse.json({ error: "Sua sessão não foi validada." }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }

  if (typeof body?.password !== "string" || !body.password) {
    return NextResponse.json({ error: "Digite sua senha para confirmar a exclusão." }, { status: 400 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const adminKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !adminKey) {
    console.error("Exclusão de conta não configurada: faltam variáveis Supabase no servidor.");
    return NextResponse.json({ error: "A exclusão de conta ainda não está configurada." }, { status: 503 });
  }

  const authClient = createClient(supabaseUrl, anonKey, authOptions);
  const { data: authData, error: authError } = await authClient.auth.getUser(accessToken);
  if (authError || !authData.user?.email) {
    return NextResponse.json({ error: "Sua sessão expirou. Entre novamente e tente outra vez." }, { status: 401 });
  }

  const { data: verifiedData, error: passwordError } = await authClient.auth.signInWithPassword({
    email: authData.user.email,
    password: body.password,
  });
  if (passwordError || verifiedData?.user?.id !== authData.user.id) {
    return NextResponse.json({ error: "A senha está incorreta." }, { status: 401 });
  }

  const adminClient = createClient(supabaseUrl, adminKey, authOptions);
  const { data: ownedProjects, error: ownedProjectsError } = await adminClient
    .from("projects")
    .select("id")
    .eq("owner_id", authData.user.id);
  if (ownedProjectsError) {
    console.error("Falha ao consultar projetos da conta para exclusÃ£o:", ownedProjectsError.message);
    return NextResponse.json({ error: "NÃ£o foi possÃ­vel preparar a exclusÃ£o da conta." }, { status: 500 });
  }

  const ownedProjectIds = (ownedProjects || []).map((project) => String(project.id));
  let ownedCaseIds = [];
  if (ownedProjectIds.length) {
    const { data: ownedCases, error: ownedCasesError } = await adminClient
      .from("test_cases")
      .select("id")
      .in("project_id", ownedProjectIds);
    if (ownedCasesError) {
      console.error("Falha ao consultar cenÃ¡rios da conta para exclusÃ£o:", ownedCasesError.message);
      return NextResponse.json({ error: "NÃ£o foi possÃ­vel preparar a exclusÃ£o da conta." }, { status: 500 });
    }
    ownedCaseIds = (ownedCases || []).map((testCase) => testCase.id);
  }

  const evidencePaths = new Set();
  const { data: ownExecutions, error: ownExecutionsError } = await adminClient
    .from("test_executions")
    .select("evidence_image_path")
    .eq("executed_by", authData.user.id)
    .not("evidence_image_path", "is", null);
  const evidenceColumnMissing = isMissingEvidenceColumn(ownExecutionsError);
  if (ownExecutionsError && !evidenceColumnMissing) {
    console.error("Falha ao consultar evidÃªncias da conta para exclusÃ£o:", ownExecutionsError.message);
    return NextResponse.json({ error: "NÃ£o foi possÃ­vel preparar a exclusÃ£o da conta." }, { status: 500 });
  }
  for (const execution of evidenceColumnMissing ? [] : (ownExecutions || [])) {
    if (execution.evidence_image_path) evidencePaths.add(execution.evidence_image_path);
  }

  if (!evidenceColumnMissing && ownedCaseIds.length) {
    const { data: projectExecutions, error: projectExecutionsError } = await adminClient
      .from("test_executions")
      .select("evidence_image_path")
      .in("test_case_id", ownedCaseIds)
      .not("evidence_image_path", "is", null);
    if (projectExecutionsError) {
      console.error("Falha ao consultar evidÃªncias de projetos da conta:", projectExecutionsError.message);
      return NextResponse.json({ error: "NÃ£o foi possÃ­vel preparar a exclusÃ£o da conta." }, { status: 500 });
    }
    for (const execution of projectExecutions || []) {
      if (execution.evidence_image_path) evidencePaths.add(execution.evidence_image_path);
    }
  }

  if (evidencePaths.size) {
    const evidenceBucket = adminClient.storage.from("execution-evidence");
    const paths = [...evidencePaths];
    for (let index = 0; index < paths.length; index += 100) {
      const { error: evidenceError } = await evidenceBucket.remove(paths.slice(index, index + 100));
      if (evidenceError) {
        console.error("Falha ao remover evidÃªncias de execuÃ§Ã£o:", evidenceError.message);
        return NextResponse.json({ error: "NÃ£o foi possÃ­vel remover as imagens de evidÃªncia da conta." }, { status: 500 });
      }
    }
  }

  const bucket = adminClient.storage.from("profile-photos");
  const { data: files, error: listError } = await bucket.list(authData.user.id, { limit: 1000 });
  if (listError) {
    console.error("Falha ao listar fotos da conta para exclusão:", listError.message);
    return NextResponse.json({ error: "Não foi possível preparar a exclusão da conta." }, { status: 500 });
  }

  const photoPaths = (files || []).map((file) => `${authData.user.id}/${file.name}`);
  if (photoPaths.length) {
    const { error: photoError } = await bucket.remove(photoPaths);
    if (photoError) {
      console.error("Falha ao remover fotos da conta:", photoError.message);
      return NextResponse.json({ error: "Não foi possível remover a foto da conta." }, { status: 500 });
    }
  }

  const { error: dataError } = await adminClient.rpc("delete_account_data", {
    p_user_id: authData.user.id,
  });
  if (dataError) {
    console.error("Falha ao remover dados da conta:", dataError.message);
    return NextResponse.json({ error: "Não foi possível remover os dados da conta. A conta permanece ativa." }, { status: 500 });
  }

  const { error: deleteError } = await adminClient.auth.admin.deleteUser(authData.user.id);
  if (deleteError) {
    console.error("Falha ao excluir usuário do Supabase Auth:", deleteError.message);
    return NextResponse.json({ error: "Os projetos foram removidos, mas não foi possível finalizar a exclusão da conta. Tente novamente." }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
