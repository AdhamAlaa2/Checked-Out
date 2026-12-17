import { hasRole, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { reviewKyc, setRole, setUserStatus } from "@/lib/actions/admin";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";

const ROLES = ["seller", "admin", "authenticator", "quality_inspector", "photographer", "warehouse", "delivery", "support", "finance"];

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const session = await requireRole(["admin", "support"]);
  const isAdmin = hasRole(session, "admin");
  const { q } = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("profiles").select("id, full_name, email, phone, status, kyc_status, risk_score, created_at, user_roles!user_roles_user_id_fkey(role)").order("created_at", { ascending: false }).limit(50);
  if (typeof q === "string" && q) query = query.or(`email.ilike.%${q.replace(/[%,()]/g, "")}%,full_name.ilike.%${q.replace(/[%,()]/g, "")}%,phone.ilike.%${q.replace(/[%,()]/g, "")}%`);
  const [{ data: users }, { data: kyc }] = await Promise.all([
    query,
    supabase.from("identity_verifications").select("id, user_id, front_path, back_path, selfie_path, created_at, user:profiles!identity_verifications_user_id_fkey(full_name)").eq("status", "pending").order("created_at"),
  ]);
  const signedFor = async (paths: (string | null)[]) => {
    const p = paths.filter(Boolean) as string[];
    if (!p.length) return [];
    const { data } = await supabase.storage.from("kyc").createSignedUrls(p, 300);
    return (data ?? []).map((d) => d.signedUrl);
  };
  const kycWithUrls = await Promise.all((kyc ?? []).map(async (k) => ({ ...k, urls: await signedFor([k.front_path, k.back_path, k.selfie_path]) })));

  return (
    <>
      <PageHeader title="Users & identity" />
      {kycWithUrls.length > 0 && (
        <section className="mb-8 rounded-2xl border border-gold p-5">
          <h2 className="mb-3 font-semibold">Pending identity verification ({kycWithUrls.length})</h2>
          <ul className="space-y-4">
            {kycWithUrls.map((k) => (
              <li key={k.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm">
                  <p className="font-medium">{(k.user as unknown as { full_name: string } | null)?.full_name}</p>
                  <div className="mt-2 flex gap-2">
                    {k.urls.map((u, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <a key={i} href={u ?? "#"} target="_blank" rel="noreferrer"><img src={u ?? ""} alt="ID document" className="h-16 w-24 rounded object-cover" /></a>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <form action={reviewKyc}><input type="hidden" name="id" value={k.id} /><input type="hidden" name="approve" value="1" /><Button type="submit" size="sm">Approve</Button></form>
                  <form action={reviewKyc}><input type="hidden" name="id" value={k.id} /><input type="hidden" name="approve" value="0" /><Button type="submit" size="sm" variant="outline">Reject</Button></form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <form className="mb-4 max-w-sm"><Input name="q" defaultValue={typeof q === "string" ? q : ""} placeholder="Search name, email, phone" /></form>
      <div className="overflow-x-auto rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr><th className="p-3">User</th><th className="p-3">Roles</th><th className="p-3">KYC</th><th className="p-3">Risk</th><th className="p-3">Status</th>{isAdmin && <th className="p-3">Actions</th>}</tr>
          </thead>
          <tbody className="divide-y">
            {(users ?? []).map((u) => {
              const roles = ((u.user_roles ?? []) as { role: string }[]).map((r) => r.role);
              return (
                <tr key={u.id} className="align-top">
                  <td className="p-3"><p className="font-medium">{u.full_name}</p><p className="text-xs text-muted-foreground">{u.email}<br />{u.phone}</p></td>
                  <td className="p-3"><div className="flex max-w-56 flex-wrap gap-1">{roles.map((r) => (
                    isAdmin && r !== "buyer" ? (
                      <form key={r} action={setRole}><input type="hidden" name="userId" value={u.id} /><input type="hidden" name="role" value={r} /><input type="hidden" name="grant" value="0" />
                        <button className="rounded-full border px-2 py-0.5 text-xs hover:border-destructive hover:text-destructive" title="Remove role">{r} ×</button></form>
                    ) : <span key={r} className="rounded-full border px-2 py-0.5 text-xs">{r}</span>
                  ))}</div></td>
                  <td className="p-3"><StatusBadge status={u.kyc_status === "verified" ? "approved" : u.kyc_status} /></td>
                  <td className={`p-3 tabular-nums ${u.risk_score > 60 ? "text-destructive" : ""}`}>{u.risk_score}</td>
                  <td className="p-3"><StatusBadge status={u.status === "active" ? "active" : u.status} /></td>
                  {isAdmin && (
                    <td className="space-y-2 p-3">
                      <form action={setRole} className="flex gap-1">
                        <input type="hidden" name="userId" value={u.id} /><input type="hidden" name="grant" value="1" />
                        <NativeSelect name="role" className="h-7 w-36 text-xs">{ROLES.filter((r) => !roles.includes(r)).map((r) => <option key={r} value={r}>{r}</option>)}</NativeSelect>
                        <Button type="submit" size="xs" variant="outline">Grant</Button>
                      </form>
                      <form action={setUserStatus} className="flex gap-1">
                        <input type="hidden" name="userId" value={u.id} />
                        <NativeSelect name="status" defaultValue={u.status} className="h-7 w-36 text-xs"><option value="active">active</option><option value="suspended">suspended</option><option value="banned">banned</option></NativeSelect>
                        <Button type="submit" size="xs" variant="outline">Set</Button>
                      </form>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
