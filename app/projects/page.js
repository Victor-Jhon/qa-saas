"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase, verifyPassword } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import Image from "next/image";
import { Archive, RotateCcw, Trash2, Check, X, Clock3, UserPlus, UserRoundMinus, UsersRound, ExternalLink } from "lucide-react";

export function ProjectsView({ initialView = "active" }) {
  const [projects, setProjects] = useState([]);
  const [tests, setTests] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState("todos"); // 🔥 NOVO
  const view = initialView;

  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [projectUrl, setProjectUrl] = useState("");
  const [githubOwner, setGithubOwner] = useState("");
  const [githubRepository, setGithubRepository] = useState("");
  const [githubBranch, setGithubBranch] = useState("main");
  const [githubReportsPath, setGithubReportsPath] = useState("qa-hub/reports");
  const [githubLogin, setGithubLogin] = useState("");
  const [editingProject, setEditingProject] = useState(null);
  const [deleteProjectTarget, setDeleteProjectTarget] = useState(null);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteProjectError, setDeleteProjectError] = useState("");
  const [deletingProject, setDeletingProject] = useState(false);
  const [leavingProjectId, setLeavingProjectId] = useState(null);
  const [shareProject, setShareProject] = useState(null);
  const [shareEmail, setShareEmail] = useState("");
  const [shareMembers, setShareMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [removingMemberId, setRemovingMemberId] = useState(null);
  const [shareError, setShareError] = useState("");
  const [shareMessage, setShareMessage] = useState("");
  const [peopleByProject, setPeopleByProject] = useState({});
  const [expandedPeopleProject, setExpandedPeopleProject] = useState(null);
  const [loadingPeopleProject, setLoadingPeopleProject] = useState(null);

  const router = useRouter();

  const fetchProjects = useCallback(async () => {
    const [
      { data: projectsData, error: projectsError },
      { data: testsData, error: testsError },
      { data: userData },
    ] = await Promise.all([
      supabase.from("projects").select("*").order("created_at", { ascending: true }),
      supabase.from("test_cases").select("*"),
      supabase.auth.getUser(),
    ]);

    const error = projectsError || testsError;
    if (error) {
      setLoadError(`Não foi possível carregar os projetos: ${error.message}`);
      return;
    }

    setLoadError("");
    setCurrentUserId(userData.user?.id || null);
    setProjects(projectsData || []);
    setTests(testsData || []);
  }, []);

  useEffect(() => {
    Promise.resolve().then(fetchProjects);
  }, [fetchProjects]);

  useEffect(() => {
    const editId = new URLSearchParams(window.location.search).get("edit");
    const project = editId && projects.find((item) => item.id === editId);
    if (!project) return;
    openEditModal(project);
    router.replace("/projects", { scroll: false });
  }, [projects, router]);

  useEffect(() => {
    let active = true;
    async function loadGithubConnection() {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const response = await fetch("/api/github/status", { headers: { Authorization: `Bearer ${token}` } });
      if (response.ok) {
        const result = await response.json();
        if (active) setGithubLogin(result.githubLogin || "");
      }
    }
    loadGithubConnection();
    return () => { active = false; };
  }, []);

  async function connectGithub() {
    let { data, error: sessionError } = await supabase.auth.getSession();
    let token = data.session?.access_token;
    if (!token) {
      const refreshed = await supabase.auth.refreshSession();
      token = refreshed.data.session?.access_token;
      sessionError = refreshed.error || sessionError;
    }
    if (!token) {
      console.warn("Não foi possível recuperar a sessão do QA Hub para conectar ao GitHub:", sessionError?.message);
      return alert("Sua sessão do QA Hub expirou. Saia da conta, entre novamente e tente conectar ao GitHub.");
    }
    const response = await fetch("/api/github/connect", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    const result = await response.json();
    if (!response.ok) return alert(result.error || "Não foi possível conectar ao GitHub.");
    window.location.assign(result.url);
  }

  // 🔥 MÉTRICAS
  function getMetrics(projectId) {
    const projectTests = tests.filter(
      (t) => t.project_id === projectId
    );

    const normalize = (s) => s?.toLowerCase().trim();

    const passed = projectTests.filter(
      (t) => normalize(t.status) === "passou"
    ).length;

    const failed = projectTests.filter(
      (t) => normalize(t.status) === "falhou"
    ).length;

    const pending = projectTests.filter((t) => {
      const s = normalize(t.status);
      return s.includes("pend");
    }).length;

    return {
      total: projectTests.length,
      passed,
      failed,
      pending,
    };
  }

  // 🔥 STATUS DO PROJETO
  function getProjectStatus(metrics) {
    if (metrics.total === 0) return "vazio";
    if (metrics.failed > 0) return "falha";
    if (metrics.pending > 0) return "pendente";
    return "ok";
  }

  // 🔥 CONTADOR DE FALHA
  const activeProjects = projects.filter((p) => !p.deleted_at);
  const archivedProjects = projects.filter((p) => p.deleted_at);

  const failedCount = activeProjects.filter((p) => {
    const m = getMetrics(p.id);
    return m.failed > 0;
  }).length;

  // 🔥 FILTRO
  const filteredProjects = (view === "active" ? activeProjects : archivedProjects).filter((p) => {
    const metrics = getMetrics(p.id);
    const status = getProjectStatus(metrics);

    if (view === "archived" || filter === "todos") return true;
    return status === filter;
  });

  async function saveProject() {
    if (!name) return;

    let normalizedUrl = projectUrl.trim();
    if (normalizedUrl && !/^https?:\/\//i.test(normalizedUrl)) normalizedUrl = `https://${normalizedUrl}`;
    if (normalizedUrl) {
      try {
        const parsedUrl = new URL(normalizedUrl);
        if (!["http:", "https:"].includes(parsedUrl.protocol)) throw new Error("URL inválida");
      } catch {
        alert("Informe um link válido, como https://meuprojeto.com");
        return;
      }
    }

    let error;
    let data;
    if (editingProject) {
      ({ data, error } = await supabase
        .from("projects")
        .update({
          name, description, project_url: normalizedUrl || null,
          github_owner: githubOwner.trim() || null,
          github_repository: githubRepository.trim() || null,
          github_branch: githubBranch.trim() || "main",
          github_reports_path: githubReportsPath.trim().replace(/^\/+|\/+$/g, "") || "qa-hub/reports",
        })
        .eq("id", editingProject.id)
        .select("id")
        .maybeSingle());
    } else {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        alert("Não foi possível identificar sua conta. Entre novamente e tente criar o projeto.");
        return;
      }

      ({ data, error } = await supabase.rpc("create_project", {
        p_name: name,
        p_description: description,
        p_project_url: normalizedUrl || null,
      }));
    }

    if (error) {
      const errorDetails = [error.code, error.details, error.hint]
        .filter(Boolean)
        .join(" | ");
      alert(
        `Não foi possível salvar o projeto: ${error.message}${
          errorDetails ? `\nDetalhes: ${errorDetails}` : ""
        }`
      );
      return;
    }
    if (!data) {
      alert("O projeto não foi salvo. Ele pode não existir ou sua conta não ter permissão.");
      return;
    }

    if (!editingProject && (githubOwner.trim() || githubRepository.trim())) {
      const projectId = typeof data === "string" ? data : data.id;
      const { error: githubError } = await supabase.from("projects").update({
        github_owner: githubOwner.trim() || null,
        github_repository: githubRepository.trim() || null,
        github_branch: githubBranch.trim() || "main",
        github_reports_path: githubReportsPath.trim().replace(/^\/+|\/+$/g, "") || "qa-hub/reports",
      }).eq("id", projectId);
      if (githubError) alert(`Projeto criado, mas não foi possível salvar a configuração GitHub: ${githubError.message}`);
    }

    setName("");
    setDescription("");
    setProjectUrl("");
    setGithubOwner("");
    setGithubRepository("");
    setGithubBranch("main");
    setGithubReportsPath("qa-hub/reports");
    setEditingProject(null);
    setIsOpen(false);
    await fetchProjects();
  }

  async function archiveProject(id) {
    const project = projects.find((item) => item.id === id);
    const projectName = project?.name || "este projeto";
    if (!confirm(`Mover o projeto "${projectName}" para Projetos arquivados?`)) return;

    const { data, error } = await supabase
      .from("projects")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("Falha ao arquivar projeto:", error);
      alert(`Não foi possível arquivar o projeto: ${error.message}`);
      return;
    }
    if (!data) {
      alert("O projeto não foi arquivado. Ele pode não existir ou sua conta não ter permissão.");
      return;
    }

    await fetchProjects();
  }

  async function restoreProject(id) {
    const { data, error } = await supabase
      .from("projects")
      .update({ deleted_at: null })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      alert(`Não foi possível restaurar o projeto: ${error.message}`);
      return;
    }
    if (!data) {
      alert("O projeto não foi restaurado. Ele pode não existir ou sua conta não ter permissão.");
      return;
    }
    await fetchProjects();
  }

  async function leaveProject(project) {
    if (!project || leavingProjectId) return;
    if (!confirm(`Sair do projeto "${project.name}"? Ele deixará de aparecer na sua lista.`)) return;

    setLeavingProjectId(project.id);
    try {
      const { error } = await supabase.rpc("leave_project", {
        p_project_id: project.id,
      });

      if (error) {
        const functionMissing = error.code === "PGRST202" || /could not find the function|schema cache/i.test(error.message || "");
        alert(functionMissing
          ? "A opção de sair do projeto ainda não foi habilitada no Supabase. Execute supabase/archive_projects.sql no SQL Editor."
          : `Não foi possível sair do projeto: ${error.message}`);
        return;
      }

      await fetchProjects();
    } catch (error) {
      alert(`Não foi possível sair do projeto: ${error.message || "erro de conexão"}`);
    } finally {
      setLeavingProjectId(null);
    }
  }

  function openPermanentDeleteDialog(project) {
    setDeleteProjectTarget(project);
    setDeletePassword("");
    setDeleteProjectError("");
  }

  function closePermanentDeleteDialog() {
    if (deletingProject) return;
    setDeleteProjectTarget(null);
    setDeletePassword("");
    setDeleteProjectError("");
  }

  async function confirmPermanentProjectDeletion(event) {
    event.preventDefault();
    if (!deleteProjectTarget || !deletePassword || deletingProject) return;

    setDeletingProject(true);
    setDeleteProjectError("");
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user?.email) {
        setDeleteProjectError("Não foi possível confirmar sua conta. Entre novamente e tente.");
        return;
      }

      const { user: verifiedUser, client: verifiedClient, error: passwordError } = await verifyPassword(
        userData.user.email,
        deletePassword
      );
      if (passwordError || verifiedUser?.id !== userData.user.id) {
        setDeleteProjectError("A senha não confere. Verifique e tente novamente.");
        return;
      }

      const { error } = await verifiedClient.rpc("permanently_delete_archived_project", {
        p_project_id: deleteProjectTarget.id,
      });

      if (error) {
        console.error("Falha ao excluir projeto permanentemente:", error);
        const functionMissing = error.code === "PGRST202" || /could not find the function|schema cache/i.test(error.message || "");
        setDeleteProjectError(functionMissing
          ? "A exclusão atualizada ainda não foi habilitada no Supabase. Execute supabase/archive_projects.sql no SQL Editor."
          : error.message || "Não foi possível excluir o projeto.");
        return;
      }

      setDeleteProjectTarget(null);
      setDeletePassword("");
      await fetchProjects();
    } catch (error) {
      setDeleteProjectError(error.message || "Não foi possível confirmar a senha ou excluir o projeto.");
    } finally {
      setDeletingProject(false);
    }
  }

  function sharingSetupMessage(error) {
    const functionMissing = error?.code === "PGRST202" || /could not find the function|schema cache/i.test(error?.message || "");
    return functionMissing
      ? "A lista de pessoas ainda não foi habilitada no Supabase. Execute o SQL de supabase/project_people_avatars_stage.sql no SQL Editor."
      : error?.message || "Não foi possível concluir esta ação.";
  }

  async function loadProjectMembers(projectId) {
    setLoadingMembers(true);
    const { data, error } = await supabase.rpc("list_project_members", {
      p_project_id: projectId,
    });
    setLoadingMembers(false);

    if (error) {
      setShareMembers([]);
      setShareError(sharingSetupMessage(error));
      return;
    }

    setShareError("");
    setShareMembers(data || []);
  }

  async function toggleProjectPeople(projectId) {
    if (expandedPeopleProject === projectId) {
      setExpandedPeopleProject(null);
      return;
    }

    setExpandedPeopleProject(projectId);
    if (peopleByProject[projectId]) return;

    setLoadingPeopleProject(projectId);
    const { data, error } = await supabase.rpc("list_project_people_with_avatars", {
      p_project_id: projectId,
    });
    setLoadingPeopleProject((current) => current === projectId ? null : current);

    if (error) {
      setPeopleByProject((current) => ({ ...current, [projectId]: { error: sharingSetupMessage(error) } }));
      return;
    }

    setPeopleByProject((current) => ({ ...current, [projectId]: { people: data || [] } }));
  }

  function openShareDialog(project) {
    setShareProject(project);
    setShareEmail("");
    setShareMembers([]);
    setShareError("");
    setShareMessage("");
    loadProjectMembers(project.id);
  }

  async function shareProjectWithEmail(event) {
    event.preventDefault();
    const email = shareEmail.trim();
    if (!shareProject || !email || sharing) return;

    const alreadyShared = shareMembers.some(
      (member) => member.member_email?.toLowerCase() === email.toLowerCase()
    );
    if (alreadyShared) {
      setShareError("Essa conta já tem acesso a este projeto.");
      return;
    }

    setSharing(true);
    setShareError("");
    setShareMessage("");
    const { error } = await supabase.rpc("share_project_with_email", {
      p_project_id: shareProject.id,
      p_email: email,
    });
    setSharing(false);

    if (error) {
      setShareError(sharingSetupMessage(error));
      return;
    }

    setShareEmail("");
    setShareMessage("Acesso compartilhado. A pessoa já pode abrir o projeto.");
    setPeopleByProject((current) => {
      const next = { ...current };
      delete next[shareProject.id];
      return next;
    });
    await Promise.all([loadProjectMembers(shareProject.id), fetchProjects()]);
  }

  async function removeProjectMember(member) {
    if (!shareProject || removingMemberId) return;
    if (!confirm(`Remover o acesso de ${member.member_email} a este projeto?`)) return;

    setRemovingMemberId(member.member_user_id);
    setShareError("");
    const { error } = await supabase.rpc("remove_project_member", {
      p_project_id: shareProject.id,
      p_user_id: member.member_user_id,
    });
    setRemovingMemberId(null);

    if (error) {
      setShareError(sharingSetupMessage(error));
      return;
    }

    setShareMessage("Acesso removido.");
    setPeopleByProject((current) => {
      const next = { ...current };
      delete next[shareProject.id];
      return next;
    });
    await Promise.all([loadProjectMembers(shareProject.id), fetchProjects()]);
  }

  async function removePersonFromProject(person, project) {
    if (!project || person.is_owner || project.owner_id !== currentUserId || removingMemberId) return;
    const personName = person.person_name || person.person_email;
    if (!confirm(`Remover ${personName} deste projeto?`)) return;

    setRemovingMemberId(person.person_user_id);
    const { error } = await supabase.rpc("remove_project_member", {
      p_project_id: project.id,
      p_user_id: person.person_user_id,
    });
    setRemovingMemberId(null);

    if (error) {
      alert(sharingSetupMessage(error));
      return;
    }

    setLoadingPeopleProject(project.id);
    const { data: people, error: refreshError } = await supabase.rpc("list_project_people_with_avatars", {
      p_project_id: project.id,
    });
    setLoadingPeopleProject((current) => current === project.id ? null : current);
    setPeopleByProject((current) => ({
      ...current,
      [project.id]: refreshError
        ? { error: sharingSetupMessage(refreshError) }
        : { people: people || [] },
    }));
  }
  function openEditModal(project) {
    setEditingProject(project);
    setName(project.name);
    setDescription(project.description || "");
    setProjectUrl(project.project_url || "");
    setGithubOwner(project.github_owner || "");
    setGithubRepository(project.github_repository || "");
    setGithubBranch(project.github_branch || "main");
    setGithubReportsPath(project.github_reports_path || "qa-hub/reports");
    setIsOpen(true);
  }

  return (
    <motion.div
      className="min-h-full bg-[#080d16]"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
    >
      {/* HEADER */}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold text-white">
          {view === "archived" ? "Projetos arquivados" : "Projetos"}
        </h1>

        {view === "active" && <motion.button
          onClick={() => {
            setIsOpen(true);
            setEditingProject(null);
            setName("");
            setDescription("");
            setProjectUrl("");
            setGithubOwner("");
            setGithubRepository("");
            setGithubBranch("main");
            setGithubReportsPath("qa-hub/reports");
          }}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className="bg-blue-400 hover:bg-blue-300 text-[#08101f] font-semibold px-4 py-2 rounded-xl"
        >
          + Novo Projeto
        </motion.button>}
      </div>

      {view === "active" && (
        <div className="flex justify-start mb-6">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/10 p-1">
            <span className="px-2 text-xs text-gray-400">Filtrar:</span>
            <button
              onClick={() => setFilter("todos")}
              className={`px-3 py-1.5 rounded-lg text-sm transition ${filter === "todos" ? "bg-white/15 text-white" : "text-gray-300 hover:bg-white/10"}`}
            >
              Todos
            </button>
            <button
              onClick={() => setFilter("falha")}
              className={`px-3 py-1.5 rounded-lg text-sm transition ${filter === "falha" ? "bg-red-500/80 text-white" : "text-gray-300 hover:bg-white/10"}`}
            >
              Com Falha <span className="ml-1 opacity-75">{failedCount}</span>
            </button>
          </div>
        </div>
      )}

      {/* GRID */}
      {loadError && (
        <p className="mb-4 rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">
          {loadError}
        </p>
      )}
      <div className="grid md:grid-cols-3 gap-4">
        {filteredProjects.map((p, i) => {
          const metrics = getMetrics(p.id);
          const status = getProjectStatus(metrics);
          const ownsProject = p.owner_id === currentUserId;

          return (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              whileHover={{ y: -2 }}
              className="group flex h-full flex-col rounded-xl border border-white/[.08] bg-[#0f1724]/90 p-5 text-white transition-colors hover:border-white/[.14]"
            >
              <div
                onClick={() => router.push(`/project/${p.id}`)}
                className="flex flex-1 cursor-pointer flex-col"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-h-6 line-clamp-1 font-semibold text-base tracking-tight">{p.name}</h2>
                  <span className={`shrink-0 rounded-md px-2 py-1 text-[10px] ${status === "falha" ? "bg-rose-400/10 text-rose-200" : status === "ok" ? "bg-emerald-400/10 text-emerald-200" : "bg-white/[.05] text-slate-400"}`}>
                    {status === "falha" ? "Com falha" : status === "ok" ? "Sem falhas" : status === "pendente" ? "Pendente" : "Sem cenários"}
                  </span>
                </div>

                <p className="mt-1 min-h-10 line-clamp-2 text-sm leading-5 text-gray-300">
                  {p.description || "Sem descrição"}
                </p>

                {p.project_url && <a href={p.project_url} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()} className="mt-2 inline-flex max-w-full items-center gap-1.5 truncate text-xs text-blue-300 hover:text-blue-200 hover:underline">
                  <ExternalLink size={12} className="shrink-0" /> <span className="truncate">{p.project_url}</span>
                </a>}

                <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-[11px] text-slate-500">
                  <span>{metrics.total} {metrics.total === 1 ? "cenário" : "cenários"}</span>
                  <span className="inline-flex items-center gap-1 text-emerald-300/80"><Check size={12} />{metrics.passed}</span>
                  <span className="inline-flex items-center gap-1 text-rose-300/80"><X size={12} />{metrics.failed}</span>
                  <span className="inline-flex items-center gap-1 text-amber-200/80"><Clock3 size={12} />{metrics.pending}</span>
                </div>
              </div>

              {/* AÇÕES */}
              <div className="mt-4 flex flex-wrap gap-2 border-t border-white/[.06] pt-3">
                {view === "active" && <button
                  onClick={() => toggleProjectPeople(p.id)}
                  aria-expanded={expandedPeopleProject === p.id}
                  title="Ver pessoas no projeto"
                  aria-label={`Ver pessoas no projeto ${p.name}`}
                  className="inline-flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-md border border-white/[.08] px-2 text-xs text-slate-400 transition hover:bg-white/[.05] hover:text-slate-100"
                >
                  <UsersRound size={14} />
                  {peopleByProject[p.id]?.people?.length > 0 && <span>{peopleByProject[p.id].people.length}</span>}
                </button>}
                {view === "active" && ownsProject ? <>
                <button
                  onClick={() => openShareDialog(p)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[.08] px-2.5 text-xs text-slate-400 transition hover:bg-white/[.05] hover:text-slate-100"
                >
                  <UserPlus size={13} /> Compartilhar
                </button>

                <button
                  onClick={() => archiveProject(p.id)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[.08] px-2.5 text-xs text-slate-400 transition hover:bg-white/[.05] hover:text-slate-100"
                >
                  <Archive size={13} /> Arquivar
                </button>
                </> : view === "active" ? <>
                  <span className="inline-flex h-8 items-center gap-1.5 rounded-md border border-blue-300/10 bg-blue-300/[.04] px-2.5 text-xs text-blue-200/80">Compartilhado com você</span>
                  <button
                    onClick={() => leaveProject(p)}
                    disabled={leavingProjectId === p.id}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[.08] px-2.5 text-xs text-slate-400 transition hover:bg-white/[.05] hover:text-white disabled:opacity-50"
                  >
                    <UserRoundMinus size={13} /> {leavingProjectId === p.id ? "Saindo..." : "Sair do projeto"}
                  </button>
                </> : ownsProject ? <>
                  <button onClick={() => openShareDialog(p)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[.08] px-2.5 text-xs text-slate-400 transition hover:bg-white/[.05] hover:text-white"><UsersRound size={13} /> Membros</button>
                  <button onClick={() => restoreProject(p.id)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[.08] px-2.5 text-xs text-slate-400 transition hover:bg-white/[.05] hover:text-white"><RotateCcw size={13} /> Restaurar</button>
                  <button onClick={() => openPermanentDeleteDialog(p)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-rose-400/15 px-2.5 text-xs text-rose-300/80 transition hover:bg-rose-400/[.08] hover:text-rose-200"><Trash2 size={13} /> Excluir</button>
                </> : null}
              </div>
            </motion.div>
          );
        })}
      </div>
      {filteredProjects.length === 0 && (
        <p className="text-gray-400 mt-6">
          {view === "archived" ? "Nenhum projeto arquivado." : "Nenhum projeto encontrado."}
        </p>
      )}

      {expandedPeopleProject && (() => {
        const selectedProject = projects.find((project) => project.id === expandedPeopleProject);
        const peopleData = peopleByProject[expandedPeopleProject];
        if (!selectedProject) return null;

        return <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4" onClick={() => setExpandedPeopleProject(null)}>
          <section role="dialog" aria-modal="true" aria-labelledby="project-people-title" className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#111a29] p-5 text-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="project-people-title" className="text-base font-semibold">Pessoas no projeto</h2>
                <p className="mt-1 truncate text-xs text-slate-400">{selectedProject.name}</p>
              </div>
              <button type="button" onClick={() => setExpandedPeopleProject(null)} aria-label="Fechar" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-white/[.06] hover:text-white"><X size={16} /></button>
            </div>
            {loadingPeopleProject === expandedPeopleProject ? <p className="py-5 text-center text-sm text-slate-400">Carregando pessoas...</p> : peopleData?.error ? <p className="rounded-lg border border-rose-400/20 bg-rose-400/[.06] p-3 text-xs text-rose-200">{peopleData.error}</p> : (peopleData?.people || []).length ? <ul className="max-h-72 space-y-1 overflow-y-auto">
              {peopleData.people.map((person) => <li key={person.person_user_id} className="flex items-center gap-2 rounded-lg border border-white/[.06] bg-white/[.02] px-2.5 py-2">
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-white/[.06] text-xs font-medium text-slate-300">
                  {person.person_avatar_url ? <Image src={person.person_avatar_url} alt="" fill sizes="36px" unoptimized className="object-cover" /> : (person.person_name || person.person_email || "?").trim().slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-slate-200">{person.person_name || person.person_email}</span>
                  {person.person_name && <span className="block truncate text-[11px] text-slate-500">{person.person_email}</span>}
                </span>
                <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${person.is_owner ? "bg-blue-300/10 text-blue-200" : "bg-white/[.05] text-slate-400"}`}>{person.is_owner ? "Proprietário" : "Membro"}</span>
                {!person.is_owner && selectedProject.owner_id === currentUserId && <button
                  type="button"
                  disabled={Boolean(removingMemberId)}
                  onClick={() => removePersonFromProject(person, selectedProject)}
                  title={`Remover ${person.person_name || person.person_email} do projeto`}
                  aria-label={`Remover ${person.person_name || person.person_email} do projeto`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-500 transition hover:bg-rose-400/10 hover:text-rose-300 disabled:cursor-wait disabled:opacity-40"
                >
                  <UserRoundMinus size={14} />
                </button>}
              </li>)}
            </ul> : <p className="rounded-lg border border-dashed border-white/[.1] px-3 py-5 text-center text-xs text-slate-400">Ninguém mais tem acesso a este projeto.</p>}
          </section>
        </div>;
      })()}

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
            <h2 className="text-lg font-semibold mb-4 text-slate-100">
              {editingProject ? "Editar Projeto" : "Novo Projeto"}
            </h2>

            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome"
              className="border border-white/10 bg-white/[.04] text-white placeholder:text-slate-500 p-2 w-full mb-3 rounded"
            />

            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descrição"
              className="border border-white/10 bg-white/[.04] text-white placeholder:text-slate-500 p-2 w-full mb-4 rounded"
            />

            <details className="mb-3 rounded-xl border border-white/10 bg-black/10">
              <summary className="cursor-pointer list-none px-3 py-2.5 text-xs font-medium text-slate-300 marker:hidden">
                <span className="flex items-center justify-between gap-2">
                  <span>Integração GitHub</span>
                  <span className="text-[10px] font-normal text-slate-500">{githubOwner && githubRepository ? `${githubOwner}/${githubRepository}` : "Configurar"}</span>
                </span>
              </summary>
              <div className="border-t border-white/[.06] p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-400">Repositório de relatórios</span>
                  <button type="button" onClick={connectGithub} className="text-xs text-blue-300 hover:text-blue-200">
                    {githubLogin ? `@${githubLogin}` : "Conectar conta"}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input value={githubOwner} onChange={(event) => setGithubOwner(event.target.value)} placeholder="Organização / owner" className="min-w-0 rounded border border-white/10 bg-white/[.04] p-2 text-xs text-white placeholder:text-slate-500" />
                  <input value={githubRepository} onChange={(event) => setGithubRepository(event.target.value)} placeholder="Repositório" className="min-w-0 rounded border border-white/10 bg-white/[.04] p-2 text-xs text-white placeholder:text-slate-500" />
                  <input value={githubBranch} onChange={(event) => setGithubBranch(event.target.value)} placeholder="Branch (main)" className="min-w-0 rounded border border-white/10 bg-white/[.04] p-2 text-xs text-white placeholder:text-slate-500" />
                  <input value={githubReportsPath} onChange={(event) => setGithubReportsPath(event.target.value)} placeholder="Pasta de relatórios" className="min-w-0 rounded border border-white/10 bg-white/[.04] p-2 text-xs text-white placeholder:text-slate-500" />
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-500">Os históricos são enviados para {githubReportsPath || "qa-hub/reports"}, organizados por projeto e pasta de testes.</p>
              </div>
            </details>

            <label htmlFor="project-url" className="mb-1 block text-xs text-slate-300">Link do projeto</label>
            <input
              id="project-url"
              type="url"
              value={projectUrl}
              onChange={(e) => setProjectUrl(e.target.value)}
              placeholder="https://meuprojeto.com"
              className="border border-white/10 bg-white/[.04] text-white placeholder:text-slate-500 p-2 w-full mb-4 rounded"
            />

            <div className="flex justify-end gap-2">
              <button onClick={() => setIsOpen(false)}>
                Cancelar
              </button>

              <button
                onClick={saveProject}
                className="bg-blue-400 text-[#08101f] font-semibold px-4 py-2 rounded-lg"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {shareProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => !sharing && !removingMemberId && setShareProject(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-project-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-white/10 bg-[#111a29] p-6 text-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5">
              <p className="text-xs font-medium uppercase tracking-wide text-blue-300">Acesso ao projeto</p>
              <h2 id="share-project-title" className="mt-1 text-lg font-semibold">{shareProject.deleted_at ? "Gerenciar membros" : "Compartilhar projeto"}</h2>
              <p className="mt-2 text-sm text-slate-400">{shareProject.deleted_at ? "Remova todos os membros antes de excluir permanentemente este projeto." : "Adicione uma conta existente do QA Hub. Ela poderá consultar o projeto, criar e editar cenários e registrar execuções."}</p>
            </div>

            {!shareProject.deleted_at && <form onSubmit={shareProjectWithEmail} className="border-b border-white/[.08] pb-5">
              <label htmlFor="share-project-email" className="mb-1.5 block text-xs text-slate-300">Email da conta</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="share-project-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={shareEmail}
                  onChange={(event) => setShareEmail(event.target.value)}
                  placeholder="pessoa@exemplo.com"
                  className="min-w-0 flex-1 rounded-md border border-white/10 bg-white/[.04] px-3 py-2 text-sm text-white outline-none placeholder:text-slate-600 focus:border-blue-300/40"
                />
                <button
                  type="submit"
                  disabled={!shareEmail.trim() || sharing}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-400 px-3 py-2 text-sm font-medium text-[#08101f] transition hover:bg-blue-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <UserPlus size={15} /> {sharing ? "Compartilhando..." : "Compartilhar"}
                </button>
              </div>
            </form>}

            {shareError && <p role="alert" className="mt-4 rounded-md border border-rose-400/20 bg-rose-400/[.06] p-3 text-xs leading-5 text-rose-200">{shareError}</p>}
            {shareMessage && <p role="status" className="mt-4 rounded-md border border-emerald-400/15 bg-emerald-400/[.05] p-3 text-xs text-emerald-200">{shareMessage}</p>}

            <div className="mt-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-medium text-slate-200">Pessoas com acesso</h3>
                <span className="text-[11px] text-slate-500">{shareMembers.length}</span>
              </div>
              {loadingMembers ? (
                <p className="py-4 text-sm text-slate-500">Carregando membros...</p>
              ) : shareMembers.length > 0 ? (
                <ul className="divide-y divide-white/[.06] rounded-lg border border-white/[.06] px-3">
                  {shareMembers.map((member) => (
                    <li key={member.member_user_id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm text-slate-200">{member.member_email}</p>
                        <p className="mt-0.5 text-[10px] capitalize text-slate-500">{member.member_role}</p>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(removingMemberId)}
                        onClick={() => removeProjectMember(member)}
                        title={`Remover acesso de ${member.member_email}`}
                        aria-label={`Remover acesso de ${member.member_email}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-slate-500 transition hover:bg-rose-400/10 hover:text-rose-300 disabled:opacity-40"
                      >
                        <UserRoundMinus size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-lg border border-dashed border-white/[.1] px-3 py-5 text-center text-xs text-slate-500">Este projeto ainda não foi compartilhado.</p>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                disabled={sharing || Boolean(removingMemberId)}
                onClick={() => setShareProject(null)}
                className="rounded-md border border-white/10 px-3 py-2 text-xs text-slate-300 transition hover:bg-white/[.04] disabled:opacity-50"
              >
                Fechar
              </button>
            </div>
          </section>
        </div>
      )}

      {deleteProjectTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={closePermanentDeleteDialog}
        >
          <form
            onSubmit={confirmPermanentProjectDeletion}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-rose-400/20 bg-[#111a29] p-6 text-white shadow-2xl"
          >
            <div className="mb-4 flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-400/10 text-rose-300">
                <Trash2 size={18} />
              </span>
              <div>
                <h2 id="delete-project-title" className="text-lg font-semibold">Excluir projeto permanentemente?</h2>
                <p className="mt-1 text-sm text-slate-300">{deleteProjectTarget.name}</p>
              </div>
            </div>

            <p className="mb-4 rounded-lg border border-rose-400/20 bg-rose-400/[.06] p-3 text-sm leading-5 text-rose-100">
              Esta ação apagará permanentemente o projeto, todos os cenários e todo o histórico de execuções. Não será possível recuperar esses dados. Remova os membros do projeto antes de continuar.
            </p>

            <label htmlFor="delete-project-password" className="mb-1.5 block text-sm text-slate-300">
              Digite sua senha de login para confirmar
            </label>
            <input
              id="delete-project-password"
              type="password"
              autoComplete="current-password"
              required
              value={deletePassword}
              onChange={(event) => setDeletePassword(event.target.value)}
              className="w-full rounded-lg border border-white/10 bg-white/[.04] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-rose-300/40"
              placeholder="Senha da sua conta"
            />

            {deleteProjectError && (
              <p role="alert" className="mt-3 rounded-lg border border-rose-400/20 bg-rose-400/[.06] p-3 text-sm text-rose-200">
                {deleteProjectError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingProject}
                onClick={closePermanentDeleteDialog}
                className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 transition hover:bg-white/[.04] disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!deletePassword || deletingProject}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 size={15} /> {deletingProject ? "Excluindo..." : "Excluir permanentemente"}
              </button>
            </div>
          </form>
        </div>
      )}
    </motion.div>
  );
}

export default function ProjectsPage() {
  return <ProjectsView initialView="active" />;
}
