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
    }
  }, [router]);

  useEffect(() => {
    Promise.resolve().then(checkUser);
  }, [checkUser]);

  return <iframe title="QA Hub" src="/design-preview.html" className="fixed inset-0 h-screen w-screen border-0" />;
}
