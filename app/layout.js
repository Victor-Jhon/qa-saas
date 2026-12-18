"use client";

import "./globals.css";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useEffect, useState } from "react";
import { Archive, CircleUserRound, FolderKanban, FlaskConical, LayoutDashboard, LogOut, Save, X } from "lucide-react";
import NotificationBell from "./NotificationBell";

function getDisplayName(authUser) {
  return authUser?.user_metadata?.full_name || authUser?.user_metadata?.name || "";
}

function getAvatarUrl(authUser) {
  return authUser?.user_metadata?.avatar_url || "";
}

export default function RootLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [profileNotice, setProfileNotice] = useState("");

  // ðŸ”¥ AUTH CORRIGIDO (sem bugs de hydration)
  useEffect(() => {
    let mounted = true;

    async function initAuth() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!mounted) return;

      setUser(session?.user ?? null);
      setProfileName(getDisplayName(session?.user));
      setAvatarUrl(getAvatarUrl(session?.user));
      setLoading(false);
    }

    initAuth();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
        setProfileName(getDisplayName(session?.user));
        setAvatarUrl(getAvatarUrl(session?.user));
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!profileNotice) return;
    const timeoutId = window.setTimeout(() => setProfileNotice(""), 3000);
    return () => window.clearTimeout(timeoutId);
  }, [profileNotice]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    setProfileError("");
    setProfileMessage("");
    const savedName = profileName.trim() || null;
    const { data, error } = await supabase.auth.updateUser({
      data: { ...(user.user_metadata || {}), full_name: savedName, name: savedName },
    });
    setSavingProfile(false);
    if (error) {
      setProfileError(error.message);
      return;
    }
    setUser(data.user);
    setProfileName(getDisplayName(data.user));
    setProfileMessage("Nome atualizado.");
    setProfileNotice("Perfil atualizado com sucesso.");
    setProfileOpen(false);
  }

  async function uploadProfilePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || uploadingAvatar) return;

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      setProfileError("Escolha uma imagem JPG, PNG ou WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError("A imagem deve ter no máximo 5 MB.");
      return;
    }

    setUploadingAvatar(true);
    setProfileError("");
    setProfileMessage("");

    const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
    const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("profile-photos")
      .upload(path, file, { contentType: file.type, cacheControl: "3600" });

    if (uploadError) {
      setUploadingAvatar(false);
      setProfileError(uploadError.message);
      return;
    }

    const { data: publicUrlData } = supabase.storage.from("profile-photos").getPublicUrl(path);
    const oldPath = user.user_metadata?.avatar_path;
    const { data, error } = await supabase.auth.updateUser({
      data: {
        ...(user.user_metadata || {}),
        avatar_url: publicUrlData.publicUrl,
        avatar_path: path,
      },
    });

    if (error) {
      await supabase.storage.from("profile-photos").remove([path]);
      setUploadingAvatar(false);
      setProfileError(error.message);
      return;
    }

    setUser(data.user);
    setAvatarUrl(publicUrlData.publicUrl);
    setProfileMessage("Foto de perfil atualizada.");
    if (oldPath && oldPath !== path) {
      await supabase.storage.from("profile-photos").remove([oldPath]);
    }
    setUploadingAvatar(false);
  }

  async function deleteAccount() {
    if (!deletePassword || deletingAccount) {
      setProfileError("Digite sua senha para confirmar a exclusão.");
      return;
    }

    setDeletingAccount(true);
    setProfileError("");
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      setDeletingAccount(false);
      setProfileError("Sua sessão expirou. Entre novamente e tente outra vez.");
      return;
    }

    try {
      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ password: deletePassword }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Não foi possível excluir sua conta.");

      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        // The account is already deleted; still clear the page state by navigating away.
      }
      window.location.replace("/");
    } catch (error) {
      setDeletingAccount(false);
      setProfileError(error.message || "Não foi possível excluir sua conta.");
    }
  }

  function openProfile() {
    setProfileNotice("");
    setProfileMessage("");
    setProfileError("");
    setDeleteAccountOpen(false);
    setDeletePassword("");
    setProfileOpen(true);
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

          {profileNotice && <div role="status" className="fixed right-5 top-20 z-[70] rounded-lg border border-emerald-300/20 bg-[#10231f] px-4 py-3 text-sm text-emerald-200 shadow-xl">{profileNotice}</div>}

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
                  {getDisplayName(user) || user?.email}
                </p>

                <button type="button" onClick={openProfile} className="mb-2 flex w-full items-center justify-center gap-2 rounded-lg border border-white/[.08] py-2 text-xs text-slate-300 transition hover:bg-white/[.05]">
                  <CircleUserRound size={14} /> Meu perfil
                </button>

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
              {user && <div className="flex items-center gap-2">
                <NotificationBell userId={user.id} />
                <button type="button" onClick={openProfile} title="Meu perfil" className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-blue-300/20 bg-blue-400/10 text-[10px] font-semibold text-blue-200">
                  {avatarUrl ? <Image src={avatarUrl} alt="Foto de perfil" width={36} height={36} unoptimized className="h-full w-full object-cover" /> : (getDisplayName(user) || user.email || "QA").slice(0, 2).toUpperCase()}
                </button>
              </div>}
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
        {user && profileOpen && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" onClick={() => setProfileOpen(false)}>
          <form onSubmit={saveProfile} className="max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-white/10 bg-[#111a29] p-5 text-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Meu perfil</h2>
                <p className="mt-1 text-xs text-slate-400">Este nome será exibido para as pessoas dos seus projetos.</p>
              </div>
              <button type="button" onClick={() => setProfileOpen(false)} aria-label="Fechar" className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-white/[.06] hover:text-white"><X size={16} /></button>
            </div>
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-blue-300/20 bg-blue-400/10 text-sm font-semibold text-blue-200">
                {avatarUrl ? <Image src={avatarUrl} alt="Foto de perfil" width={56} height={56} unoptimized className="h-full w-full object-cover" /> : (getDisplayName(user) || user.email || "QA").slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="mb-1 text-xs text-slate-300">Foto de perfil</p>
                <label htmlFor="profile-photo" className={`inline-flex cursor-pointer items-center rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[.05] ${uploadingAvatar ? "pointer-events-none opacity-50" : ""}`}>
                  {uploadingAvatar ? "Enviando foto..." : "Escolher foto"}
                </label>
                <input id="profile-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadProfilePhoto} disabled={uploadingAvatar} className="sr-only" />
                <p className="mt-1 text-[10px] text-slate-500">JPG, PNG ou WebP, ate 5 MB. A foto e publica.</p>
              </div>
            </div>
            <label htmlFor="profile-name" className="mb-1.5 block text-xs text-slate-300">Nome de exibição</label>
            <input id="profile-name" value={profileName} onChange={(event) => setProfileName(event.target.value)} maxLength={80} placeholder="Como quer aparecer nos projetos" className="w-full rounded-lg border border-white/10 bg-white/[.06] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-300/40" />
            <p className="mt-1.5 text-[11px] text-slate-500">Se ficar vazio, será exibido seu e-mail.</p>
            {profileMessage && <p role="status" className="mt-3 text-xs text-emerald-300">{profileMessage}</p>}
            {profileError && <p role="alert" className="mt-3 text-xs text-rose-300">{profileError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setProfileOpen(false)} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/[.04]">Fechar</button>
              <button type="submit" disabled={savingProfile} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-300 px-3 py-2 text-xs font-medium text-[#08101f] hover:bg-blue-200 disabled:opacity-50"><Save size={13} /> {savingProfile ? "Salvando..." : "Salvar"}</button>
            </div>
            <section className="mt-6 border-t border-rose-400/15 pt-4">
              <h3 className="text-sm font-semibold text-rose-200">Excluir conta</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">A exclusão é permanente. Seus projetos, cenários e execuções serão apagados. As pessoas com quem compartilhou projetos e os projetos compartilhados com você perderão seu acesso.</p>
              {!deleteAccountOpen ? (
                <button type="button" onClick={() => { setDeletePassword(""); setProfileError(""); setDeleteAccountOpen(true); }} className="mt-3 rounded-lg border border-rose-400/30 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-400/10">
                  Excluir minha conta
                </button>
              ) : (
                <div className="mt-3 space-y-2">
                  <label htmlFor="delete-account-password" className="block text-xs text-slate-300">Digite sua senha para confirmar</label>
                  <input id="delete-account-password" type="password" autoComplete="current-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} className="w-full rounded-lg border border-white/10 bg-white/[.06] px-3 py-2.5 text-sm text-white outline-none focus:border-rose-300/40" />
                  <div className="flex justify-end gap-2 pt-1">
                    <button type="button" onClick={() => { setDeleteAccountOpen(false); setDeletePassword(""); setProfileError(""); }} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/[.04]">Cancelar</button>
                    <button type="button" onClick={deleteAccount} disabled={deletingAccount || !deletePassword} className="rounded-lg bg-rose-500 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-50">{deletingAccount ? "Excluindo..." : "Confirmar exclusão"}</button>
                  </div>
                </div>
              )}
            </section>
            <div className="mt-5 border-t border-white/[.08] pt-4">
              <button type="button" onClick={handleLogout} className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2.5 text-sm text-slate-300 transition hover:bg-white/[.05]">
                <LogOut size={15} /> Sair da conta
              </button>
            </div>
          </form>
        </div>}
      </body>
    </html>
  );
}
