import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Plus, Trash2, NotebookPen } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/notes")({
  component: NotesPage,
});

interface Note {
  id: string;
  owner_id: string;
  title: string;
  content: string;
  updated_at: string;
}

function NotesPage() {
  const { user } = useAuth();
  const [notes, setNotes] = useState<Note[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const load = async () => {
    const { data } = await supabase.from("study_notes").select("*").order("updated_at", { ascending: false });
    setNotes(data ?? []);
    if (data && data.length && !activeId) setActiveId(data[0].id);
  };

  useEffect(() => {
    load();
    const channel = supabase
      .channel("notes-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "study_notes" }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const active = notes.find((n) => n.id === activeId) || null;

  const createNote = async () => {
    if (!user) return;
    const { data, error } = await supabase.from("study_notes").insert({ owner_id: user.id, title: "Untitled", content: "" }).select().single();
    if (error) return toast.error(error.message);
    setActiveId(data.id);
  };

  const updateNote = async (patch: Partial<Pick<Note, "title" | "content">>) => {
    if (!active) return;
    setNotes((prev) => prev.map((n) => (n.id === active.id ? { ...n, ...patch } : n)));
    const { error } = await supabase.from("study_notes").update(patch).eq("id", active.id);
    if (error) toast.error(error.message);
  };

  const deleteNote = async (id: string) => {
    const { error } = await supabase.from("study_notes").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Note deleted");
    if (activeId === id) setActiveId(null);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Shared notes
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Collaborative study space, synced in realtime.</p>
        </div>
        <Button onClick={createNote} className="rounded-full">
          <Plus className="mr-1.5 h-4 w-4" /> New note
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <aside className="glass rounded-2xl p-2 max-h-[70vh] overflow-y-auto">
          {notes.length === 0 && (
            <div className="p-4 text-sm text-muted-foreground">No notes yet.</div>
          )}
          <ul className="space-y-1">
            {notes.map((n) => {
              const mine = n.owner_id === user?.id;
              const isActive = n.id === activeId;
              return (
                <li key={n.id}>
                  <button
                    onClick={() => setActiveId(n.id)}
                    className={`w-full rounded-xl px-3 py-2.5 text-left text-sm transition ${
                      isActive ? "bg-primary/15" : "hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <NotebookPen className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="flex-1 truncate font-medium">{n.title || "Untitled"}</span>
                      {!mine && <span className="text-[10px] text-muted-foreground">shared</span>}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">{n.content || "Empty note"}</div>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        <section>
          {active ? (
            <motion.div
              key={active.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass rounded-3xl p-5 md:p-6"
            >
              <div className="flex items-center gap-2">
                <Input
                  value={active.title}
                  onChange={(e) => updateNote({ title: e.target.value })}
                  disabled={active.owner_id !== user?.id}
                  className="border-0 bg-transparent px-0 text-xl font-semibold tracking-tight focus-visible:ring-0 md:text-2xl"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                />
                {active.owner_id === user?.id && (
                  <Button variant="ghost" size="icon" onClick={() => deleteNote(active.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>
              <Textarea
                value={active.content}
                onChange={(e) => updateNote({ content: e.target.value })}
                disabled={active.owner_id !== user?.id}
                placeholder="Start typing your study notes…"
                className="mt-4 min-h-[50vh] resize-none border-0 bg-transparent px-0 text-base focus-visible:ring-0"
              />
              <div className="mt-2 text-xs text-muted-foreground">
                Updated {new Date(active.updated_at).toLocaleString()}
                {active.owner_id !== user?.id && " · read only"}
              </div>
            </motion.div>
          ) : (
            <div className="grid place-items-center glass rounded-3xl p-12 text-center text-muted-foreground">
              <div>
                <NotebookPen className="mx-auto h-8 w-8 text-primary" />
                <p className="mt-3 text-sm">Select a note, or create a new one.</p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}