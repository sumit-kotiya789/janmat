import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { SkipLink } from "@/components/layout/skip-link";
import { BallotArt } from "@/components/layout/ballot-art";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <SkipLink />
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
          <ThemeToggle />
        </div>
        <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          {children}
        </main>
      </div>
      <aside aria-hidden="true" className="bg-ink relative hidden overflow-hidden lg:block">
        <div className="mesh-bg grain absolute inset-0 opacity-90" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <p className="font-display max-w-sm text-5xl leading-[0.95] font-extrabold">
            The ballot your members actually want to fill in.
          </p>
          <BallotArt />
          <p className="max-w-xs text-sm text-white/70">
            Every campaign is reviewed by our staff before it goes public. Voters never need an account.
          </p>
        </div>
      </aside>
    </div>
  );
}
