"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

function authErrorMessage(error) {
  if (
    error.code === "over_email_send_rate_limit" ||
    /email rate limit exceeded/i.test(error.message || "")
  ) {
    return "O limite de envio de e-mails do Supabase foi atingido. Aguarde antes de pedir outro link.";
  }

  return error.message;
}

function authRedirectUrl(path) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
  return new URL(path, baseUrl).toString();
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState("login");
  const [showSetupForm, setShowSetupForm] = useState(false);
  const [setupEmail, setSetupEmail] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  function clearFeedback() {
    setMessage("");
    setErrorMessage("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!email.trim() || !password || isSubmitting) return;

    setIsSubmitting(true);
    clearFeedback();

    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: authRedirectUrl("/auth/callback"),
        },
      });

      setIsSubmitting(false);
      if (error) {
        setErrorMessage(authErrorMessage(error));
        return;
      }

      if (data.session) {
        router.replace("/dashboard");
        return;
      }

      setMessage("Se o cadastro puder ser concluído, enviaremos um link de confirmação para seu e-mail.");
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setIsSubmitting(false);
    if (error) {
      setErrorMessage("E-mail ou senha inválidos. Se ainda não definiu uma senha, use a opção de primeiro acesso abaixo.");
      return;
    }

    router.replace("/dashboard");
  }

  async function sendSetupLink() {
    if (!setupEmail.trim() || isSubmitting) {
      setErrorMessage("Informe seu e-mail primeiro.");
      return;
    }

    setIsSubmitting(true);
    clearFeedback();
    const { error } = await supabase.auth.signInWithOtp({
      email: setupEmail.trim(),
      options: {
        shouldCreateUser: true,
        emailRedirectTo: authRedirectUrl("/auth/callback?next=/set-password"),
      },
    });
    setIsSubmitting(false);

    if (error) {
      setErrorMessage(authErrorMessage(error));
      return;
    }

    setMessage("Se o e-mail puder ser usado, enviaremos um link seguro para primeiro acesso ou configuração da senha.");
  }

  async function sendPasswordReset() {
    if (!email.trim() || isSubmitting) {
      setErrorMessage("Informe seu e-mail primeiro.");
      return;
    }

    setIsSubmitting(true);
    clearFeedback();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: authRedirectUrl("/auth/callback?next=/set-password"),
    });
    setIsSubmitting(false);

    if (error) {
      setErrorMessage(authErrorMessage(error));
      return;
    }

    setMessage("Se a conta existir, enviaremos um link para redefinir sua senha.");
  }

  return (
    <main className="fixed inset-0 z-50 flex min-h-screen items-center justify-center overflow-y-auto bg-[#080d16] px-5 py-10 text-white">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/10" />

      <section className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-white/10 bg-[#111a29] p-6 shadow-2xl shadow-black/40">
        <div className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-blue-500/20 blur-3xl" />

        <div className="relative">
          <p className="mb-3 text-2xl font-extrabold tracking-[0.2em] text-blue-200 drop-shadow-[0_0_12px_rgba(251,146,60,0.4)]">
            QA HUB
          </p>
          <h1 className="text-lg font-semibold tracking-tight">
            {mode === "signup" ? "Criar sua conta" : "Bem-vindo de volta"}
          </h1>
          <p className="mt-1 text-xs text-neutral-400">
            {mode === "signup" ? "Comece a organizar seus testes." : "Entre para continuar."}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-3">
            <label htmlFor="login-email" className="sr-only">E-mail</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="E-mail"
              className="w-full rounded-lg border border-white/10 bg-white/[0.06] px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-neutral-500 focus:border-white/30 focus:bg-white/[0.08]"
            />

            <label htmlFor="login-password" className="sr-only">Senha</label>
            <input
              id="login-password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={mode === "signup" ? "Crie uma senha (mínimo 8 caracteres)" : "Senha"}
              className="w-full rounded-lg border border-white/10 bg-white/[0.06] px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-neutral-500 focus:border-white/30 focus:bg-white/[0.08]"
            />

            {mode === "login" && (
              <div className="flex justify-end">
                <button type="button" onClick={sendPasswordReset} className="text-[11px] text-blue-200 hover:text-blue-100">
                  Esqueci a senha
                </button>
              </div>
            )}

            {message && (
              <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                {message}
              </p>
            )}

            {errorMessage && (
              <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting || !email.trim() || !password}
              className="w-full rounded-lg bg-white py-2.5 text-sm font-medium text-black transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? "Aguarde..." : mode === "signup" ? "Criar conta" : "Entrar"}
            </button>
          </form>

          {mode === "login" ? (
            <div className="mt-4 space-y-3 text-center text-xs">
              <button
                type="button"
                onClick={() => { clearFeedback(); setShowSetupForm((visible) => !visible); }}
                className="w-full rounded-lg border border-blue-300/20 bg-blue-300/[.06] px-3 py-2.5 font-medium text-blue-100 transition hover:bg-blue-300/[.1]"
              >
                Primeiro acesso? Receber link para criar senha
              </button>
              {showSetupForm && <div className="space-y-2 rounded-lg border border-white/10 bg-black/10 p-3 text-left">
                <label htmlFor="setup-email" className="block text-neutral-300">Informe seu e-mail para entrar ou criar a conta</label>
                <input
                  id="setup-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={setupEmail}
                  onChange={(event) => setSetupEmail(event.target.value)}
                  placeholder="seu@email.com"
                  className="w-full rounded-lg border border-white/10 bg-white/[0.06] px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-neutral-500 focus:border-white/30"
                />
                <button type="button" disabled={isSubmitting || !setupEmail.trim()} onClick={sendSetupLink} className="w-full rounded-lg bg-blue-300 px-3 py-2.5 font-medium text-[#08101f] transition hover:bg-blue-200 disabled:cursor-not-allowed disabled:opacity-50">
                  {isSubmitting ? "Enviando..." : "Enviar link de primeiro acesso"}
                </button>
              </div>}
              <p className="text-neutral-500">
                Ainda não tem conta?{" "}
                <button type="button" onClick={() => { clearFeedback(); setShowSetupForm(false); setMode("signup"); }} className="text-neutral-300 hover:text-white">
                  Criar conta
                </button>
              </p>
            </div>
          ) : (
            <p className="mt-4 text-center text-xs text-neutral-400">
              Já tem conta?{" "}
              <button type="button" onClick={() => { clearFeedback(); setShowSetupForm(false); setMode("login"); }} className="text-blue-200 hover:text-blue-100">
                Entrar
              </button>
            </p>
          )}

          <p className="mt-5 text-center text-[11px] leading-relaxed text-neutral-500">
            Suas credenciais são protegidas pelo Supabase Auth.
          </p>
        </div>
      </section>
    </main>
  );
}
