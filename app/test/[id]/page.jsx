"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Check, X, Hourglass } from "lucide-react";

export default function TestPage() {
  const params = useParams();
  const id = params.id;

  const [test, setTest] = useState(null);
  const [testError, setTestError] = useState("");
  const [notes, setNotes] = useState("");
  const [editing, setEditing] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [title, setTitle] = useState("");
  const [executions, setExecutions] = useState([]);
  const [historyAvailable, setHistoryAvailable] = useState(null);
  const [historyMessage, setHistoryMessage] = useState("");
  const [executionResult, setExecutionResult] = useState("");
  const [executionObservations, setExecutionObservations] = useState("");
  const [savingExecution, setSavingExecution] = useState(false);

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
  }, [id]);

  const fetchExecutions = useCallback(async () => {
    setHistoryAvailable(null);
    setHistoryMessage("");
    const { data, error } = await supabase
      .from("test_executions")
      .select("id, test_case_id, test_case_title, result, executed_at, observations")
      .eq("test_case_id", id)
      .order("executed_at", { ascending: false })
      .order("id", { ascending: false });

    if (error) {
      setHistoryAvailable(false);
      setHistoryMessage(`Não foi possível carregar o histórico: ${error.message}`);
      return;
    }

    setHistoryAvailable(true);
    setHistoryMessage("");
    setExecutions(data || []);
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
      passou: "bg-green-100 text-green-800",
      falhou: "bg-red-100 text-red-800",
      pendente: "bg-yellow-100 text-yellow-800",
    }[normalizedResult] || "bg-gray-100 text-gray-700";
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

  async function saveExecution() {
    if (!executionResult || savingExecution || !test) return;

    setSavingExecution(true);
    const { error } = await supabase.from("test_executions").insert({
      test_case_id: id,
      test_case_title: test.title,
      result: executionResult,
      observations: executionObservations.trim() || null,
    });

    if (error) {
      setHistoryMessage(`Não foi possível salvar a execução: ${error.message}`);
      setSavingExecution(false);
      return;
    }

    setExecutionResult("");
    setExecutionObservations("");
    setHistoryMessage("");
    setSavingExecution(false);
    await Promise.all([fetchTest(), fetchExecutions()]);
  }

  if (testError && !test) return <p className="p-6 text-red-700">{testError}</p>;
  if (!test) return <p className="p-6">Carregando...</p>;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mb-8">
        <div className="flex items-center justify-between mb-2">
          {!editingTitle ? (
            <h1 className="text-3xl font-bold text-gray-900">{test.title}</h1>
          ) : (
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="text-3xl font-bold text-gray-900 border-b border-gray-300 focus:outline-none focus:border-blue-500 bg-transparent"
            />
          )}

          {!editingTitle ? (
            <button
              onClick={() => setEditingTitle(true)}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm transition"
            >
              Editar
            </button>
          ) : (
            <button
              onClick={saveTitle}
              className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm transition"
            >
              Salvar
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-gray-800 font-medium">
          {test.status?.toLowerCase() === "passou" && <><Check className="text-green-600 w-5 h-5" /><span>Passou</span></>}
          {test.status?.toLowerCase() === "falhou" && <><X className="text-red-600 w-5 h-5" /><span>Falhou</span></>}
          {test.status?.toLowerCase() === "pendente" && <><Hourglass className="text-yellow-600 w-5 h-5" /><span>Pendente</span></>}
        </div>
      </div>

      <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200 max-w-2xl mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-800">Última execução</h2>
            {executions[0] && (
              <p className="text-sm text-gray-500 mt-1">
                {formatExecutionDate(executions[0].executed_at)}
              </p>
            )}
          </div>
          {executions[0] ? (
            <span className={`px-3 py-1 rounded-full text-sm font-medium ${resultClass(executions[0].result)}`}>
              {resultLabel(executions[0].result)}
            </span>
          ) : (
            <span className="text-sm text-gray-500">
              {historyAvailable === null
                ? "Carregando histórico..."
                : historyAvailable
                ? "Nenhuma execução registrada"
                : "Indisponível"}
            </span>
          )}
        </div>

        {historyAvailable && (
          <div className="border-t border-gray-100 pt-4">
            <h3 className="font-medium text-gray-800 mb-3">Registrar execução</h3>
            <label className="block text-sm text-gray-600 mb-1" htmlFor="execution-result">
              Resultado
            </label>
            <select
              id="execution-result"
              value={executionResult}
              onChange={(event) => setExecutionResult(event.target.value)}
              className="border border-gray-300 p-2 w-full mb-3 rounded text-gray-800"
            >
              <option value="">Selecione o resultado</option>
              <option value="passou">Passou</option>
              <option value="falhou">Falhou</option>
              <option value="pendente">Pendente</option>
            </select>
            <label className="block text-sm text-gray-600 mb-1" htmlFor="execution-observations">
              Observações da execução (opcional)
            </label>
            <textarea
              id="execution-observations"
              value={executionObservations}
              onChange={(event) => setExecutionObservations(event.target.value)}
              rows={3}
              className="border border-gray-300 p-2 w-full mb-3 rounded text-gray-800"
              placeholder="Descreva o resultado observado..."
            />
            <button
              onClick={saveExecution}
              disabled={!executionResult || savingExecution}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm transition"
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

      <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200 max-w-2xl mb-6">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">
          Histórico de execuções
        </h2>
        {historyAvailable && executions.length === 0 && (
          <p className="text-gray-600">Este cenário ainda não possui execuções.</p>
        )}
        {historyAvailable && executions.length > 0 && (
          <ol className="space-y-3">
            {executions.map((execution) => (
              <li key={execution.id} className="border border-gray-200 rounded-lg p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${resultClass(execution.result)}`}>
                    {resultLabel(execution.result)}
                  </span>
                  <time className="text-sm text-gray-500" dateTime={execution.executed_at}>
                    {formatExecutionDate(execution.executed_at)}
                  </time>
                </div>
                {execution.observations && (
                  <p className="text-gray-700 mt-3 whitespace-pre-wrap">
                    {execution.observations}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
        {historyAvailable === false && (
          <p className="text-sm text-gray-600">
            Não foi possível consultar as execuções. Veja o aviso acima para conferir o erro retornado pelo Supabase.
          </p>
        )}
      </section>

      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200 max-w-2xl">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Observações</h2>

          {!editing ? (
            <button
              onClick={() => setEditing(true)}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm transition"
            >
              Editar
            </button>
          ) : (
            <button
              onClick={saveNotes}
              className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm transition"
            >
              Salvar
            </button>
          )}
        </div>

        {!editing ? (
          <p className="text-gray-600 leading-relaxed">
            {test.notes || "Nenhuma observação adicionada."}
          </p>
        ) : (
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className="w-full border border-gray-300 rounded-lg p-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            rows={5}
          />
        )}
      </div>
    </div>
  );
}
