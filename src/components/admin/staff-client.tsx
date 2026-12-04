"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MoreHorizontal, UserPlus } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, fieldProps, handleFormError } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { api } from "@/lib/api-client";
import { staffInviteSchema } from "@/lib/validators";

export function InviteStaffDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<z.input<typeof staffInviteSchema>>({
    resolver: zodResolver(staffInviteSchema),
    defaultValues: { name: "", email: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await api("/api/admin/staff", { body: values });
      toast.success(`Invite sent to ${values.email}`);
      form.reset();
      setOpen(false);
      router.refresh();
    } catch (err) {
      handleFormError(form, err);
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <UserPlus /> Invite staff
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a staff reviewer</DialogTitle>
          <DialogDescription>
            They&apos;ll get an email with a link to set their password (valid 72 hours).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <Field label="Name" htmlFor="staff-name" error={errors.name?.message}>
            <Input {...form.register("name")} {...fieldProps("staff-name", errors.name?.message)} className="h-10" />
          </Field>
          <Field label="Email" htmlFor="staff-email" error={errors.email?.message}>
            <Input
              {...form.register("email")}
              {...fieldProps("staff-email", errors.email?.message)}
              type="email"
              className="h-10"
            />
          </Field>
          <SubmitButton loading={isSubmitting} className="h-10 w-full">
            Send invite
          </SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function StaffRowActions({ id, isActive, pending }: { id: string; isActive: boolean; pending: boolean }) {
  const router = useRouter();
  async function run(action: "disable" | "enable" | "resend-invite", success: string) {
    try {
      await api(`/api/admin/staff/${id}`, { body: { action } });
      toast.success(success);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "That didn't work.");
    }
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Staff actions" />}>
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {pending ? (
          <DropdownMenuItem onClick={() => run("resend-invite", "Invite re-sent")}>Resend invite</DropdownMenuItem>
        ) : null}
        {isActive ? (
          <DropdownMenuItem variant="destructive" onClick={() => run("disable", "Staff member disabled")}>
            Disable access
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onClick={() => run("enable", "Staff member re-enabled")}>Enable access</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
