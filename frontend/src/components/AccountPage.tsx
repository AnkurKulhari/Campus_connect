import Link from "next/link";
import { Brand } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";
import { Preview } from "./LandingPage";

export function AccountPage({ title, subtitle, register = false, children }: {
  title: string; subtitle: string; register?: boolean; children: React.ReactNode;
}) {
  return <div className="account">
    <header className="public-bar">
      <Brand />
      <div className="public-actions">
        <ThemeToggle />
        <Link className="press paper" href={register ? "/login" : "/register"}>{register ? "Sign in" : "Join Unitter"}</Link>
      </div>
    </header>
    <div className="account-body">
      <aside aria-hidden><Preview index={register ? 0 : 1}/></aside>
      <section className={"sheet" + (register ? " signup" : "")}>
        <h1>{title}</h1><p>{subtitle}</p>
        {children}
      </section>
    </div>
  </div>;
}
