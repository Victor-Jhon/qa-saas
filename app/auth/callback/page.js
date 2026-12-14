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
      const code = url.searchParams.get("code");
      const destination = url.searchParams.get("next") === "/set-password"
        ? "/set-password"
        : "/dashboard";

      if (code) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error && data.session) {
          router.replace(destination);
          return;
        }

        console.error("Falha ao concluir login:", error);
        setMessage("O link de login é inválido ou expirou. Solicite um novo link por e-mail.");
        return;
      }

      // Sem código, só aproveita uma sessão que já existia; ela não valida outro link.
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session) {
        router.replace(destination);
        return;
      }

      setMessage("Não foi possível concluir o login. Solicite um novo link por e-mail.");
    }

    handleAuth();
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-950 px-6 text-center text-white">
      {message}
    </div>
  );
}
