"use client";

import "./globals.css";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useEffect, useState } from "react";

export default function RootLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // ðŸ”¥ AUTH CORRIGIDO (sem bugs de hydration)
  useEffect(() => {
    let mounted = true;

    async function initAuth() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!mounted) return;

      setUser(session?.user ?? null);
      setLoading(false);
    }

    initAuth();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  function linkClass(path) {
    return `px-3 py-2 rounded ${
      pathname === path ? "bg-blue-500 text-white" : "hover:bg-gray-700"
    }`;
  }

  // ðŸ”¥ LOADING STATE (sem hydration quebrado)
  useEffect(() => {
    if (!loading && !user && pathname !== "/login" && pathname !== "/auth/callback") {
      router.replace("/login");
    }
  }, [loading, user, pathname, router]);

  if (loading) {
    return (
      <html>
        <body className="flex items-center justify-center h-screen bg-gray-900 text-white">
          Carregando...
        </body>
      </html>
    );
  }

  // ðŸ”¥ PROTEÃ‡ÃƒO DE ROTA (SEM router.push no render)
  if (!user && pathname !== "/login" && pathname !== "/auth/callback") {
    return (
      <html>
        <body className="flex items-center justify-center h-screen bg-gray-900 text-white">
          Redirecionando para login...
        </body>
      </html>
    );
  }

  return (
    <html lang="pt-br">
      <body className="bg-slate-100">
        <div className="flex h-screen">

          {/* SIDEBAR */}
          {user && pathname !== "/login" && (
            <aside className="w-64 bg-gray-900 text-white p-6 flex flex-col">

              <div>
                <h1 className="text-xl font-bold mb-8">QA Hub</h1>

                <nav className="flex flex-col gap-2">
                  <Link href="/projects" className={linkClass("/projects")}>
                    📁 Projetos
                  </Link>

                  <Link href="/archived" className={linkClass("/archived")}>
                    🗃️ Arquivados
                  </Link>

                  <Link href="/dashboard" className={linkClass("/dashboard")}>
                    📊 Dashboard
                  </Link>
                </nav>
              </div>

              <div className="mt-auto border-t border-gray-700 pt-4">
                <p className="text-xs text-gray-400 mb-2">
                  {user?.email}
                </p>

                <button
                  onClick={handleLogout}
                  className="w-full bg-red-500 hover:bg-red-600 text-white py-2 rounded-lg text-sm transition"
                >
                  Logout
                </button>
              </div>

            </aside>
          )}

          {/* MAIN */}
          <div className="flex-1 flex flex-col">

            <header className="bg-gray-900 border-b px-6 py-4" />

            <main className="p-6 overflow-auto">
              {children}
            </main>

          </div>
        </div>
      </body>
    </html>
  );
}
