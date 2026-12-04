import { requirePageRole } from "@/lib/auth/guard";

export default async function DashboardPage() {
  const user = await requirePageRole("CREATOR", "/login");
  return <h1 className="font-display text-5xl font-extrabold">Hi {user.name}</h1>;
}
