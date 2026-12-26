import React, { useRef } from "react";
import { useRouter } from "expo-router";
import { Mark, Tagline } from "./art";
import "./site.css";
type Path = "/" | "/plan" | "/for-drivers" | "/about" | "/account" | "/privacy" | "/terms";
/** A real link that still changes page without a full reload. */
export function Go({ to, className, children, current }: { to: Path; className?: string; children: React.ReactNode; current?: boolean }) {
  const router = useRouter();
  return (
    <a
      href={to}
      className={className}
      aria-current={current ? "page" : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        router.push(to);
      }}
    >
      {children}
    </a>
  );
}
/** Header, footer and scroll area shared by the public website pages. */
export function Site({ page, children, scroller }: { page: Path; children: React.ReactNode; scroller?: React.RefObject<HTMLDivElement | null> }) {
  const own = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLElement>(null);
  return (
    <div className="site" ref={scroller ?? own}>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="top">
        <Go to="/" className="brand" current={page === "/"}><Mark size={44} /> HopLane</Go>
        <nav aria-label="Website">
          <Go to="/for-drivers" current={page === "/for-drivers"}>For drivers</Go>
          <Go to="/about" current={page === "/about"}>About</Go>
          <Go to="/account">Sign in</Go>
        </nav>
      </header>
      <main ref={main} tabIndex={-1}>{children}</main>
      <footer className="foot">
        <div className="tape" aria-hidden="true" />
        <div className="foot-in">
          <Tagline className="foot-line" />
          <nav aria-label="Footer">
            <Go to="/plan">Open the planner</Go>
            <Go to="/for-drivers">For drivers</Go>
            <Go to="/about">About HopLane</Go>
            <Go to="/privacy">Privacy</Go>
            <Go to="/terms">Terms</Go>
          </nav>
          <p>Made in Karachi. Routes marked unconfirmed come from riders' lists, so ask the conductor before you board.</p>
        </div>
      </footer>
    </div>
  );
}
