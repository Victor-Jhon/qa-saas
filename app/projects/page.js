"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Pencil, ArrowLeftRight, Archive, RotateCcw, Trash2, Check, X, Clock3 } from "lucide-react";

export function ProjectsView({ initialView = "active" }) {
  const [projects, setProjects] = useState([]);
  const [tests, setTests] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState("todos"); // 🔥 NOVO
  const view = initialView;

  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editingProject, setEditingProject] = useState(null);
  const [transferProject, setTransferProject] = useState(null);
  const [transferEmail, setTransferEmail] = useState("");
  const [isTransferring, setIsTransferring] = useState(false);

  const router = useRouter();

  const fetchProjects = useCallback(async () => {
    const { data: projectsData, error: projectsError } = await supabase
      .from("projects")
      .select("*")
      .order("created_at", { ascending: true });

    const { data: testsData, error: testsError } = await supabase
      .from("test_cases")
      .select("*");

    const error = projectsError || testsError;
    if (error) {
      setLoadError(`Não foi possível carregar os projetos: ${error.message}`);
      return;
    }

    setLoadError("");
    setProjects(projectsData || []);
    setTests(testsData || []);
  }, []);

  useEffect(() => {
    Promise.resolve().then(fetchProjects);
  }, [fetchProjects]);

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

    let error;
    let data;
    if (editingProject) {
      ({ data, error } = await supabase
        .from("projects")
        .update({ name, description })
        .eq("id", editingProject.id)
        .select("id")
        .maybeSingle());
    } else {
      ({ data, error } = await supabase
        .from("projects")
        .insert([{ name, description }])
        .select("id")
        .maybeSingle());
    }

    if (error) {
      alert(`Não foi possível salvar o projeto: ${error.message}`);
      return;
    }
    if (!data) {
      alert("O projeto não foi salvo. Ele pode não existir ou sua conta não ter permissão.");
      return;
    }

    setName("");
    setDescription("");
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

  async function permanentlyDeleteProject(id) {
    const project = projects.find((item) => item.id === id);
    if (!confirm(`Excluir permanentemente "${project?.name || "este projeto"}"? Esta ação não pode ser desfeita.`)) return;

    const { error } = await supabase.rpc("permanently_delete_archived_project", {
      p_project_id: id,
    });

    if (error) {
      console.error("Falha ao excluir projeto permanentemente:", error);
      const functionMissing = error.code === "PGRST202" || /could not find the function|schema cache/i.test(error.message || "");
      alert(functionMissing
        ? "A exclusão permanente ainda não foi habilitada no Supabase. Execute o SQL do arquivo supabase/archive_projects.sql no SQL Editor e tente novamente."
        : `Não foi possível excluir permanentemente. Se houver cenários vinculados, eles serão preservados e a exclusão será bloqueada. Detalhe: ${error.message}`);
      return;
    }
    await fetchProjects();
  }

  async function transferProjectOwnership(event) {
    event.preventDefault();
    if (!transferProject || !transferEmail.trim() || isTransferring) return;

    const email = transferEmail.trim();
    if (!confirm(`Transferir "${transferProject.name}" para ${email}? Você perderá acesso ao projeto e aos seus cenários e histórico.`)) return;

    setIsTransferring(true);
    const { error } = await supabase.rpc("transfer_project_ownership_to_email", {
      p_project_id: transferProject.id,
      p_new_owner_email: email,
    });
    setIsTransferring(false);

    if (error) {
      console.error("Falha ao transferir projeto:", error);
      const functionMissing = error.code === "PGRST202" || /could not find the function|schema cache/i.test(error.message || "");
      alert(functionMissing
        ? "A transferência por email ainda não foi habilitada no Supabase. Execute o SQL do arquivo supabase/project_transfer_email_rpc_stage.sql e tente novamente."
        : `Não foi possível transferir o projeto: ${error.message}`);
      return;
    }

    setTransferProject(null);
    setTransferEmail("");
    await fetchProjects();
    alert("Projeto transferido. O novo proprietário já pode acessá-lo.");
  }

  function openEditModal(project) {
    setEditingProject(project);
    setName(project.name);
    setDescription(project.description || "");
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

                <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-[11px] text-slate-500">
                  <span>{metrics.total} {metrics.total === 1 ? "cenário" : "cenários"}</span>
                  <span className="inline-flex items-center gap-1 text-emerald-300/80"><Check size={12} />{metrics.passed}</span>
                  <span className="inline-flex items-center gap-1 text-rose-300/80"><X size={12} />{metrics.failed}</span>
                  <span className="inline-flex items-center gap-1 text-amber-200/80"><Clock3 size={12} />{metrics.pending}</span>
                </div>
              </div>

              {/* AÇÕES */}
              <div className="mt-4 flex flex-wrap gap-2 border-t border-white/[.06] pt-3">
                {view === "active" ? <>
                <button
                  onClick={() => openEditModal(p)}
                  title="Editar projeto"
                  aria-label={`Editar projeto ${p.name}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/[.08] text-slate-400 transition hover:bg-white/[.05] hover:text-white"
                >
                  <Pencil size={14} />
                </button>

                <button
                  onClick={() => {
                    setTransferProject(p);
                    setTransferEmail("");
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[.08] px-2.5 text-xs text-slate-400 transition hover:bg-white/[.05] hover:text-slate-100"
                >
                  <ArrowLeftRight size={13} /> Transferir
                </button>

                <button
                  onClick={() => archiveProject(p.id)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[.08] px-2.5 text-xs text-slate-400 transition hover:bg-white/[.05] hover:text-slate-100"
                >
                  <Archive size={13} /> Arquivar
                </button>
                </> : <>
                  <button onClick={() => restoreProject(p.id)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[.08] px-2.5 text-xs text-slate-400 transition hover:bg-white/[.05] hover:text-white"><RotateCcw size={13} /> Restaurar</button>
                  <button onClick={() => permanentlyDeleteProject(p.id)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-rose-400/15 px-2.5 text-xs text-rose-300/80 transition hover:bg-rose-400/[.08] hover:text-rose-200"><Trash2 size={13} /> Excluir</button>
                </>}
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

      {transferProject && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => !isTransferring && setTransferProject(null)}
        >
          <form
            onSubmit={transferProjectOwnership}
              className="bg-[#111a29] border border-white/10 p-6 rounded-2xl w-full max-w-md text-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-lg font-semibold mb-2 text-slate-100">
              Transferir projeto
            </h2>
            <p className="text-sm text-slate-400 mb-4">
              O novo proprietário precisa já ter uma conta no QA Hub. Após a transferência, você perderá acesso ao projeto, cenários e histórico.
            </p>
            <label htmlFor="transfer-owner-email" className="block text-sm text-slate-300 mb-1">
              Email do novo proprietário
            </label>
            <input
              id="transfer-owner-email"
              type="email"
              required
              value={transferEmail}
              onChange={(event) => setTransferEmail(event.target.value)}
              placeholder="pessoa@exemplo.com"
              className="border border-white/10 bg-white/[.04] p-2 w-full mb-5 rounded text-white placeholder:text-slate-500"
            />
            <div className="flex justify-end gap-3">
              <button
                type="button"
                disabled={isTransferring}
                onClick={() => setTransferProject(null)}
                className="text-slate-300 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!transferEmail.trim() || isTransferring}
                className="bg-blue-400 hover:bg-blue-300 text-[#08101f] font-semibold px-4 py-2 rounded-lg disabled:opacity-50"
              >
                {isTransferring ? "Transferindo..." : "Transferir projeto"}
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
