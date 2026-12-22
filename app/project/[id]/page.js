"use client";

import { useCallback, useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { ListChecks, CircleCheck, CircleX, Clock3, Trash2, Plus, History, ExternalLink, Info, X, Folder, ChevronDown, Pencil, UploadCloud } from "lucide-react";

function renderDescriptionLinks(text) {
  return (text || "").split(/(https?:\/\/[^\s]+)/gi).map((part, index) => (
    /^https?:\/\//i.test(part)
      ? <a key={`${index}-${part}`} href={part} target="_blank" rel="noopener noreferrer" className="text-blue-300 underline decoration-blue-300/40 underline-offset-2 hover:text-blue-200">{part}</a>
      : <span key={index}>{part}</span>
  ));
}

export default function ProjectPage() {
  const params = useParams();
  const projectId = params.id;

  const [tests, setTests] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [title, setTitle] = useState("");
  const [folderName, setFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [collapsedFolders, setCollapsedFolders] = useState({});
  const [notes, setNotes] = useState(""); // ✅ corrigido
  const [isOpen, setIsOpen] = useState(false);
  const [project, setProject] = useState(null);
  const [showProjectInfo, setShowProjectInfo] = useState(false);
  const [projectError, setProjectError] = useState("");
  const [testsError, setTestsError] = useState("");
  const [historyAvailable, setHistoryAvailable] = useState(false);
  const [checkingHistory, setCheckingHistory] = useState(true);
  const [historyNotice, setHistoryNotice] = useState("");
  const [publishingHistory, setPublishingHistory] = useState(false);
  const router = useRouter();

  const checkHistoryAvailability = useCallback(async () => {
    const { error } = await supabase
      .from("test_executions")
      .select("id")
      .limit(1);

    setHistoryAvailable(!error);
    setCheckingHistory(false);
    if (error) {
      setHistoryNotice(`Não foi possível consultar o histórico: ${error.message}`);
    } else {
      setHistoryNotice("");
    }
  }, []);

  const fetchTests = useCallback(async () => {
    const { data, error } = await supabase
  .from("test_cases")
  .select("*")
  .eq("project_id", projectId)
  .order("created_at", { ascending: true }); // 🔥 aqui
    if (error) {
      setTestsError(`Não foi possível carregar os cenários: ${error.message}`);
      return;
    }

    setTestsError("");
    setTests(data || []);
  }, [projectId]);

  const fetchProject = useCallback(async () => {
    const [{ data, error }, { data: userData }] = await Promise.all([
      supabase.from("projects").select("*").eq("id", projectId).single(),
      supabase.auth.getUser(),
    ]);

    if (error) {
      setProjectError(`Não foi possível carregar o projeto: ${error.message}`);
      return;
    }

    setProjectError("");
    setCurrentUserId(userData.user?.id || null);
    setProject(data);
  }, [projectId]);

  useEffect(() => {
    Promise.resolve().then(() => Promise.all([
      fetchTests(),
      fetchProject(),
      checkHistoryAvailability(),
    ]));
  }, [fetchTests, fetchProject, checkHistoryAvailability]);

  async function addTest() {
    if (!title) return;

    const { error } = await supabase.from("test_cases").insert([
      {
        title,
        notes,
        folder_name: folderName.trim() || null,
        project_id: projectId,
        status: "pendente",
      },
    ]);

    if (error) {
      alert(`Não foi possível criar o cenário: ${error.message}`);
      return;
    }

    setTitle("");
    setNotes("");
    setFolderName("");
    setCreatingFolder(false);
    setIsOpen(false);
    await fetchTests();
  }

  // 🔥 clicar no teste = editar observação
  async function editNotes(test) {
    const newNotes = prompt("Observações:", test.notes || "");
    if (newNotes === null) return;

    const { error } = await supabase
      .from("test_cases")
      .update({ notes: newNotes })
      .eq("id", test.id);

    if (error) {
      alert(`Não foi possível salvar as observações: ${error.message}`);
      return;
    }

    await fetchTests();
  }

  async function deleteTest(id) {
    if (!confirm("Excluir teste?")) return;

    const { data, error } = await supabase
      .from("test_cases")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      alert(`Não foi possível excluir o cenário. Se houver execuções vinculadas, o banco bloqueia a exclusão para preservar o histórico. Detalhe: ${error.message}`);
      return;
    }
    if (!data) {
      alert("O cenário não foi excluído. Ele pode não existir ou sua conta não ter permissão.");
      return;
    }

    await fetchTests();
  }

  async function updateStatus(id, status) {
    if (!historyAvailable) {
      alert(historyNotice || "O histórico está indisponível; o status não foi alterado.");
      return;
    }

    const test = tests.find((item) => item.id === id);
    const { error } = await supabase.from("test_executions").insert({
      test_case_id: id,
      test_case_title: test?.title || "Cenário de teste",
      result: status,
    });

    if (error) {
      alert(`Não foi possível registrar a execução: ${error.message}`);
      return;
    }

    await fetchTests();
  }

  async function publishProjectHistory() {
    let { data } = await supabase.auth.getSession();
    let token = data.session?.access_token;
    if (!token) {
      const refreshed = await supabase.auth.refreshSession();
      token = refreshed.data.session?.access_token;
    }
    if (!token) return alert("Sua sessão do QA Hub expirou. Entre novamente e tente publicar.");
    setPublishingHistory(true);
    try {
      const response = await fetch("/api/github/project-reports", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ projectId }),
      });
      const result = await response.json();
      if (!response.ok) return alert(result.error || "Não foi possível publicar o histórico.");
      alert(`Históricos publicados no GitHub em ${new Date(result.sentAt).toLocaleString("pt-BR")}. ${result.paths.length} pasta(s) enviada(s).`);
    } catch {
      alert("Não foi possível publicar o histórico no GitHub.");
    } finally {
      setPublishingHistory(false);
    }
  }

  // ✅ métricas corrigidas
  const passed = tests.filter((t) => t.status?.toLowerCase() === "passou").length;
  const failed = tests.filter((t) => t.status?.toLowerCase() === "falhou").length;
  const pending = tests.filter((t) => t.status?.toLowerCase() === "pendente").length;
  const folderNames = [...new Set(tests.map((test) => test.folder_name?.trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));
  const folderGroups = Object.entries(tests.reduce((groups, test) => {
    const name = test.folder_name?.trim() || "Sem pasta";
    groups[name] = [...(groups[name] || []), test];
    return groups;
  }, {})).map(([name, items]) => ({ name, items }))
    .sort((a, b) => a.name === "Sem pasta" ? 1 : b.name === "Sem pasta" ? -1 : a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));

  return (
    <div>

      {/* HEADER */}
      <div className="mb-7 border-b border-white/[.08] pb-5 flex flex-wrap items-center gap-3">
        <div className="bg-blue-400/10 text-blue-200 border border-blue-300/10 w-10 h-10 flex items-center justify-center rounded-xl">
          📁
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            {project?.name || "Carregando..."}
          </h1>
          <p className="text-slate-500 text-sm">
            Gerencie seus casos de teste
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setShowProjectInfo(true)} className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200"><Info size={13} /> Descrição do projeto</button>
            {project?.project_url && <a href={project.project_url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 truncate text-xs text-blue-300 hover:text-blue-200 hover:underline"><ExternalLink size={13} className="shrink-0" /> <span className="truncate">Abrir projeto</span></a>}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {project?.github_owner && project?.github_repository && <button
            type="button"
            onClick={publishProjectHistory}
            disabled={publishingHistory}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-blue-300/15 bg-blue-300/[.05] px-3 text-xs font-medium text-blue-200 transition hover:bg-blue-300/10 disabled:cursor-wait disabled:opacity-50"
          ><UploadCloud size={14} /> {publishingHistory ? "Enviando..." : "Enviar históricos"}</button>}
          {project?.owner_id === currentUserId && <button
            type="button"
            onClick={() => router.push(`/projects?edit=${encodeURIComponent(project.id)}`)}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/[.1] px-3 text-xs font-medium text-slate-300 transition hover:bg-white/[.05] hover:text-white"
          ><Pencil size={14} /> Editar projeto</button>}
        </div>
      </div>

      {project && showProjectInfo && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4" onClick={() => setShowProjectInfo(false)}>
        <section role="dialog" aria-modal="true" aria-labelledby="project-description-title" className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#111a29] p-5 text-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
          <div className="mb-4 flex items-start justify-between gap-3">
            <div><h2 id="project-description-title" className="text-lg font-semibold">Sobre {project.name}</h2><p className="mt-1 text-xs text-slate-400">Descrição e link do projeto</p></div>
            <button type="button" onClick={() => setShowProjectInfo(false)} aria-label="Fechar" className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-white/[.06] hover:text-white"><X size={16} /></button>
          </div>
          <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-300">{project.description ? renderDescriptionLinks(project.description) : "Nenhuma descrição cadastrada para este projeto."}</p>
          {project.project_url ? <a href={project.project_url} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex max-w-full items-center gap-2 rounded-lg border border-blue-300/15 bg-blue-300/[.06] px-3 py-2 text-sm text-blue-200 hover:bg-blue-300/[.1]"><ExternalLink size={14} className="shrink-0" /><span className="truncate">{project.project_url}</span></a> : <p className="mt-4 text-xs text-slate-500">Nenhum link foi cadastrado.</p>}
          <div className="mt-5 flex justify-end"><button type="button" onClick={() => setShowProjectInfo(false)} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/[.04]">Continuar para o projeto</button></div>
        </section>
      </div>}

      {/* MÉTRICAS */}
      <div className="mb-9 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex items-center gap-3 rounded-2xl border border-white/[.08] bg-[#0f1724] p-4 sm:p-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-400/10 text-blue-200"><ListChecks size={19} /></span>
          <div><p className="text-2xl font-semibold leading-none text-white">{tests.length}</p><p className="mt-1.5 text-xs text-slate-500">Total de cenários</p></div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/15 bg-emerald-400/[.035] p-4 sm:p-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300"><CircleCheck size={19} /></span>
          <div><p className="text-2xl font-semibold leading-none text-white">{passed}</p><p className="mt-1.5 text-xs text-emerald-200/70">Passaram</p></div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-rose-400/15 bg-rose-400/[.035] p-4 sm:p-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-400/10 text-rose-300"><CircleX size={19} /></span>
          <div><p className="text-2xl font-semibold leading-none text-white">{failed}</p><p className="mt-1.5 text-xs text-rose-200/70">Falharam</p></div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-amber-300/15 bg-amber-300/[.035] p-4 sm:p-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-300/10 text-amber-200"><Clock3 size={19} /></span>
          <div><p className="text-2xl font-semibold leading-none text-white">{pending}</p><p className="mt-1.5 text-xs text-amber-100/70">Pendentes</p></div>
        </div>
      </div>

      {/* HEADER LISTA */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white">Cenários de teste</h2>
          <p className="mt-1 text-sm text-slate-500">Abra um cenário para consultar detalhes e registrar execuções.</p>
        </div>
        <button
          onClick={() => setIsOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-400 px-4 py-2.5 text-sm font-semibold text-[#08101f] transition hover:bg-blue-300"
        >
          <Plus size={16} /> Novo cenário
        </button>
      </div>

      {!historyAvailable && !checkingHistory && historyNotice && (
        <div className="mb-4 rounded-xl border border-amber-300/20 bg-amber-300/[.06] p-3 text-sm text-amber-100">
          {historyNotice}
        </div>
      )}

      {(projectError || testsError) && (
        <div className="mb-4 rounded-xl border border-rose-400/20 bg-rose-400/[.06] p-3 text-sm text-rose-200">
          {projectError || testsError}
        </div>
      )}

      {/* LISTA */}
      <div className="space-y-4">
        {tests.length === 0 && !testsError && (
          <div className="rounded-2xl border border-dashed border-white/[.12] bg-[#0f1724]/60 p-8 text-center">
            <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-400/10 text-blue-200"><ListChecks size={20} /></span>
            <p className="font-medium text-slate-200">Nenhum cenário por aqui ainda</p>
            <p className="mt-1 text-sm text-slate-500">Crie o primeiro cenário para começar a acompanhar os testes deste projeto.</p>
          </div>
        )}
        {folderGroups.map(({ name: groupName, items }) => (
          <section key={groupName} className="overflow-hidden rounded-2xl border border-white/[.08] bg-[#0f1724]/35">
            <button type="button" aria-expanded={!collapsedFolders[groupName]} onClick={() => setCollapsedFolders((current) => ({ ...current, [groupName]: !current[groupName] }))} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-white/[.03]">
              <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-200"><Folder size={15} className="shrink-0 text-blue-300" /><span className="truncate">{groupName}</span><span className="rounded-full bg-white/[.06] px-2 py-0.5 text-[10px] font-normal text-slate-400">{items.length}</span></span>
              <ChevronDown size={16} className={`shrink-0 text-slate-500 transition-transform ${collapsedFolders[groupName] ? "-rotate-90" : ""}`} />
            </button>
            {!collapsedFolders[groupName] && <ul className="space-y-3 border-t border-white/[.06] p-3">
        {items.map((t) => {
          const status = t.status?.toLowerCase() || "pendente";
          const StatusIcon = status === "passou" ? CircleCheck : status === "falhou" ? CircleX : Clock3;
          const statusStyle = status === "passou"
            ? "border-emerald-400/20 bg-emerald-400/[.06] text-emerald-300"
            : status === "falhou"
            ? "border-rose-400/20 bg-rose-400/[.06] text-rose-300"
            : "border-amber-300/20 bg-amber-300/[.06] text-amber-200";
          const statusText = status === "passou" ? "PASSOU" : status === "falhou" ? "FALHOU" : "PENDENTE";
          const stripeStyle = status === "passou" ? "bg-emerald-400" : status === "falhou" ? "bg-rose-400" : "bg-amber-300";

          return (
            <li
              key={t.id}
              onClick={() => router.push(`/test/${t.id}`)}
              className="group relative cursor-pointer overflow-hidden rounded-lg border border-white/[.08] bg-[#070b13] transition hover:border-white/[.16]"
            >
              <span className={`absolute inset-y-0 left-0 w-1 ${stripeStyle}`} />
              <div className="p-4 pl-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <h3 className="truncate text-sm font-semibold text-slate-100 group-hover:text-white">{t.title}</h3>
                    <span className="shrink-0 rounded bg-white/[.06] px-2 py-1 font-mono text-[9px] tracking-wide text-slate-400">CT-{String(t.id).slice(0, 4).toUpperCase()}</span>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[10px] font-semibold tracking-wide ${statusStyle}`}>
                    <StatusIcon size={12} /> {statusText}
                  </span>
                </div>

                <p className="mt-2 min-h-5 text-xs leading-5 text-slate-400">
                  {t.notes || "Sem descrição cadastrada."}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/[.06] pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {historyAvailable && <span className="inline-flex items-center gap-1 rounded border border-blue-300/10 bg-blue-300/[.04] px-2 py-1 text-[10px] text-blue-200/80"><History size={11} /> Histórico</span>}
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={status}
                      disabled={checkingHistory || !historyAvailable}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) => updateStatus(t.id, event.target.value)}
                      aria-label={`Status do cenário ${t.title}`}
                      style={{ colorScheme: "dark" }}
                      className="h-7 min-w-24 cursor-pointer rounded border border-white/[.1] bg-[#111a29] px-2 text-[10px] text-slate-300 outline-none transition hover:border-white/20 focus:border-blue-300/40 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <option value="pendente">Pendente</option>
                      <option value="passou">Passou</option>
                      <option value="falhou">Falhou</option>
                    </select>
                    {project?.owner_id === currentUserId && (
                      <button
                        onClick={(event) => {
                          event.stopPropagation();
                          deleteTest(t.id);
                        }}
                        title="Excluir cenário"
                        aria-label={`Excluir cenário ${t.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded text-slate-500 transition hover:bg-rose-400/10 hover:text-rose-300"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
            </ul>}
          </section>
        ))}
      </div>

      {/* MODAL */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/40 flex items-center justify-center"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="bg-[#111a29] border border-white/10 p-6 rounded-2xl w-80 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold mb-4 text-white">
              Novo Teste
            </h2>

            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nome do teste"
              className="border border-white/10 bg-white/[.04] text-white placeholder:text-slate-500 p-2 w-full mb-3 rounded"
            />

            <label htmlFor="test-folder-name" className="mb-1 block text-xs text-slate-300">Pasta (opcional)</label>
            <select
              id="test-folder-name"
              value={creatingFolder ? "__new_folder__" : folderName}
              onChange={(event) => {
                if (event.target.value === "__new_folder__") {
                  setFolderName("");
                  setCreatingFolder(true);
                  return;
                }
                setCreatingFolder(false);
                setFolderName(event.target.value);
              }}
              style={{ colorScheme: "dark" }}
              className="mb-3 w-full rounded border border-white/10 bg-[#111a29] p-2 text-sm text-white outline-none focus:border-blue-300/40"
            >
              <option value="">Sem pasta</option>
              {folderNames.map((name) => <option key={name} value={name}>{name}</option>)}
              <option value="__new_folder__">+ Criar nova pasta</option>
            </select>
            {creatingFolder && <input
              autoFocus
              value={folderName}
              onChange={(event) => setFolderName(event.target.value)}
              placeholder="Nome da nova pasta"
              maxLength={80}
              className="mb-3 w-full rounded border border-white/10 bg-white/[.04] p-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-300/40"
            />}

            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observações..."
              className="border border-white/10 bg-white/[.04] text-white placeholder:text-slate-500 p-2 w-full mb-4 rounded"
            />

            <div className="flex justify-end gap-2">
              <button onClick={() => setIsOpen(false)}>
                Cancelar
              </button>

              <button
                onClick={() => {
                  addTest();
                }}
                className="bg-blue-400 text-[#08101f] font-semibold px-4 py-2 rounded-lg"
              >
                Salvar
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
