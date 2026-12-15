"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { motion } from "framer-motion";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { FolderKanban, ListChecks, CircleCheck, CircleX, Clock3, ArrowUpRight, UsersRound } from "lucide-react";

export default function Dashboard() {
  const [projects, setProjects] = useState([]);
  const [sharedProjectsCount, setSharedProjectsCount] = useState(0);
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const fetchData = useCallback(async () => {
    const [
      { data: projectData, error: projectError },
      { data: testData, error: testError },
      { data: userData, error: userError },
    ] = await Promise.all([
      supabase.from("projects").select("*").order("created_at", { ascending: false }),
      supabase.from("test_cases").select("*"),
      supabase.auth.getUser(),
    ]);

    const error = projectError || testError || userError;
    if (error) {
      setLoadError(`Não foi possível carregar o dashboard: ${error.message}`);
      setLoading(false);
      return;
    }

    setLoadError("");
    const activeProjects = (projectData || []).filter((project) => !project.deleted_at);
    const ownedProjects = activeProjects.filter((project) => project.owner_id === userData.user?.id);
    const [{ data: memberRows, error: memberError }, ownedMemberResults] = await Promise.all([
      supabase.from("project_members").select("project_id"),
      Promise.all(ownedProjects.map((project) => supabase.rpc("list_project_members", { p_project_id: project.id }))),
    ]);

    const sharingError = memberError || ownedMemberResults.find((result) => result.error)?.error;
    if (sharingError) {
      setLoadError(`Não foi possível carregar os projetos compartilhados: ${sharingError.message}`);
      setLoading(false);
      return;
    }

    const sharedProjectIds = new Set((memberRows || []).map((member) => member.project_id));
    ownedProjects.forEach((project, index) => {
      if ((ownedMemberResults[index].data || []).length > 0) sharedProjectIds.add(project.id);
    });

    setProjects(activeProjects);
    setSharedProjectsCount(activeProjects.filter((project) => sharedProjectIds.has(project.id)).length);
    setTests(testData || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    Promise.resolve().then(fetchData);
  }, [fetchData]);

  const normalize = (status) => status?.toLowerCase().trim() || "";
  const passed = tests.filter((test) => normalize(test.status).includes("pass")).length;
  const failed = tests.filter((test) => normalize(test.status).includes("falh")).length;
  const pending = tests.filter((test) => normalize(test.status).includes("pend")).length;
  const total = tests.length;
  const successRate = total ? Math.round((passed / total) * 100) : 0;
  const chartData = [
    { name: "Passaram", value: passed },
    { name: "Falharam", value: failed },
    { name: "Pendentes", value: pending },
  ].filter((item) => item.value > 0);

  if (loading) {
    return <div className="flex min-h-[50vh] items-center justify-center text-slate-400">Carregando dashboard...</div>;
  }

  if (loadError) {
    return <div className="rounded-2xl border border-rose-400/20 bg-rose-400/[.06] p-5 text-rose-200">{loadError}</div>;
  }

  if (!projects.length) {
    return (
      <motion.section className="mx-auto mt-8 max-w-3xl rounded-2xl border border-white/[.08] bg-[#0f1724] p-7 text-white shadow-xl md:p-10" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <p className="mb-3 text-xs font-semibold uppercase tracking-[.18em] text-blue-300">Bem-vindo ao QA Hub</p>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Seu espaço de qualidade está pronto.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-400">Crie um projeto, adicione cenários de teste e registre as execuções para acompanhar os resultados.</p>
        <div className="my-8 grid gap-3 md:grid-cols-3">
          {["Crie seu primeiro projeto", "Adicione cenários de teste", "Registre e acompanhe execuções"].map((step, index) => (
            <div key={step} className="rounded-xl border border-white/[.07] bg-white/[.025] p-4">
              <span className="mb-3 flex h-7 w-7 items-center justify-center rounded-lg bg-blue-400/10 text-sm font-semibold text-blue-200">{index + 1}</span>
              <p className="text-sm text-slate-300">{step}</p>
            </div>
          ))}
        </div>
        <Link href="/projects" className="inline-flex items-center gap-2 rounded-xl bg-blue-400 px-5 py-3 text-sm font-semibold text-[#08101f] transition hover:bg-blue-300">Criar primeiro projeto <ArrowUpRight size={16} /></Link>
      </motion.section>
    );
  }

  return (
    <motion.div className="mx-auto max-w-7xl space-y-8" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-[.18em] text-blue-300">Workspace QA Hub</p>
          <h1 className="text-2xl font-semibold tracking-tight text-white md:text-3xl">Visão geral</h1>
          <p className="mt-2 text-sm text-slate-500">Acompanhe seus projetos e resultados de teste.</p>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <MetricCard icon={FolderKanban} label="Projetos ativos" value={projects.length} color="blue" />
        <MetricCard icon={UsersRound} label="Projetos compartilhados" value={sharedProjectsCount} color="blue" />
        <MetricCard icon={ListChecks} label="Cenários de teste" value={total} color="blue" />
        <MetricCard icon={CircleCheck} label="Passaram" value={passed} color="green" />
        <MetricCard icon={CircleX} label="Falharam" value={failed} color="red" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
        <div className="rounded-2xl border border-white/[.08] bg-[#0f1724] p-5 md:p-6">
          <div>
            <h2 className="font-medium text-white">Resultados dos cenários</h2>
            <p className="mt-1 text-xs text-slate-500">Distribuição do status atual dos testes</p>
          </div>
          {total === 0 ? (
            <div className="flex h-[230px] items-center justify-center text-sm text-slate-500">Ainda não há cenários de teste cadastrados.</div>
          ) : (
            <div className="mt-3 grid items-center gap-4 sm:grid-cols-[minmax(180px,1fr)_1fr]">
              <div className="h-[230px] min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={3} stroke="none">
                      {chartData.map((item) => <Cell key={item.name} fill={item.name === "Passaram" ? "#34d399" : item.name === "Falharam" ? "#fb7185" : "#fbbf24"} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: "#111a29", border: "1px solid rgba(255,255,255,.1)", borderRadius: 12, color: "#e2e8f0" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-4">
                <div><p className="text-3xl font-semibold text-white">{successRate}%</p><p className="mt-1 text-xs text-slate-500">dos cenários passaram</p><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[.07]"><div className="h-full rounded-full bg-blue-400 transition-all" style={{ width: `${successRate}%` }} /></div></div>
                <StatusLegend color="bg-emerald-400" label="Passaram" value={passed} />
                <StatusLegend color="bg-rose-400" label="Falharam" value={failed} />
                <StatusLegend color="bg-amber-300" label="Pendentes" value={pending} />
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/[.08] bg-[#0f1724] p-5 md:p-6">
          <div className="flex items-start justify-between">
            <div><h2 className="font-medium text-white">Projetos recentes</h2><p className="mt-1 text-xs text-slate-500">Acesse os projetos em andamento</p></div>
            <Link href="/projects" className="text-xs text-blue-300 transition hover:text-blue-200">Todos <ArrowUpRight size={14} className="ml-1 inline" /></Link>
          </div>
          <div className="mt-4 space-y-2">
            {projects.slice(0, 4).map((project) => {
              const projectTests = tests.filter((test) => test.project_id === project.id);
              const projectFailed = projectTests.filter((test) => normalize(test.status).includes("falh")).length;
              const projectPassed = projectTests.filter((test) => normalize(test.status).includes("pass")).length;
              return (
                <Link key={project.id} href={`/project/${project.id}`} className="group flex items-center gap-3 rounded-xl border border-white/[.05] bg-white/[.02] p-3 transition hover:border-blue-300/20 hover:bg-white/[.04]">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-400/10 text-blue-200"><FolderKanban size={17} /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-200 group-hover:text-white">{project.name}</span><span className="mt-1 block text-[11px] text-slate-500">{projectTests.length} {projectTests.length === 1 ? "cenário" : "cenários"} · {projectPassed} passaram</span></span>
                  {projectFailed > 0 ? <span className="rounded-full bg-rose-400/10 px-2 py-1 text-[10px] text-rose-200">{projectFailed} falha{projectFailed === 1 ? "" : "s"}</span> : <ArrowUpRight size={15} className="text-slate-600 transition group-hover:text-blue-200" />}
                </Link>
              );
            })}
          </div>
          <div className="mt-4 flex items-center gap-2 border-t border-white/[.06] pt-4 text-xs text-slate-500"><Clock3 size={14} /> {pending} {pending === 1 ? "cenário pendente" : "cenários pendentes"}</div>
        </div>
      </section>
    </motion.div>
  );
}

function MetricCard({ icon: Icon, label, value, color }) {
  const colors = {
    blue: "border-blue-300/15 bg-blue-300/[.025] text-blue-200",
    green: "border-emerald-400/15 bg-emerald-400/[.025] text-emerald-300",
    red: "border-rose-400/15 bg-rose-400/[.025] text-rose-300",
  };
  return (
    <div className={`flex items-center gap-3 rounded-2xl border bg-[#0f1724] p-4 sm:p-5 ${colors[color]}`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[.045]"><Icon size={19} /></span>
      <div><p className="text-2xl font-semibold leading-none text-white">{value}</p><p className="mt-1.5 text-xs text-slate-500">{label}</p></div>
    </div>
  );
}

function StatusLegend({ color, label, value }) {
  return <div className="flex items-center gap-2 text-xs"><span className={`h-2 w-2 rounded-full ${color}`} /><span className="text-slate-400">{label}</span><span className="ml-auto font-medium text-slate-200">{value}</span></div>;
}
