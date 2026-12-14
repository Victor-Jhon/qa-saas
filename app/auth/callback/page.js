"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function Callback() {
  const router = useRouter();
  const [message, setMessage] = useState("Finalizando login...");

  useEffect(() => {
    async function handleAuth() {
      const code = new URL(window.location.href).searchParams.get("code");
      if (!code) {
        setMessage("Não foi possível concluir o login. Solicite um novo link por email.");
        return;
      }

      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        console.error("Falha ao concluir login:", error);
        setMessage("O link de login é inválido ou expirou. Solicite um novo link por email.");
        return;
      }

      if (data?.session) {
        router.replace("/projects");
      } else {
        setMessage("Não foi possível concluir o login. Solicite um novo link por email.");
      }
    }

    handleAuth();
  }, [router]);

  return (
    <div className="flex items-center justify-center h-screen">
      {message}
    </div>
  );
}
