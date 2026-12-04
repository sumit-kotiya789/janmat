export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="text-muted-foreground mt-1 text-sm">{description}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Dense table chrome shared by the admin and staff panels. */
export function DataTable({ children, empty }: { children: React.ReactNode; empty?: React.ReactNode }) {
  return (
    <div className="border-border bg-card overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[640px] caption-bottom text-sm">{children}</table>
      {empty}
    </div>
  );
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="text-muted-foreground px-3 py-12 text-center text-sm">
        {children}
      </td>
    </tr>
  );
}

export const th = "h-10 px-3 text-left align-middle text-xs font-semibold text-muted-foreground";
export const td = "px-3 py-2.5 align-middle";
export const tr = "border-t border-border transition-colors hover:bg-muted/50";
