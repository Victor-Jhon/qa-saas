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
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showSignupPasswords, setShowSignupPasswords] = useState(false);
  const [mode, setMode] = useState("login");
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

    if (mode === "signup" && password !== passwordConfirmation) {
      setErrorMessage("As senhas não coincidem.");
      return;
    }

    setIsSubmitting(true);
    clearFeedback();

    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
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
      setMessage("Cadastro criado. Se a sessão não iniciar, confira se a confirmação de e-mail está desativada no Supabase.");
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setIsSubmitting(false);
    if (error) {
      setErrorMessage("E-mail ou senha inválidos. Se esqueceu a senha, use a opção de recuperação abaixo.");
      return;
    }

    router.replace("/dashboard");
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

            <label htmlFor="login-password" className={mode === "signup" ? "block text-xs text-neutral-300" : "sr-only"}>
              {mode === "signup" ? "Criar senha (mínimo 8 caracteres)" : "Senha"}
            </label>
            <input
              id="login-password"
              type={mode === "signup" && showSignupPasswords ? "text" : "password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={mode === "signup" ? "Crie uma senha (mínimo 8 caracteres)" : "Senha"}
              className="w-full rounded-lg border border-white/10 bg-white/[0.06] px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-neutral-500 focus:border-white/30 focus:bg-white/[0.08]"
            />

            {mode === "signup" && (
              <>
                <label htmlFor="signup-password-confirmation" className="block text-xs text-neutral-300">Confirmar senha</label>
                <input
                  id="signup-password-confirmation"
                  type={showSignupPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={passwordConfirmation}
                  onChange={(event) => setPasswordConfirmation(event.target.value)}
                  placeholder="Confirme sua senha"
                  className="w-full rounded-lg border border-white/10 bg-white/[0.06] px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-neutral-500 focus:border-white/30 focus:bg-white/[0.08]"
                />
                <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-400">
                  <input
                    type="checkbox"
                    checked={showSignupPasswords}
                    onChange={(event) => setShowSignupPasswords(event.target.checked)}
                    className="accent-blue-300"
                  />
                  Mostrar senhas
                </label>
              </>
            )}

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
              disabled={isSubmitting || !email.trim() || !password || (mode === "signup" && !passwordConfirmation)}
              className="w-full rounded-lg bg-white py-2.5 text-sm font-medium text-black transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? "Aguarde..." : mode === "signup" ? "Criar conta" : "Entrar"}
            </button>
          </form>

          {mode === "login" ? (
            <p className="mt-4 text-center text-xs text-neutral-500">
              Ainda não tem conta?{" "}
              <button type="button" onClick={() => { clearFeedback(); setPassword(""); setPasswordConfirmation(""); setMode("signup"); }} className="text-neutral-300 hover:text-white">
                Criar conta
              </button>
            </p>
          ) : (
            <p className="mt-4 text-center text-xs text-neutral-400">
              Já tem conta?{" "}
              <button type="button" onClick={() => { clearFeedback(); setPasswordConfirmation(""); setMode("login"); }} className="text-blue-200 hover:text-blue-100">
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
