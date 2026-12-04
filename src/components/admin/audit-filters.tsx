"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Download } from "lucide-react";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { FilterSelect, SearchBox } from "@/components/admin/table-kit";

/** Search, entity/role filters, date range and a CSV export of exactly what's filtered. */
export function AuditFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, start] = useTransition();
  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params.toString());
    if (v) next.set(k, v);
    else next.delete(k);
    next.delete("page");
    start(() => router.replace(`${pathname}?${next}`, { scroll: false }));
  };
  const exportParams = new URLSearchParams(params.toString());
  exportParams.delete("page");

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <SearchBox placeholder="Action, actor or entity id" />
      <FilterSelect
        name="entity"
        label="Entity"
        options={["Election", "User", "EmailTemplate", "SiteSetting"].map((v) => ({ value: v, label: v }))}
      />
      <FilterSelect
        name="role"
        label="Actor"
        options={["ADMIN", "STAFF", "CREATOR", "SYSTEM"].map((v) => ({ value: v, label: v.toLowerCase() }))}
      />
      <label className="text-muted-foreground flex items-center gap-1.5 text-xs">
        From
        <Input
          type="date"
          className="h-9 w-36"
          value={params.get("from") ?? ""}
          onChange={(e) => setParam("from", e.target.value)}
        />
      </label>
      <label className="text-muted-foreground flex items-center gap-1.5 text-xs">
        To
        <Input
          type="date"
          className="h-9 w-36"
          value={params.get("to") ?? ""}
          onChange={(e) => setParam("to", e.target.value)}
        />
      </label>
      <a
        href={`/api/admin/audit/export?${exportParams}`}
        className={buttonVariants({ variant: "outline", className: "ml-auto" })}
        download
      >
        <Download /> Export CSV
      </a>
    </div>
  );
}
