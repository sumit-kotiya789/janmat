"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Ban, Gauge, Lock, MoreHorizontal, PencilLine, ShieldOff, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DeleteElectionButton } from "@/components/creator/delete-election-button";
import { api } from "@/lib/api-client";

function useRun(url: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run(body: Record<string, unknown>, success: string) {
    setBusy(true);
    try {
      await api(url, { body });
      toast.success(success);
      router.refresh();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "That didn't work.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { run, busy };
}

/** Ban / unban / resend verification for a creator account. Ban asks for confirmation. */
export function UserRowActions({
  id,
  name,
  isActive,
  verified,
}: {
  id: string;
  name: string;
  isActive: boolean;
  verified: boolean;
}) {
  const { run, busy } = useRun(`/api/admin/users/${id}`);
  const [confirmBan, setConfirmBan] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${name}`} />}>
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {!verified ? (
            <DropdownMenuItem onClick={() => run({ action: "resend-verification" }, "Verification email sent")}>
              Resend verification
            </DropdownMenuItem>
          ) : null}
          {isActive ? (
            <DropdownMenuItem variant="destructive" onClick={() => setConfirmBan(true)}>
              Ban user
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => run({ action: "unban" }, `${name} can sign in again`)}>
              Unban user
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirmBan} onOpenChange={setConfirmBan}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ban {name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They&apos;re signed out everywhere and can&apos;t sign in. Their published elections stay up. Suspend
              those separately if needed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                if (await run({ action: "ban" }, `${name} has been banned`)) setConfirmBan(false);
              }}
            >
              Ban user
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Moderation panel on the admin election page. */
export function ElectionAdminActions({
  id,
  title,
  status,
  maxVotesPerIp,
  canEdit,
  canForceClose,
  canSuspend,
}: {
  id: string;
  title: string;
  status: string;
  maxVotesPerIp: number;
  canEdit: boolean;
  canForceClose: boolean;
  canSuspend: boolean;
}) {
  const { run, busy } = useRun(`/api/admin/elections/${id}`);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [closeOpen, setCloseOpen] = useState(false);
  const [limit, setLimit] = useState(String(maxVotesPerIp));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {canEdit ? (
          <Link href={`/admin/elections/${id}/edit`} className={buttonVariants({ variant: "outline" })}>
            <PencilLine /> Edit
          </Link>
        ) : null}
        {status === "SUSPENDED" ? (
          <Button variant="outline" disabled={busy} onClick={() => run({ action: "unsuspend" }, "Suspension lifted")}>
            <Undo2 /> Lift suspension
          </Button>
        ) : canSuspend ? (
          <Button variant="outline" onClick={() => setSuspendOpen(true)}>
            <ShieldOff /> Suspend
          </Button>
        ) : null}
        {canForceClose ? (
          <Button variant="outline" onClick={() => setCloseOpen(true)}>
            <Lock /> Close voting now
          </Button>
        ) : null}
        <DeleteElectionButton id={id} title={title} redirectTo="/admin/elections" />
      </div>

      <form
        className="border-border flex flex-wrap items-end gap-2 rounded-lg border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run({ action: "set-max-votes-per-ip", maxVotesPerIp: Number(limit) }, "Network limit updated");
        }}
      >
        <label className="text-sm">
          <span className="mb-1 flex items-center gap-1.5 font-medium">
            <Gauge className="size-4" /> Votes allowed per network
          </span>
          <Input
            type="number"
            min={1}
            max={10000}
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            className="h-9 w-28"
          />
        </label>
        <Button type="submit" variant="secondary" disabled={busy || Number(limit) === maxVotesPerIp}>
          Save
        </Button>
        <p className="text-muted-foreground basis-full text-xs">
          Raise this for elections where many voters share Wi-Fi (campus, office). Applies to new votes only.
        </p>
      </form>

      <Dialog open={suspendOpen} onOpenChange={setSuspendOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Suspend “{title}”</DialogTitle>
            <DialogDescription>
              It disappears from public pages and voting stops. The organiser is emailed your reason.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="Reason shown to the organiser"
            aria-label="Reason"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setSuspendOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy || reason.trim().length < 5}
              onClick={async () => {
                if (await run({ action: "suspend", reason: reason.trim() }, "Election suspended")) {
                  setSuspendOpen(false);
                  setReason("");
                }
              }}
            >
              <Ban /> Suspend
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={closeOpen} onOpenChange={setCloseOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Close voting now?</AlertDialogTitle>
            <AlertDialogDescription>
              The end time moves to now, no more votes are accepted and final results are published. This can&apos;t be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it open</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                if (await run({ action: "force-close" }, "Voting closed")) setCloseOpen(false);
              }}
            >
              Close voting
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
