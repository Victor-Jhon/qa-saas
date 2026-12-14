"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";

export default function ProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [tests, setTests] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState("todos"); // 🔥 NOVO
  const [view, setView] = useState("active");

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
      className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 p-6"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
    >
      {/* HEADER */}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold text-white">
          Projetos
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
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl"
        >
          + Novo Projeto
        </motion.button>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setView("active")}
            className={`px-3 py-2 rounded-lg text-sm font-medium transition ${view === "active" ? "bg-white text-gray-900" : "bg-white/10 text-white hover:bg-white/15"}`}
          >
            Projetos <span className="ml-1 opacity-70">{activeProjects.length}</span>
          </button>
          <button
            onClick={() => setView("archived")}
            className={`px-3 py-2 rounded-lg text-sm font-medium transition ${view === "archived" ? "bg-white text-gray-900" : "bg-white/10 text-white hover:bg-white/15"}`}
          >
            Arquivados <span className="ml-1 opacity-70">{archivedProjects.length}</span>
          </button>
        </div>

        {view === "active" && (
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
        )}
      </div>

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
              whileHover={{ scale: 1.05 }}
              className={`group backdrop-blur-lg p-5 rounded-2xl text-white border ${
                status === "falha"
                  ? "bg-red-500/20 border-red-400/30"
                  : status === "ok"
                  ? "bg-green-500/20 border-green-400/30"
                  : "bg-white/10 border-white/10"
              }`}
            >
              <div
                onClick={() => router.push(`/project/${p.id}`)}
                className="cursor-pointer"
              >
                <h2 className="font-bold text-lg">
                  {p.name}
                </h2>

                <p className="text-sm text-gray-300 mt-1 line-clamp-2">
                  {p.description || "Sem descrição"}
                </p>

                <p className="text-xs mt-3">
                  {metrics.total} testes •{" "}
                  <span className="text-green-400">
                    {metrics.passed} ✔
                  </span>{" "}
                  •{" "}
                  <span className="text-red-400">
                    {metrics.failed} ✖
                  </span>{" "}
                  •{" "}
                  <span className="text-yellow-400">
                    {metrics.pending} ⏳
                  </span>
                </p>
              </div>

              {/* AÇÕES */}
              <div className="flex gap-2 mt-4 opacity-0 group-hover:opacity-100 transition">
                {view === "active" ? <>
                <button
                  onClick={() => openEditModal(p)}
                  className="bg-white/10 hover:bg-white/20 p-2 rounded-lg"
                >
                  ✏️
                </button>

                <button
                  onClick={() => {
                    setTransferProject(p);
                    setTransferEmail("");
                  }}
                  className="bg-blue-500/20 hover:bg-blue-500/40 px-3 py-2 rounded-lg text-blue-300 text-sm"
                >
                  Transferir
                </button>

                <button
                  onClick={() => archiveProject(p.id)}
                  className="bg-yellow-500/20 hover:bg-yellow-500/40 px-3 py-2 rounded-lg text-yellow-300 text-sm"
                >
                  Arquivar
                </button>
                </> : <>
                  <button onClick={() => restoreProject(p.id)} className="bg-blue-500/20 hover:bg-blue-500/40 px-3 py-2 rounded-lg text-blue-300 text-sm">Restaurar</button>
                  <button onClick={() => permanentlyDeleteProject(p.id)} className="bg-red-500/20 hover:bg-red-500/40 px-3 py-2 rounded-lg text-red-300 text-sm">Excluir definitivamente</button>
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
            className="bg-white p-6 rounded-2xl w-80"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold mb-4 text-gray-900">
              {editingProject ? "Editar Projeto" : "Novo Projeto"}
            </h2>

            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome"
              className="border p-2 w-full mb-3 rounded"
            />

            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descrição"
              className="border p-2 w-full mb-4 rounded"
            />

            <div className="flex justify-end gap-2">
              <button onClick={() => setIsOpen(false)}>
                Cancelar
              </button>

              <button
                onClick={saveProject}
                className="bg-blue-600 text-white px-4 py-2 rounded"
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
            className="bg-white p-6 rounded-2xl w-full max-w-md"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-lg font-semibold mb-2 text-gray-900">
              Transferir projeto
            </h2>
            <p className="text-sm text-gray-600 mb-4">
              O novo proprietário precisa já ter uma conta no QA Hub. Após a transferência, você perderá acesso ao projeto, cenários e histórico.
            </p>
            <label htmlFor="transfer-owner-email" className="block text-sm text-gray-700 mb-1">
              Email do novo proprietário
            </label>
            <input
              id="transfer-owner-email"
              type="email"
              required
              value={transferEmail}
              onChange={(event) => setTransferEmail(event.target.value)}
              placeholder="pessoa@exemplo.com"
              className="border p-2 w-full mb-5 rounded text-gray-900"
            />
            <div className="flex justify-end gap-3">
              <button
                type="button"
                disabled={isTransferring}
                onClick={() => setTransferProject(null)}
                className="text-gray-700 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!transferEmail.trim() || isTransferring}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded disabled:opacity-50"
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
