"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { Check, X, Hourglass, Folder, ImagePlus } from "lucide-react";

export default function TestPage() {
  const params = useParams();
  const id = params.id;

  const [test, setTest] = useState(null);
  const [testError, setTestError] = useState("");
  const [notes, setNotes] = useState("");
  const [folderName, setFolderName] = useState("");
  const [folderMessage, setFolderMessage] = useState("");
  const [editing, setEditing] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [title, setTitle] = useState("");
  const [executions, setExecutions] = useState([]);
  const [historyAvailable, setHistoryAvailable] = useState(null);
  const [historyMessage, setHistoryMessage] = useState("");
  const [executionResult, setExecutionResult] = useState("");
  const [executionObservations, setExecutionObservations] = useState("");
  const [executionImage, setExecutionImage] = useState(null);
  const [executionImagePreview, setExecutionImagePreview] = useState("");
  const [executionImageError, setExecutionImageError] = useState("");
  const [savingExecution, setSavingExecution] = useState(false);

  useEffect(() => {
    if (!executionImage) {
      setExecutionImagePreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(executionImage);
    setExecutionImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [executionImage]);

  const fetchTest = useCallback(async () => {
    const { data, error } = await supabase
      .from("test_cases")
      .select("*")
      .eq("id", id)
      .single();

    if (error) {
      setTest(null);
      setTestError(`Não foi possível carregar o cenário: ${error.message}`);
      return;
    }

    setTestError("");
    setTest(data);
    setNotes(data?.notes || "");
    setTitle(data?.title || "");
    setFolderName(data?.folder_name || "");
  }, [id]);

  const fetchExecutions = useCallback(async () => {
    setHistoryAvailable(null);
    setHistoryMessage("");
    let { data, error } = await supabase
      .from("test_executions")
      .select("id, test_case_id, test_case_title, result, executed_at, observations, evidence_image_path")
      .eq("test_case_id", id)
      .order("executed_at", { ascending: false })
      .order("id", { ascending: false });

    if (error && (error.code === "42703" || error.code === "PGRST204")) {
      ({ data, error } = await supabase
        .from("test_executions")
        .select("id, test_case_id, test_case_title, result, executed_at, observations")
        .eq("test_case_id", id)
        .order("executed_at", { ascending: false })
        .order("id", { ascending: false }));
    }

    if (error) {
      setHistoryAvailable(false);
      setHistoryMessage(`Não foi possível carregar o histórico: ${error.message}`);
      return;
    }

    const rows = data || [];
    const rowsWithImages = await Promise.all(rows.map(async (execution) => {
      if (!execution.evidence_image_path) return execution;
      const { data: signedData } = await supabase.storage
        .from("execution-evidence")
        .createSignedUrl(execution.evidence_image_path, 60 * 15);
      return { ...execution, evidence_image_url: signedData?.signedUrl || "" };
    }));
    setHistoryAvailable(true);
    setHistoryMessage("");
    setExecutions(rowsWithImages);
  }, [id]);

  useEffect(() => {
    if (id) {
      Promise.resolve().then(() => Promise.all([
        fetchTest(),
        fetchExecutions(),
      ]));
    }
  }, [id, fetchTest, fetchExecutions]);

  function formatExecutionDate(value) {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(value));
  }

  function resultLabel(result) {
    const normalizedResult = result?.toLowerCase();
    return {
      passou: "Passou",
      falhou: "Falhou",
      pendente: "Pendente",
    }[normalizedResult] || result;
  }

  function resultClass(result) {
    const normalizedResult = result?.toLowerCase();
    return {
      passou: "bg-emerald-400/10 text-emerald-300",
      falhou: "bg-rose-400/10 text-rose-300",
      pendente: "bg-amber-300/10 text-amber-200",
    }[normalizedResult] || "bg-white/[.06] text-slate-300";
  }

  async function saveNotes() {
    const { data, error } = await supabase
      .from("test_cases")
      .update({ notes })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      setTestError(`Não foi possível salvar as observações: ${error.message}`);
      return;
    }
    if (!data) {
      setTestError("As observações não foram salvas. Sua conta pode não ter acesso a este cenário.");
      return;
    }

    setEditing(false);
    await fetchTest();
  }

  async function saveTitle() {
    const { data, error } = await supabase
      .from("test_cases")
      .update({ title })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      setTestError(`Não foi possível salvar o título: ${error.message}`);
      return;
    }
    if (!data) {
      setTestError("O título não foi salvo. Sua conta pode não ter acesso a este cenário.");
      return;
    }

    setEditingTitle(false);
    await fetchTest();
  }

  async function saveFolder() {
    const { data, error } = await supabase
      .from("test_cases")
      .update({ folder_name: folderName.trim() || null })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      setFolderMessage(`Não foi possível salvar a pasta: ${error.message}`);
      return;
    }
    if (!data) {
      setFolderMessage("A pasta não foi salva. Sua conta pode não ter acesso a este cenário.");
      return;
    }

    setFolderMessage("Pasta atualizada.");
    await fetchTest();
  }

  async function saveExecution() {
    if (!executionResult || savingExecution || !test) return;

    setSavingExecution(true);
    setHistoryMessage("");
    let evidencePath = null;
    const executionId = crypto.randomUUID();

    if (executionImage) {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        setHistoryMessage("Sua sessão expirou. Entre novamente antes de salvar a execução.");
        setSavingExecution(false);
        return;
      }

      const extension = executionImage.type === "image/jpeg" ? "jpg" : executionImage.type === "image/png" ? "png" : "webp";
      evidencePath = `${test.id}/${userData.user.id}/${executionId}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from("execution-evidence")
        .upload(evidencePath, executionImage, {
          contentType: executionImage.type,
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) {
        setHistoryMessage(`Não foi possível anexar a imagem: ${uploadError.message}`);
        setSavingExecution(false);
        return;
      }
    }

    const executionPayload = {
      test_case_id: id,
      test_case_title: test.title,
      result: executionResult,
      observations: executionObservations.trim() || null,
    };
    if (evidencePath) {
      executionPayload.id = executionId;
      executionPayload.evidence_image_path = evidencePath;
    }
    const { data: execution, error } = await supabase.from("test_executions").insert(executionPayload).select("id").single();

    if (error) {
      if (evidencePath) {
        await supabase.storage.from("execution-evidence").remove([evidencePath]);
      }
      setHistoryMessage(`Não foi possível salvar a execução: ${error.message}`);
      setSavingExecution(false);
      return;
    }

    setExecutionResult("");
    setExecutionObservations("");
    setExecutionImage(null);
    setExecutionImageError("");
    setHistoryMessage("");
    setSavingExecution(false);
    let reportErrorMessage = "";
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (accessToken && execution?.id) {
      const reportResponse = await fetch("/api/github/report", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ executionId: execution.id }),
      });
      if (!reportResponse.ok) {
        const reportResult = await reportResponse.json().catch(() => ({}));
        reportErrorMessage = reportResult.error || "A execução foi salva, mas o relatório não foi publicado no GitHub.";
      }
    }
    await Promise.all([fetchTest(), fetchExecutions()]);
    if (reportErrorMessage) setHistoryMessage(reportErrorMessage);
  }

  function handleExecutionImageChange(event) {
    const file = event.target.files?.[0] || null;
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setExecutionImage(null);
      setExecutionImageError("Anexe uma imagem JPG, PNG ou WebP.");
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setExecutionImage(null);
      setExecutionImageError("A imagem deve ter no máximo 5 MB.");
      event.target.value = "";
      return;
    }
    setExecutionImage(file);
    setExecutionImageError("");
  }

  if (testError && !test) return <p className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-5 text-rose-200">{testError}</p>;
  if (!test) return <p className="p-5 text-slate-400">Carregando...</p>;

  return (
    <div className="min-h-full bg-[#080d16]">
      <div className="mb-8">
        <div className="flex items-center justify-between mb-2">
          {!editingTitle ? (
            <h1 className="text-2xl font-semibold tracking-tight text-white">{test.title}</h1>
          ) : (
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="text-2xl font-semibold tracking-tight text-white border-b border-slate-600 focus:outline-none focus:border-blue-400 bg-transparent"
            />
          )}

          {!editingTitle ? (
            <button
              onClick={() => setEditingTitle(true)}
              className="bg-blue-400 hover:bg-blue-300 text-[#08101f] font-semibold px-4 py-2 rounded-xl text-sm transition"
            >
              Editar
            </button>
          ) : (
            <button
              onClick={saveTitle}
              className="bg-blue-400 hover:bg-blue-300 text-[#08101f] font-semibold px-4 py-2 rounded-xl text-sm transition"
            >
              Salvar
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-slate-200 font-medium">
          {test.status?.toLowerCase() === "passou" && <><Check className="text-green-600 w-5 h-5" /><span>Passou</span></>}
          {test.status?.toLowerCase() === "falhou" && <><X className="text-red-600 w-5 h-5" /><span>Falhou</span></>}
          {test.status?.toLowerCase() === "pendente" && <><Hourglass className="text-yellow-600 w-5 h-5" /><span>Pendente</span></>}
        </div>
      </div>

      <section className="mb-6 flex max-w-3xl flex-wrap items-end gap-3 rounded-2xl border border-white/[.08] bg-[#0f1724] p-4">
        <div className="min-w-[220px] flex-1">
          <label htmlFor="test-folder" className="mb-1.5 flex items-center gap-1.5 text-sm text-slate-300"><Folder size={14} className="text-blue-300" /> Pasta do cenário</label>
          <input id="test-folder" value={folderName} maxLength={80} onChange={(event) => { setFolderName(event.target.value); setFolderMessage(""); }} placeholder="Ex.: Login, Dashboard, Interface" className="w-full rounded-lg border border-white/10 bg-white/[.04] px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-300/40" />
        </div>
        <button type="button" onClick={saveFolder} className="rounded-lg bg-blue-400 px-4 py-2 text-sm font-semibold text-[#08101f] transition hover:bg-blue-300">Salvar pasta</button>
        {folderMessage && <p role="status" className="w-full text-xs text-emerald-300">{folderMessage}</p>}
      </section>

      <section className="bg-[#0f1724] p-6 rounded-2xl shadow-sm border border-white/[.08] max-w-3xl mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-200">Última execução</h2>
            {executions[0] && (
              <p className="text-sm text-slate-500 mt-1">
                {formatExecutionDate(executions[0].executed_at)}
              </p>
            )}
          </div>
          {executions[0] ? (
            <span className={`px-3 py-1 rounded-full text-sm font-medium ${resultClass(executions[0].result)}`}>
              {resultLabel(executions[0].result)}
            </span>
          ) : (
            <span className="text-sm text-slate-500">
              {historyAvailable === null
                ? "Carregando histórico..."
                : historyAvailable
                ? "Nenhuma execução registrada"
                : "Indisponível"}
            </span>
          )}
        </div>

        {historyAvailable && (
          <div className="border-t border-white/[.08] pt-4">
            <h3 className="font-medium text-slate-200 mb-3">Registrar execução</h3>
            <label className="block text-sm text-slate-400 mb-1" htmlFor="execution-result">
              Resultado
            </label>
            <select
              id="execution-result"
              value={executionResult}
              onChange={(event) => setExecutionResult(event.target.value)}
              style={{ colorScheme: "dark" }}
              className="border border-white/10 bg-white/[.04] p-2 w-full mb-3 rounded text-white"
            >
              <option value="" className="bg-[#111a29] text-slate-300">Selecione o resultado</option>
              <option value="passou" className="bg-[#111a29] text-slate-100">Passou</option>
              <option value="falhou" className="bg-[#111a29] text-slate-100">Falhou</option>
              <option value="pendente" className="bg-[#111a29] text-slate-100">Pendente</option>
            </select>
            <label className="block text-sm text-slate-400 mb-1" htmlFor="execution-observations">
              Observações da execução (opcional)
            </label>
            <textarea
              id="execution-observations"
              value={executionObservations}
              onChange={(event) => setExecutionObservations(event.target.value)}
              rows={3}
              className="border border-white/10 bg-white/[.04] p-2 w-full mb-3 rounded text-white"
              placeholder="Descreva o resultado observado..."
            />
            <div className="mb-3">
              <span className="mb-1.5 block text-sm text-slate-400">Imagem da evidência (opcional)</span>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="execution-evidence-image" className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[.05]">
                  <ImagePlus size={15} className="text-blue-300" />
                  {executionImage ? "Trocar imagem" : "Anexar imagem"}
                </label>
                <input
                  id="execution-evidence-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleExecutionImageChange}
                  disabled={savingExecution}
                  className="sr-only"
                />
                {executionImage && <>
                  <span className="max-w-[220px] truncate text-xs text-slate-500">{executionImage.name}</span>
                  <button type="button" onClick={() => { setExecutionImage(null); setExecutionImageError(""); }} disabled={savingExecution} className="rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-white/[.05] hover:text-white">Remover</button>
                </>}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">JPG, PNG ou WebP, até 5 MB. Só pessoas com acesso ao projeto podem ver a imagem.</p>
              {executionImagePreview && <div className="mt-3 flex items-start gap-3">
                <Image src={executionImagePreview} alt="Prévia da evidência anexada" width={640} height={480} unoptimized className="max-h-40 max-w-full rounded-lg border border-white/10 object-contain" />
              </div>}
              {executionImageError && <p role="alert" className="mt-2 text-xs text-rose-300">{executionImageError}</p>}
            </div>
            <button
              type="button"
              onClick={saveExecution}
              disabled={!executionResult || savingExecution}
              className="bg-blue-400 hover:bg-blue-300 disabled:opacity-50 text-[#08101f] font-semibold px-4 py-2 rounded-xl text-sm transition"
            >
              {savingExecution ? "Salvando..." : "Salvar execução"}
            </button>
          </div>
        )}

        {historyMessage && (
          <p className="mt-4 rounded-lg border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-900">
            {historyMessage}
          </p>
        )}
      </section>

      <section className="bg-[#0f1724] p-6 rounded-2xl shadow-sm border border-white/[.08] max-w-3xl mb-6">
        <h2 className="text-lg font-semibold text-slate-200 mb-4">
          Histórico de execuções
        </h2>
        {historyAvailable && executions.length === 0 && (
          <p className="text-slate-400">Este cenário ainda não possui execuções.</p>
        )}
        {historyAvailable && executions.length > 0 && (
          <ol className="space-y-3">
            {executions.map((execution) => (
              <li key={execution.id} className="border border-white/[.08] rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${resultClass(execution.result)}`}>
                    {resultLabel(execution.result)}
                  </span>
                  <time className="text-sm text-slate-500" dateTime={execution.executed_at}>
                    {formatExecutionDate(execution.executed_at)}
                  </time>
                </div>
                {execution.observations && (
                  <p className="text-slate-300 mt-3 whitespace-pre-wrap">
                    {execution.observations}
                  </p>
                )}
                {execution.evidence_image_url && <a href={execution.evidence_image_url} target="_blank" rel="noreferrer" className="mt-3 inline-block">
                  <Image src={execution.evidence_image_url} alt="Imagem anexada à execução" width={800} height={600} unoptimized className="max-h-64 max-w-full rounded-lg border border-white/10 object-contain" />
                </a>}
              </li>
            ))}
          </ol>
        )}
        {historyAvailable === false && (
          <p className="text-sm text-slate-400">
            Não foi possível consultar as execuções. Veja o aviso acima para conferir o erro retornado pelo Supabase.
          </p>
        )}
      </section>

      <div className="bg-[#0f1724] p-6 rounded-2xl shadow-sm border border-white/[.08] max-w-3xl">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-semibold text-slate-200">Observações</h2>

          {!editing ? (
            <button
              onClick={() => setEditing(true)}
              className="bg-blue-400 hover:bg-blue-300 text-[#08101f] font-semibold px-4 py-2 rounded-xl text-sm transition"
            >
              Editar
            </button>
          ) : (
            <button
              onClick={saveNotes}
              className="bg-blue-400 hover:bg-blue-300 text-[#08101f] font-semibold px-4 py-2 rounded-xl text-sm transition"
            >
              Salvar
            </button>
          )}
        </div>

        {!editing ? (
          <p className="text-slate-400 leading-relaxed">
            {test.notes || "Nenhuma observação adicionada."}
          </p>
        ) : (
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className="w-full border border-white/10 rounded-lg bg-white/[.04] p-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-400"
            rows={5}
          />
        )}
      </div>
    </div>
  );
}
