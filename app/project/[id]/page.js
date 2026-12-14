"use client";

import { useCallback, useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { Check, X, Hourglass } from "lucide-react";

export default function ProjectPage() {
  const params = useParams();
  const projectId = params.id;

  const [tests, setTests] = useState([]);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState(""); // ✅ corrigido
  const [isOpen, setIsOpen] = useState(false);
  const [project, setProject] = useState(null);
  const [projectError, setProjectError] = useState("");
  const [testsError, setTestsError] = useState("");
  const [historyAvailable, setHistoryAvailable] = useState(false);
  const [checkingHistory, setCheckingHistory] = useState(true);
  const [historyNotice, setHistoryNotice] = useState("");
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
    const { data, error } = await supabase
      .from("projects")
      .select("*")
      .eq("id", projectId)
      .single();

    if (error) {
      setProjectError(`Não foi possível carregar o projeto: ${error.message}`);
      return;
    }

    setProjectError("");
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

  // ✅ métricas corrigidas
  const passed = tests.filter((t) => t.status?.toLowerCase() === "passou").length;
  const failed = tests.filter((t) => t.status?.toLowerCase() === "falhou").length;
  const pending = tests.filter((t) => t.status?.toLowerCase() === "pendente").length;

  return (
    <div>

      {/* HEADER */}
      <div className="mb-6 border-b pb-3 flex items-center gap-3">
        <div className="bg-white text-gray-800 w-10 h-10 flex items-center justify-center rounded-lg">
          📁
        </div>

        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            {project?.name || "Carregando..."}
          </h1>
          <p className="text-gray-600 text-sm">
            Gerencie seus casos de teste
          </p>
        </div>
      </div>

      {/* MÉTRICAS */}
      <div className="grid md:grid-cols-3 gap-4 mb-6">
        <div className="bg-green-500 text-white p-5 rounded-xl">
          {passed} Passaram
        </div>

        <div className="bg-red-500 text-white p-5 rounded-xl">
          {failed} Falharam
        </div>

        <div className="bg-yellow-500 text-white p-5 rounded-xl">
          {pending} Pendentes
        </div>
      </div>

      {/* HEADER LISTA */}
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold text-black">
          Casos de Teste
        </h1>

        <button
          onClick={() => setIsOpen(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded"
        >
          + Novo Teste
        </button>
      </div>

      {!historyAvailable && !checkingHistory && historyNotice && (
        <div className="mb-4 rounded-lg border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-900">
          {historyNotice}
        </div>
      )}

      {(projectError || testsError) && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {projectError || testsError}
        </div>
      )}

      {/* LISTA */}
      <ul className="space-y-3">
        {tests.length === 0 && !testsError && (
          <li className="rounded-lg border border-gray-200 bg-white p-4 text-gray-600">
            Este projeto ainda não possui cenários.
          </li>
        )}
        {tests.map((t) => (
  <li
  key={t.id}
  onClick={() => router.push(`/test/${t.id}`)}
  className="flex justify-between items-center bg-white p-4 rounded shadow border cursor-pointer hover:bg-gray-50 transition"
>

  {/* CONTEÚDO */}
  <div>
    <p className="font-medium text-gray-800">
      {t.title}
    </p>

    {t.notes && (
      <p className="text-sm text-gray-500">
        {t.notes}
      </p>
    )}
  </div>

  {/* AÇÕES */}
  <div className="flex items-center gap-3">

    {/* STATUS BOTÕES */}
    <button
      disabled={checkingHistory || !historyAvailable}
      onClick={(e) => {
        e.stopPropagation();
        updateStatus(t.id, "passou");
      }}
      className="w-4 h-4 rounded-full bg-green-500 hover:scale-110 transition disabled:opacity-50"
    />

    <button
      disabled={checkingHistory || !historyAvailable}
      onClick={(e) => {
        e.stopPropagation();
        updateStatus(t.id, "falhou");
      }}
      className="w-4 h-4 rounded-full bg-red-500 hover:scale-110 transition disabled:opacity-50"
    />

    <button
      disabled={checkingHistory || !historyAvailable}
      onClick={(e) => {
        e.stopPropagation();
        updateStatus(t.id, "pendente");
      }}
      className="w-4 h-4 rounded-full bg-yellow-500 hover:scale-110 transition disabled:opacity-50"
    />

    {/* STATUS VISUAL */}
    <span>
      {t.status?.toLowerCase() === "passou" && (
        <Check className="text-green-500 w-5 h-5" />
      )}

      {t.status?.toLowerCase() === "falhou" && (
        <X className="text-red-500 w-5 h-5" />
      )}

      {t.status?.toLowerCase() === "pendente" && (
        <Hourglass className="text-yellow-500 w-5 h-5" />
      )}
    </span>

    {/* DELETE */}
    <button
      onClick={(e) => {
        e.stopPropagation();
        deleteTest(t.id);
      }}
      className="text-red-500 hover:scale-110 transition"
    >
      🗑️
    </button>

  </div>

</li>
        ))}
      </ul>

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
              Novo Teste
            </h2>

            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nome do teste"
              className="border p-2 w-full mb-3 rounded text-gray-900"
            />

            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observações..."
              className="border p-2 w-full mb-4 rounded text-gray-900"
            />

            <div className="flex justify-end gap-2">
              <button onClick={() => setIsOpen(false)}>
                Cancelar
              </button>

              <button
                onClick={() => {
                  addTest();
                }}
                className="bg-blue-600 text-white px-4 py-2 rounded"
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
