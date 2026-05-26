import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { MessageSquare, NotebookPen, Clock, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

interface Activity {
  kind: "message" | "note";
  title: string;
  at: string;
}

function Dashboard() {
  const { user } = useAuth();
  const [name, setName] = useState("there");
  const [activity, setActivity] = useState<Activity[]>([]);
  const [counts, setCounts] = useState({ messages: 0, notes: 0 });

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
      if (profile?.display_name) setName(profile.display_name);

      const [{ data: msgs, count: msgCount }, { data: notes, count: noteCount }] = await Promise.all([
        supabase
          .from("messages")
          .select("content, created_at", { count: "exact" })
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("study_notes")
          .select("title, updated_at", { count: "exact" })
          .order("updated_at", { ascending: false })
          .limit(5),
      ]);

      const merged: Activity[] = [
        ...(msgs ?? []).map((m) => ({ kind: "message" as const, title: m.content.slice(0, 60), at: m.created_at })),
        ...(notes ?? []).map((n) => ({ kind: "note" as const, title: n.title, at: n.updated_at })),
      ]
        .sort((a, b) => +new Date(b.at) - +new Date(a.at))
        .slice(0, 6);

      setActivity(merged);
      setCounts({ messages: msgCount ?? 0, notes: noteCount ?? 0 });
    })();
  }, [user]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:px-6 md:py-14">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <p className="text-sm text-muted-foreground">Welcome back</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight md:text-4xl" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
          Hello, <span className="text-gradient">{name}</span>
        </h1>
      </motion.div>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <Link to="/chat" className="group glass rounded-3xl p-6 transition hover:bg-white/10">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <MessageSquare className="h-4 w-4" /> Realtime chat
              </div>
              <p className="mt-3 text-3xl font-semibold">{counts.messages}</p>
              <p className="text-xs text-muted-foreground">active messages</p>
            </div>
            <ArrowRight className="h-5 w-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-foreground" />
          </div>
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">
            <Clock className="h-3 w-3" /> 5h ephemeral
          </div>
        </Link>

        <Link to="/notes" className="group glass rounded-3xl p-6 transition hover:bg-white/10">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <NotebookPen className="h-4 w-4" /> Shared notes
              </div>
              <p className="mt-3 text-3xl font-semibold">{counts.notes}</p>
              <p className="text-xs text-muted-foreground">collaborative notes</p>
            </div>
            <ArrowRight className="h-5 w-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-foreground" />
          </div>
        </Link>
      </div>

      <div className="mt-10">
        <h2 className="text-lg font-semibold tracking-tight" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
          Recent activity
        </h2>
        <div className="mt-4 glass rounded-3xl divide-y divide-[var(--glass-border)]">
          {activity.length === 0 && (
            <div className="p-6 text-sm text-muted-foreground">Nothing yet. Start a chat or take a note.</div>
          )}
          {activity.map((a, i) => (
            <div key={i} className="flex items-center gap-3 px-5 py-3 text-sm">
              <span className={`grid h-7 w-7 place-items-center rounded-lg ${a.kind === "message" ? "bg-primary/15 text-primary" : "bg-accent/15 text-accent"}`}>
                {a.kind === "message" ? <MessageSquare className="h-3.5 w-3.5" /> : <NotebookPen className="h-3.5 w-3.5" />}
              </span>
              <span className="flex-1 truncate">{a.title || "Untitled"}</span>
              <span className="text-xs text-muted-foreground">{new Date(a.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}