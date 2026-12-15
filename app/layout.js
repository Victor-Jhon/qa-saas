"use client";

import "./globals.css";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useEffect, useState } from "react";
import { Archive, FolderKanban, FlaskConical, LayoutDashboard, LogOut } from "lucide-react";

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
    return `flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition ${
      pathname === path ? "border-blue-300/15 bg-blue-400/10 text-blue-200" : "border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
    }`;
  }

  // ðŸ”¥ LOADING STATE (sem hydration quebrado)
  useEffect(() => {
    if (!loading && !user && pathname !== "/login" && pathname !== "/auth/callback" && pathname !== "/") {
      router.replace("/login");
    }
  }, [loading, user, pathname, router]);

  if (loading) {
    return (
      <html>
        <body className="flex items-center justify-center h-screen bg-[#080d16] text-slate-200">
          Carregando...
        </body>
      </html>
    );
  }

  // ðŸ”¥ PROTEÃ‡ÃƒO DE ROTA (SEM router.push no render)
  if (!user && pathname !== "/login" && pathname !== "/auth/callback" && pathname !== "/") {
    return (
      <html>
        <body className="flex items-center justify-center h-screen bg-[#080d16] text-slate-200">
          Redirecionando para login...
        </body>
      </html>
    );
  }

  return (
    <html lang="pt-br">
      <body className="bg-[#080d16] text-slate-200">
        <div className="flex min-h-screen">

          {/* SIDEBAR */}
          {user && pathname !== "/login" && (
            <aside className="hidden w-64 shrink-0 border-r border-white/[.07] bg-[#080d16] px-5 py-6 text-white lg:flex lg:flex-col">

              <div>
                <Link href="/dashboard" className="mb-10 flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-blue-300/15 bg-blue-400/10 text-blue-200"><FlaskConical size={18} /></span>
                  <h1 className="text-sm font-semibold tracking-wide">QA <span className="text-blue-300">HUB</span></h1>
                </Link>

                <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[.18em] text-slate-600">Workspace</p>

                <nav className="flex flex-col gap-1">
                  <Link href="/projects" className={linkClass("/projects")}>
                    <FolderKanban size={17} /> Projetos
                  </Link>

                  <Link href="/archived" className={linkClass("/archived")}>
                    <Archive size={17} /> Arquivados
                  </Link>

                  <Link href="/dashboard" className={linkClass("/dashboard")}>
                    <LayoutDashboard size={17} /> Dashboard
                  </Link>
                </nav>
              </div>

              <div className="mt-auto rounded-xl border border-white/[.07] bg-white/[.025] p-3">
                <p className="mb-3 truncate text-xs text-slate-400">
                  {user?.email}
                </p>

                <button
                  onClick={handleLogout}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/[.08] py-2 text-sm text-slate-300 transition hover:bg-white/[.05]"
                >
                  <LogOut size={15} /> Sair
                </button>
              </div>

            </aside>
          )}

          {/* MAIN */}
          <div className="flex min-w-0 flex-1 flex-col">
            {pathname !== "/" && <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-white/[.07] bg-[#080d16]/90 px-5 backdrop-blur-xl lg:px-9">
              <div className="text-xs text-slate-500">Workspace <span className="px-1.5">/</span><span className="text-slate-300">QA Hub</span></div>
              {user && <div className="flex h-8 w-8 items-center justify-center rounded-full border border-blue-300/20 bg-blue-400/10 text-[10px] font-semibold text-blue-200">{user.email?.slice(0, 2).toUpperCase()}</div>}
            </header>}

            {user && pathname !== "/login" && <nav className="flex gap-2 overflow-x-auto border-b border-white/[.07] px-5 py-2 lg:hidden">
              <Link href="/projects" className={linkClass("/projects")}><FolderKanban size={16} /> Projetos</Link>
              <Link href="/archived" className={linkClass("/archived")}><Archive size={16} /> Arquivados</Link>
              <Link href="/dashboard" className={linkClass("/dashboard")}><LayoutDashboard size={16} /> Dashboard</Link>
            </nav>}

            <main className={`w-full flex-1 overflow-auto ${pathname === "/" ? "p-0" : "p-5 lg:p-9"}`}>
              {children}
            </main>

          </div>
        </div>
      </body>
    </html>
  );
}
