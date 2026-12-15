"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function Callback() {
  const router = useRouter();
  const [message, setMessage] = useState("Finalizando login...");
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    async function handleAuth() {
      const url = new URL(window.location.href);
      const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
      const destination = url.searchParams.get("next") === "/set-password"
        || hash.get("type") === "recovery"
        ? "/set-password"
        : "/dashboard";
      const authError = url.searchParams.get("error_description")
        || hash.get("error_description");

      if (authError) {
        setMessage("O link de acesso expirou ou já foi utilizado. Volte ao login e solicite um novo link.");
        return;
      }

      const code = url.searchParams.get("code");
      if (code) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error && data.session) {
          router.replace(destination);
          return;
        }

        console.error("Falha ao concluir login pelo código:", error?.message);
        setMessage("Não foi possível validar este link. Ele pode ter expirado ou já ter sido utilizado; solicite outro pelo login.");
        return;
      }

      const tokenHash = url.searchParams.get("token_hash");
      const otpType = url.searchParams.get("type");
      if (tokenHash && otpType) {
        const { data, error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: otpType,
        });
        if (!error && data.session) {
          router.replace(otpType === "recovery" ? "/set-password" : destination);
          return;
        }

        console.error("Falha ao validar token do login:", error?.message);
        setMessage("Não foi possível validar este link. Ele pode ter expirado ou já ter sido utilizado; solicite outro pelo login.");
        return;
      }

      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      if (accessToken && refreshToken) {
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (!error && data.session) {
          router.replace(destination);
          return;
        }

        console.error("Falha ao validar sessão do link:", error?.message);
        setMessage("Não foi possível validar este link. Ele pode ter expirado ou já ter sido utilizado; solicite outro pelo login.");
        return;
      }

      // Sem credenciais no retorno, só aproveita uma sessão já existente.
      const { data: sessionData, error } = await supabase.auth.getSession();
      if (!error && sessionData.session) {
        router.replace(destination);
        return;
      }

      setMessage("O link abriu sem os dados de autenticação necessários. Solicite um novo link e abra-o no mesmo navegador onde iniciou o acesso.");
    }

    handleAuth().catch((error) => {
      console.error("Erro inesperado no callback de autenticação:", error?.message);
      setMessage("Ocorreu um erro ao concluir o acesso. Volte ao login e solicite um novo link.");
    });
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-950 px-6 text-center text-white">
      {message}
    </div>
  );
}
