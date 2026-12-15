"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";

export default function NotificationBell({ userId }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();

  const refreshNotifications = useCallback(async () => {
    if (!userId) return;
    const [{ data }, { count }] = await Promise.all([
      supabase
        .from("project_notifications")
        .select("id, project_id, project_name, actor_name, summary, created_at, read_at")
        .eq("recipient_id", userId)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("project_notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_id", userId)
        .is("read_at", null),
    ]);
    setNotifications(data || []);
    setUnreadCount(count || 0);
  }, [userId]);

  useEffect(() => {
    refreshNotifications();
    const timer = window.setInterval(refreshNotifications, 30000);
    return () => window.clearInterval(timer);
  }, [refreshNotifications]);

  async function openNotification(notification) {
    if (!notification.read_at) {
      await supabase
        .from("project_notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", notification.id)
        .eq("recipient_id", userId);
    }
    setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, read_at: item.read_at || new Date().toISOString() } : item));
    setUnreadCount((current) => notification.read_at ? current : Math.max(0, current - 1));
    setIsOpen(false);
    router.push(`/project/${notification.project_id}`);
  }

  async function markAllRead() {
    const now = new Date().toISOString();
    await supabase
      .from("project_notifications")
      .update({ read_at: now })
      .eq("recipient_id", userId)
      .is("read_at", null);
    setNotifications((current) => current.map((item) => ({ ...item, read_at: item.read_at || now })));
    setUnreadCount(0);
  }

  function formatDate(value) {
    return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => { setIsOpen((open) => !open); refreshNotifications(); }}
        aria-label={`Notificações${unreadCount ? `, ${unreadCount} não lidas` : ""}`}
        aria-expanded={isOpen}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-white/[.08] text-slate-300 transition hover:bg-white/[.05] hover:text-white"
      >
        <Bell size={17} />
        {unreadCount > 0 && <span className="absolute -right-1 -top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-blue-400 px-1 text-[9px] font-bold text-[#08101f]">{unreadCount > 99 ? "99+" : unreadCount}</span>}
      </button>

      {isOpen && <div className="absolute right-0 top-11 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-white/10 bg-[#111a29] shadow-2xl shadow-black/50">
        <div className="flex items-center justify-between border-b border-white/[.07] px-4 py-3">
          <h2 className="text-sm font-semibold text-white">Notificações</h2>
          {unreadCount > 0 && <button type="button" onClick={markAllRead} className="inline-flex items-center gap-1 text-[11px] text-blue-200 hover:text-blue-100"><CheckCheck size={13} /> Marcar como lidas</button>}
        </div>
        <div className="max-h-[min(65vh,28rem)] overflow-y-auto">
          {notifications.length === 0 ? <p className="px-4 py-8 text-center text-xs text-slate-500">Nenhuma atividade por enquanto.</p> : notifications.map((notification) => <button
            type="button"
            key={notification.id}
            onClick={() => openNotification(notification)}
            className={`block w-full border-b border-white/[.05] px-4 py-3 text-left transition hover:bg-white/[.04] ${notification.read_at ? "" : "bg-blue-300/[.04]"}`}
          >
            <span className="flex items-start gap-2">
              {!notification.read_at && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-300" />}
              <span className="min-w-0 flex-1">
                <span className="block text-xs leading-5 text-slate-200"><span className="font-medium">{notification.actor_name}</span> {notification.summary}</span>
                <span className="mt-1 block truncate text-[10px] text-slate-500">{notification.project_name} · {formatDate(notification.created_at)}</span>
              </span>
            </span>
          </button>) }
        </div>
      </div>}
    </div>
  );
}
