import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Megaphone, Send, Trash2, Loader2, ShieldAlert, Clock, Lock } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  category: "general" | "drive" | "deadline" | "urgent";
  created_by_name?: string;
  created_at: string;
  source: "announcements" | "notifications";
}

interface AnnouncementsProps {
  mode: "admin" | "student";
}

const CATEGORY_STYLES: Record<string, string> = {
  general: "bg-primary/10 text-primary border-primary/25",
  drive: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30",
  deadline: "bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30",
  urgent: "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30",
};

export default function Announcements({ mode }: AnnouncementsProps) {
  const { user } = useAuth();
  const isAdmin = mode === "admin";
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState<"general" | "drive" | "deadline" | "urgent">("general");
  const [posting, setPosting] = useState(false);

  const loadAnnouncements = async () => {
    setLoading(true);
    try {
      // Primary: dedicated public.announcements table (if SQL migration executed)
      const { data: annData, error: annErr } = await supabase
        .from("announcements" as any)
        .select("*")
        .order("created_at", { ascending: false });

      if (!annErr && Array.isArray(annData) && annData.length > 0) {
        setItems(
          annData.map((a: any) => ({
            id: a.id,
            title: a.title,
            message: a.message,
            category: a.category || "general",
            created_by_name: a.created_by_name || "Placement Office",
            created_at: a.created_at,
            source: "announcements",
          }))
        );
        return;
      }

      // Fallback: notifications with type = 'announcement' (deduplicated by title+message)
      let notifQuery = supabase
        .from("notifications")
        .select("id, title, message, type, created_at")
        .eq("type", "announcement")
        .order("created_at", { ascending: false })
        .limit(100);

      if (!isAdmin && user?.id) {
        notifQuery = notifQuery.eq("user_id", user.id);
      }

      const { data: notifData } = await notifQuery;
      const seen = new Set<string>();
      const deduped: AnnouncementItem[] = [];
      (notifData ?? []).forEach((n: any) => {
        const sig = `${(n.title || "").trim()}::${(n.message || "").trim()}`;
        if (seen.has(sig)) return;
        seen.add(sig);
        const catMatch = (n.title || "").match(/^\[(URGENT|DEADLINE|DRIVE)\]\s*/i);
        const parsedCat = catMatch ? (catMatch[1].toLowerCase() as AnnouncementItem["category"]) : "general";
        deduped.push({
          id: n.id,
          title: (n.title || "").replace(/^\[(URGENT|DEADLINE|DRIVE)\]\s*/i, ""),
          message: n.message || "",
          category: parsedCat,
          created_by_name: "Placement Office",
          created_at: n.created_at,
          source: "notifications",
        });
      });

      setItems(deduped);
    } catch (err) {
      console.error("Error loading announcements:", err);
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnnouncements();
  }, [user?.id, isAdmin]);

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !user) return;
    if (!title.trim() || !message.trim()) {
      toast.error("Please enter both title and announcement message.");
      return;
    }

    setPosting(true);
    try {
      const cleanTitle = title.trim();
      const cleanMessage = message.trim();
      const prefix = category === "general" ? "" : `[${category.toUpperCase()}] `;

      // 1. Insert into announcements table if present
      let savedToAnnouncements = false;
      try {
        const { error: annErr } = await supabase.from("announcements" as any).insert({
          title: cleanTitle,
          message: cleanMessage,
          category,
          created_by: user.id,
          created_by_name: user.user_metadata?.name || "Placement Admin",
        });
        if (!annErr) savedToAnnouncements = true;
      } catch (_) {}

      // 2. Broadcast notification to all users so students receive instant bell + read fallback
      try {
        const { data: allProfiles } = await supabase.from("profiles").select("id");
        if (allProfiles && allProfiles.length > 0) {
          const rows = allProfiles.map((p: any) => ({
            user_id: p.id,
            title: `${prefix}${cleanTitle}`,
            message: cleanMessage,
            type: "announcement",
            link: "/dashboard/announcements",
            read: false,
          }));
          await supabase.from("notifications").insert(rows);
        }
      } catch (_) {}

      toast.success(
        savedToAnnouncements
          ? "Announcement published and broadcast to all students!"
          : "Announcement broadcast to all students!"
      );
      setTitle("");
      setMessage("");
      setCategory("general");
      loadAnnouncements();
    } catch (err: any) {
      toast.error(err?.message || "Failed to publish announcement");
    } finally {
      setPosting(false);
    }
  };

  const handleDelete = async (item: AnnouncementItem) => {
    if (!isAdmin) return;
    try {
      if (item.source === "announcements") {
        const { error } = await supabase.from("announcements" as any).delete().eq("id", item.id);
        if (error) throw error;
      } else {
        await supabase
          .from("notifications")
          .delete()
          .eq("type", "announcement")
          .eq("message", item.message);
      }
      toast.success("Announcement removed.");
      loadAnnouncements();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete announcement");
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight flex items-center gap-2.5 text-foreground">
            <Megaphone className="h-7 w-7 text-primary" />
            Announcements
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {isAdmin
              ? "Broadcast official placement notices, deadlines, and urgent updates to all students."
              : "Official updates and notices from the Placement Office (read-only channel)."}
          </p>
        </div>

        {!isAdmin && (
          <Badge variant="outline" className="gap-1.5 text-xs font-semibold px-3 py-1.5 w-fit">
            <Lock className="h-3.5 w-3.5 text-muted-foreground" /> Read-Only Access
          </Badge>
        )}
      </div>

      {/* Admin Compose Box — STRICTLY hidden for Students */}
      {isAdmin && (
        <Card className="rounded-3xl border-primary/25 bg-card shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Post New Announcement</CardTitle>
            <CardDescription>Only Placement Admins can publish messages to the Announcements feed.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePost} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ann-title" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Title *
                  </Label>
                  <Input
                    id="ann-title"
                    placeholder="e.g. TCS Round 1 Shortlist Released"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    className="h-11 rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Category</Label>
                  <Select value={category} onValueChange={(v) => setCategory(v as any)}>
                    <SelectTrigger className="h-11 rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="general">General</SelectItem>
                      <SelectItem value="drive">Drive Alert</SelectItem>
                      <SelectItem value="deadline">Deadline</SelectItem>
                      <SelectItem value="urgent">Urgent</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ann-message" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Message *
                </Label>
                <Textarea
                  id="ann-message"
                  placeholder="Write the announcement details for students..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={4}
                  required
                  className="rounded-xl"
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={posting} className="rounded-xl font-bold gap-2 px-6">
                  {posting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {posting ? "Publishing…" : "Publish Announcement"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Announcements Feed */}
      <div className="space-y-3">
        {loading ? (
          <Card className="rounded-3xl">
            <CardContent className="py-12 text-center text-muted-foreground flex flex-col items-center gap-2">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <span className="text-sm">Loading announcements…</span>
            </CardContent>
          </Card>
        ) : items.length === 0 ? (
          <Card className="rounded-3xl border-dashed">
            <CardContent className="py-12 text-center space-y-2">
              <Megaphone className="h-10 w-10 text-muted-foreground mx-auto opacity-40" />
              <p className="text-sm font-semibold text-foreground">No announcements yet</p>
              <p className="text-xs text-muted-foreground">
                {isAdmin
                  ? "Publish your first announcement above to notify all students."
                  : "Check back later for official updates from the Placement Office."}
              </p>
            </CardContent>
          </Card>
        ) : (
          items.map((item) => (
            <Card key={item.id} className="rounded-3xl border-border/80 bg-card shadow-sm hover:border-primary/30 transition-colors">
              <CardContent className="p-5 sm:p-6 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={`text-[10px] font-bold uppercase tracking-wider border ${CATEGORY_STYLES[item.category] || CATEGORY_STYLES.general}`}>
                        {item.category === "urgent" && <ShieldAlert className="h-3 w-3 mr-1" />}
                        {item.category}
                      </Badge>
                      <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-foreground">{item.title}</h3>
                  </div>

                  {isAdmin && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(item)}
                      className="text-destructive hover:bg-destructive/10 shrink-0"
                      title="Delete announcement"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>

                <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">{item.message}</p>

                <div className="pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex items-center justify-between">
                  <span>Posted by <strong className="text-foreground">{item.created_by_name || "Placement Office"}</strong></span>
                  <span>{new Date(item.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: true })}</span>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
