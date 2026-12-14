"use client";

import { useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function Home() {
  const router = useRouter();

  const checkUser = useCallback(async () => {
    const { data } = await supabase.auth.getUser();

    if (data.user) {
      // 👉 logado
      router.push("/dashboard"); 
      // ou "/dashboard" se preferir
    } else {
      // 👉 não logado
      router.push("/login");
    }
  }, [router]);

  useEffect(() => {
    Promise.resolve().then(checkUser);
  }, [checkUser]);

  return (
    <div className="h-screen flex items-center justify-center">
      <p>Carregando...</p>
    </div>
  );
}
