"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function SetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [email, setEmail] = useState("");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const router = useRouter();

  useEffect(() => {
    async function loadSession() {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) {
        setErrorMessage("Sua sessão não está ativa. Solicite um novo link para configurar a senha.");
        setReady(true);
        return;
      }

      setEmail(data.session.user.email || "");
      setReady(true);
    }

    loadSession();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");

    if (password.length < 8) {
      setErrorMessage("Use uma senha com pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setErrorMessage("As senhas não coincidem.");
      return;
    }

    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setMessage("Senha salva. Redirecionando para o Dashboard...");
    router.replace("/dashboard");
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg items-center justify-center">
      <section className="w-full rounded-2xl border border-gray-200 bg-white p-7 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-600">QA Hub</p>
        <h1 className="mt-2 text-2xl font-bold text-gray-900">
          Configurar senha
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          {ready && email ? `Conta: ${email}` : "Defina uma senha para entrar sem solicitar um link por e-mail."}
        </p>

        {!ready ? (
          <p className="mt-6 text-sm text-gray-500">Validando sua sessão...</p>
        ) : errorMessage && !email ? (
          <div className="mt-6 space-y-4">
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {errorMessage}
            </p>
            <button onClick={() => router.replace("/login")} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
              Voltar ao login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <label className="block text-sm font-medium text-gray-700" htmlFor="new-password">
              Nova senha
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />

            <label className="block text-sm font-medium text-gray-700" htmlFor="confirm-password">
              Confirmar senha
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />

            {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
            {errorMessage && <p role="alert" className="text-sm text-red-700">{errorMessage}</p>}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? "Salvando..." : "Salvar senha"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
