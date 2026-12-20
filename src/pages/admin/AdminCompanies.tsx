import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Search, Mail, Eye, Layers, FileText, Loader2, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import CompanyLogo from "@/components/CompanyLogo";
import { InviteCompanyDialog } from "@/components/admin/InviteCompanyDialog";
import { AdminDeleteWith2FADialog, AdminDeleteTarget } from "@/components/admin/AdminDeleteWith2FADialog";
import { CompanyDetailsDialog } from "@/components/company/CompanyDetailsDialog";
import { getCompanyRounds, getCompanyJdPdf } from "@/lib/companyDetails";
import type { Tables } from "@/integrations/supabase/types";

type Company = Tables<"companies">;

const defaultForm = {
  name: "", description: "", jobRole: "", salaryPackage: "", jobLocation: "",
  jobType: "Full-time", minCgpa: "", yearOfPassing: "", skillsCutoff: "",
  requiredSkills: "", maxBacklogs: "0", allowedBranches: "", bondDetails: "",
  selectionProcess: "", requirements: "", jdPdfUrl: "", jdPdfName: "",
};

export default function AdminCompanies() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [roundsByCompany, setRoundsByCompany] = useState<Record<string, any[]>>({});
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [form, setForm] = useState({ ...defaultForm });
  const [uploadingJd, setUploadingJd] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminDeleteTarget | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [detailsCompany, setDetailsCompany] = useState<Company | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const fetchCompanies = async () => {
    const [compRes, roundsRes] = await Promise.all([
      supabase.from("companies").select("*").order("created_at", { ascending: false }),
      supabase.from("drive_rounds").select("*").order("round_number", { ascending: true }),
    ]);
    setCompanies(compRes.data ?? []);
    const map: Record<string, any[]> = {};
    (roundsRes.data ?? []).forEach((r: any) => {
      if (!r.company_id) return;
      if (!map[r.company_id]) map[r.company_id] = [];
      map[r.company_id].push(r);
    });
    setRoundsByCompany(map);
  };

  useEffect(() => { fetchCompanies(); }, []);

  const resetForm = () => { setForm({ ...defaultForm }); setEditing(null); };

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error("Company name is required"); return; }
    const criteria = {
      min_cgpa: parseFloat(form.minCgpa) || 0,
      year_of_passing: parseInt(form.yearOfPassing) || 0,
      skills_cutoff: parseFloat(form.skillsCutoff) || 0,
    };
    const skillsList = form.requiredSkills.split(",").map(s => s.trim()).filter(Boolean);
    const branchesList = form.allowedBranches.split(",").map(s => s.trim()).filter(Boolean);
    const processList = form.selectionProcess.split(",").map(s => s.trim()).filter(Boolean);
    const requirementsList = form.requirements.split("\n").map(s => s.trim()).filter(Boolean);

    const existingContact = ((editing as any)?.contact_info as Record<string, any>) ?? {};
    const payload = {
      name: form.name,
      description: form.description || null,
      job_role: form.jobRole || null,
      salary_package: form.salaryPackage || null,
      job_location: form.jobLocation || null,
      job_type: form.jobType,
      eligibility_criteria: criteria,
      skills_priority: skillsList,
      max_backlogs: parseInt(form.maxBacklogs) || 0,
      allowed_branches: branchesList,
      bond_details: form.bondDetails || null,
      selection_process: processList,
      requirements: requirementsList,
      contact_info: {
        ...existingContact,
        job_type: form.jobType,
        jd_pdf_url: form.jdPdfUrl || null,
        jd_pdf_name: form.jdPdfName || null,
      },
    };

    if (editing) {
      const { error } = await supabase.from("companies").update(payload).eq("id", editing.id);
      if (error) { toast.error(error.message); return; }
      toast.success("Company updated");
      supabase.functions.invoke("send-company-notification", {
        body: { companyName: form.name, action: "updated", eligibility: criteria },
      }).catch(() => {});
    } else {
      const { error } = await supabase.from("companies").insert(payload);
      if (error) { toast.error(error.message); return; }
      toast.success("Company added");
      supabase.functions.invoke("send-company-notification", {
        body: { companyName: form.name, action: "added", eligibility: criteria },
      }).catch(() => {});
    }
    setOpen(false);
    resetForm();
    fetchCompanies();
  };

  const handleEdit = (c: Company) => {
    const criteria = (c.eligibility_criteria as Record<string, number>) ?? {};
    const skills = (c.skills_priority as string[]) ?? [];
    const branches = ((c as any).allowed_branches as string[]) ?? [];
    const process = ((c as any).selection_process as string[]) ?? [];
    const reqs = ((c as any).requirements as string[]) ?? [];
    const jdPdf = getCompanyJdPdf(c);
    setForm({
      name: c.name,
      description: (c as any).description ?? "",
      jobRole: (c as any).job_role ?? "",
      salaryPackage: (c as any).salary_package ?? "",
      jobLocation: (c as any).job_location ?? "",
      jobType: (c as any).job_type ?? "Full-time",
      minCgpa: String(criteria.min_cgpa ?? ""),
      yearOfPassing: String(criteria.year_of_passing ?? ""),
      skillsCutoff: String(criteria.skills_cutoff ?? ""),
      requiredSkills: skills.join(", "),
      maxBacklogs: String((c as any).max_backlogs ?? "0"),
      allowedBranches: branches.join(", "),
      bondDetails: (c as any).bond_details ?? "",
      selectionProcess: process.join(", "),
      requirements: reqs.join("\n"),
      jdPdfUrl: jdPdf?.url ?? "",
      jdPdfName: jdPdf?.name ?? "",
    });
    setEditing(c);
    setOpen(true);
  };

  const handleAdminJdUpload = async (file: File) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      toast.error("Please upload a PDF file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("JD PDF must be 5 MB or smaller.");
      return;
    }
    setUploadingJd(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `admin/${Date.now()}-${safeName}`;
      const { data, error } = await supabase.storage
        .from("jd-documents")
        .upload(path, file, { upsert: true, contentType: "application/pdf" });
      if (!error && data) {
        const { data: pub } = supabase.storage.from("jd-documents").getPublicUrl(path);
        if (pub?.publicUrl) {
          setForm((p) => ({ ...p, jdPdfUrl: pub.publicUrl, jdPdfName: file.name }));
          toast.success(`JD PDF attached: ${file.name}`);
          return;
        }
      }
      if (file.size <= 2 * 1024 * 1024) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("Could not read PDF"));
          reader.readAsDataURL(file);
        });
        setForm((p) => ({ ...p, jdPdfUrl: dataUrl, jdPdfName: file.name }));
        toast.success(`JD PDF attached: ${file.name}`);
      } else {
        toast.error("Please upload a PDF under 2 MB or run the latest SQL migration to enable bucket storage.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload JD PDF");
    } finally {
      setUploadingJd(false);
    }
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("companies").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Company deleted");
    fetchCompanies();
  };

  const filtered = companies.filter((c) => c.name.toLowerCase().includes(search.toLowerCase()));
  const f = (field: keyof typeof form, value: string) => setForm(p => ({ ...p, [field]: value }));

  return (
    <div className="space-y-6 pb-24">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Companies</h1>
          <p className="text-muted-foreground">Manage placement companies and eligibility</p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => setInviteOpen(true)}
            className="gap-2 border-border/80 shadow-sm"
          >
            <Mail className="h-4 w-4 text-primary" /> Invite Company
          </Button>

          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetForm(); }}>
            <DialogTrigger asChild>
              <Button><Plus className="mr-2 h-4 w-4" /> Add Company</Button>
            </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh]">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit Company" : "Add Company"}</DialogTitle>
            </DialogHeader>
            <ScrollArea className="max-h-[70vh] pr-4">
              <div className="space-y-6 pt-2">
                {/* Basic Info */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Basic Information</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2 space-y-2">
                      <Label>Company Name *</Label>
                      <Input value={form.name} onChange={(e) => f("name", e.target.value)} />
                    </div>
                    <div className="col-span-2 space-y-2">
                      <Label>Description</Label>
                      <Textarea value={form.description} onChange={(e) => f("description", e.target.value)} placeholder="Brief company overview…" rows={2} />
                    </div>
                  </div>
                </div>

                {/* Job Details */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Job Details</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label>Job Role</Label>
                      <Input value={form.jobRole} onChange={(e) => f("jobRole", e.target.value)} placeholder="e.g. Software Engineer" />
                    </div>
                    <div className="space-y-2">
                      <Label>Salary Package</Label>
                      <Input value={form.salaryPackage} onChange={(e) => f("salaryPackage", e.target.value)} placeholder="e.g. 8-12 LPA" />
                    </div>
                    <div className="space-y-2">
                      <Label>Location</Label>
                      <Input value={form.jobLocation} onChange={(e) => f("jobLocation", e.target.value)} placeholder="e.g. Bangalore, Remote" />
                    </div>
                    <div className="space-y-2">
                      <Label>Job Type</Label>
                      <Select value={form.jobType} onValueChange={(v) => f("jobType", v)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Full-time">Full-time</SelectItem>
                          <SelectItem value="Internship">Internship</SelectItem>
                          <SelectItem value="Internship + FTE">Internship + FTE</SelectItem>
                          <SelectItem value="Contract">Contract</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-2 space-y-2">
                      <Label>Bond Details</Label>
                      <Input value={form.bondDetails} onChange={(e) => f("bondDetails", e.target.value)} placeholder="e.g. 2 year service agreement" />
                    </div>
                  </div>
                </div>

                {/* Eligibility */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Eligibility Criteria</h3>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-2">
                      <Label>Min CGPA</Label>
                      <Input type="number" step="0.1" value={form.minCgpa} onChange={(e) => f("minCgpa", e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Year of Passing</Label>
                      <Input type="number" value={form.yearOfPassing} onChange={(e) => f("yearOfPassing", e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Skills Cutoff %</Label>
                      <Input type="number" value={form.skillsCutoff} onChange={(e) => f("skillsCutoff", e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Max Backlogs</Label>
                      <Input type="number" value={form.maxBacklogs} onChange={(e) => f("maxBacklogs", e.target.value)} />
                    </div>
                    <div className="col-span-2 space-y-2">
                      <Label>Allowed Branches</Label>
                      <Input value={form.allowedBranches} onChange={(e) => f("allowedBranches", e.target.value)} placeholder="e.g. CSE, ISE, ECE (comma separated)" />
                    </div>
                  </div>
                </div>

                {/* Skills & Process */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Skills & Selection</h3>
                  <div className="space-y-3">
                    <div className="space-y-2">
                      <Label>Required Skills</Label>
                      <Input value={form.requiredSkills} onChange={(e) => f("requiredSkills", e.target.value)} placeholder="e.g. Java, Python, React (comma separated)" />
                    </div>
                    <div className="space-y-2">
                      <Label>Selection Process</Label>
                      <Input value={form.selectionProcess} onChange={(e) => f("selectionProcess", e.target.value)} placeholder="e.g. Online Test, Technical Interview, HR Round (comma separated)" />
                    </div>
                    <div className="space-y-2">
                      <Label>Additional Requirements</Label>
                      <Textarea value={form.requirements} onChange={(e) => f("requirements", e.target.value)} placeholder="One requirement per line" rows={3} />
                    </div>
                    <div className="space-y-2">
                      <Label>Job Description PDF (Preview &amp; Download)</Label>
                      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-border p-3 bg-muted/20">
                        <label className="cursor-pointer inline-flex items-center gap-2 rounded-md bg-primary/10 border border-primary/30 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20">
                          {uploadingJd ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                          {form.jdPdfName ? "Replace PDF" : "Upload JD PDF"}
                          <input
                            type="file"
                            accept="application/pdf,.pdf"
                            className="sr-only"
                            disabled={uploadingJd}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleAdminJdUpload(file);
                            }}
                          />
                        </label>
                        {form.jdPdfName ? (
                          <div className="flex items-center gap-2 text-xs">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                            <span className="truncate max-w-[200px] font-medium">{form.jdPdfName}</span>
                            <button
                              type="button"
                              onClick={() => setForm((p) => ({ ...p, jdPdfUrl: "", jdPdfName: "" }))}
                              className="text-destructive hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Optional PDF (max 5 MB)</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <Button onClick={handleSave} className="w-full">{editing ? "Update" : "Add Company"}</Button>
              </div>
            </ScrollArea>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search companies…" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Package</TableHead>
                <TableHead>Rounds</TableHead>
                <TableHead>Min CGPA</TableHead>
                <TableHead>Skills</TableHead>
                <TableHead className="w-44">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((c) => {
                const criteria = (c.eligibility_criteria as Record<string, number>) ?? {};
                const skills = (c.skills_priority as string[]) ?? [];
                const rounds = getCompanyRounds(c, roundsByCompany[c.id]);
                return (
                  <TableRow key={c.id}>
                    <TableCell>
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <CompanyLogo name={c.name} logoUrl={(c.contact_info as any)?.logo_url || (c as any).logo_url} size="md" />
                        <div>
                          <p className="font-semibold text-foreground">{c.name}</p>
                          {(c as any).job_location && <p className="text-xs text-muted-foreground">{(c as any).job_location}</p>}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm min-w-[160px]">{(c as any).job_role || "—"}</TableCell>
                    <TableCell className="text-sm whitespace-nowrap">{(c as any).salary_package || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant="outline" className="text-xs font-semibold gap-1 border-primary/30 text-primary whitespace-nowrap">
                        <Layers className="h-3 w-3" />
                        {rounds.length} {rounds.length === 1 ? "Round" : "Rounds"}
                      </Badge>
                    </TableCell>
                    <TableCell>{criteria.min_cgpa ?? "—"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1 min-w-[140px]">
                        {skills.length > 0 ? skills.slice(0, 3).map((s, i) => (
                          <Badge key={i} variant="secondary" className="text-xs whitespace-nowrap">{s}</Badge>
                        )) : "—"}
                        {skills.length > 3 && <Badge variant="outline" className="text-xs whitespace-nowrap">+{skills.length - 3}</Badge>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 whitespace-nowrap">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1 px-2.5 whitespace-nowrap"
                          onClick={() => {
                            setDetailsCompany(c);
                            setDetailsOpen(true);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" /> More Details
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(c)} title="Edit company"><Pencil className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" title="Delete company" onClick={() => {
                          setDeleteTarget({
                            title: `Company "${c.name}"`,
                            itemType: "company",
                            description: "All job roles, recruitment drives, and student applications associated with this company will be affected.",
                            onConfirmDelete: async () => {
                              const { error } = await supabase.from("companies").delete().eq("id", c.id);
                              if (error) { toast.error(error.message); return; }
                              toast.success(`Company "${c.name}" deleted successfully.`);
                              fetchCompanies();
                            },
                          });
                          setDeleteDialogOpen(true);
                        }}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">No companies found</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <CompanyDetailsDialog
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        company={detailsCompany}
        viewerRole="admin"
        dbRounds={detailsCompany ? roundsByCompany[detailsCompany.id] : null}
      />

      <AdminDeleteWith2FADialog
        target={deleteTarget}
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
      />

      <InviteCompanyDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        onInvited={fetchCompanies}
      />
    </div>
  );
}
