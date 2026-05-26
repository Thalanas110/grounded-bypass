import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Send, Clock, Info } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exportChatToPdf } from "@/lib/pdf";

export const Route = createFileRoute("/_authenticated/chat")({
  component: ChatPage,
});

interface Message {
  id: string;
  sender_id: string;
  content: string;
  created_at: string;
  expires_at: string;
}

function ChatPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [input, setInput] = useState("");
  const [hidden, setHidden] = useState(false); // /clear toggles local view
  const scrollRef = useRef<HTMLDivElement>(null);

  // Load profile names
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("profiles").select("id, display_name");
      const map: Record<string, string> = {};
      (data ?? []).forEach((p) => (map[p.id] = p.display_name));
      setProfiles(map);
    })();
  }, []);

  // Initial fetch + Realtime
  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await supabase
        .from("messages")
        .select("*")
        .is("deleted_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: true });
      if (active) setMessages(data ?? []);
    })();

    const channel = supabase
      .channel("messages-realtime")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        setMessages((prev) => [...prev, payload.new as Message]);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, (payload) => {
        setMessages((prev) => prev.filter((m) => m.id !== (payload.old as Message).id));
      })
      .subscribe();

    // Sweep expired messages from local state every minute
    const sweep = setInterval(() => {
      const now = Date.now();
      setMessages((prev) => prev.filter((m) => +new Date(m.expires_at) > now));
    }, 60_000);

    return () => {
      active = false;
      supabase.removeChannel(channel);
      clearInterval(sweep);
    };
  }, []);

  // Auto-scroll
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, hidden]);

  const visibleMessages = useMemo(() => (hidden ? [] : messages), [hidden, messages]);

  const senderName = (id: string) => profiles[id] || (id === user?.id ? "You" : "Partner");

  const runSlashCommand = async (raw: string): Promise<boolean> => {
    const cmd = raw.trim().toLowerCase();
    if (cmd === "/export") {
      if (visibleMessages.length === 0) return toast.info("Nothing to export"), true;
      exportChatToPdf(visibleMessages.map((m) => ({ sender: senderName(m.sender_id), content: m.content, created_at: m.created_at })));
      toast.success("Transcript exported");
      return true;
    }
    if (cmd === "/clear") {
      setHidden(true);
      toast.success("Local chat view cleared");
      return true;
    }
    if (cmd === "/del") {
      const snapshot = messages;
      if (snapshot.length === 0) return toast.info("Nothing to delete"), true;
      exportChatToPdf(snapshot.map((m) => ({ sender: senderName(m.sender_id), content: m.content, created_at: m.created_at })));
      const { error } = await supabase.from("messages").delete().in("id", snapshot.map((m) => m.id));
      if (error) toast.error(error.message);
      else toast.success("Conversation exported and deleted");
      return true;
    }
    return false;
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || !user) return;
    setInput("");
    if (text.startsWith("/")) {
      const handled = await runSlashCommand(text);
      if (handled) return;
      toast.error(`Unknown command: ${text}`);
      return;
    }
    setHidden(false);
    const { error } = await supabase.from("messages").insert({ sender_id: user.id, content: text });
    if (error) toast.error(error.message);
  };

  return (
    <div className="mx-auto flex h-[calc(100vh-8rem)] max-w-3xl flex-col px-3 pt-4 pb-4 md:h-[calc(100vh-5rem)] md:px-6">
      <div className="mb-3 flex items-center justify-between gap-3 glass rounded-2xl px-4 py-2.5 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <Clock className="h-3.5 w-3.5 text-primary" />
          <span>Messages auto-expire after 5 hours.</span>
        </div>
        <span className="hidden sm:flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5" /> /export · /clear · /del
        </span>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto rounded-3xl glass p-4 md:p-6">
        {visibleMessages.length === 0 ? (
          <div className="grid h-full place-items-center text-center text-sm text-muted-foreground">
            <div>
              <p>No messages yet.</p>
              <p className="mt-1 text-xs">Say hi to get started.</p>
            </div>
          </div>
        ) : (
          <ul className="space-y-3">
            <AnimatePresence initial={false}>
              {visibleMessages.map((m) => {
                const mine = m.sender_id === user?.id;
                return (
                  <motion.li
                    key={m.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className={`flex ${mine ? "justify-end" : "justify-start"}`}
                  >
                    <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                      mine ? "bg-primary text-primary-foreground rounded-br-md" : "glass rounded-bl-md"
                    }`}>
                      {!mine && <div className="mb-0.5 text-[11px] font-medium text-primary">{senderName(m.sender_id)}</div>}
                      <p className="whitespace-pre-wrap break-words">{m.content}</p>
                      <div className={`mt-1 text-[10px] ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                        {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      <form onSubmit={send} className="mt-3 flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Message or /command…"
          className="rounded-full bg-input/60 backdrop-blur"
          autoComplete="off"
        />
        <Button type="submit" size="icon" className="h-10 w-10 shrink-0 rounded-full">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}