import React from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import SearchBox from "./SearchBox";
import AccountMenu from "./AccountMenu";

const NAV = [
  { to: "/explore", label: "Explore", icon: "M12 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm-7 12a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm14 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM11 7l-5 8m7-8 5 8M7 17h10" },
  { to: "/map", label: "Map", icon: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zm0 0v14m6-12v14" },
  { to: "/timeline", label: "Timeline", icon: "M3 12h18M6 8v8m6-6v4m6-6v8" },
  { to: "/ledger", label: "Ledger", icon: "M6 3h9l3 3v15H6zM9 9h6m-6 4h6m-6 4h4" },
  { to: "/archive", label: "Archive", icon: "M4 5h16v4H4zm1 4h14v10H5zm5 4h4" },
  { to: "/historian", label: "Historian", icon: "M5 5h14v10H9l-4 4zm4 4h6" },
];

export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className={`wordmark ${light ? "light" : ""}`} aria-label="Himachali Atlas, home">
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
        <path d="M3 24 11 10l5 8 3-5 8 11z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="11" cy="10" r="2.2" fill="var(--source)" />
        <circle cx="19" cy="13" r="1.6" fill="currentColor" />
      </svg>
      <span>
        <span className="wm-name">Himachali Atlas</span>
        <span className="wm-sub">The Himalayan Historical Atlas</span>
      </span>
    </Link>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  const immersive = pathname.startsWith("/explore");
  return (
    <div className={`app ${immersive ? "immersive" : ""}`}>
      <header className="topbar">
        <div className="topbar-inner">
          <Wordmark />
          <nav className="mainnav" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to}>{n.label === "Historian" ? "The Historian" : n.label}</NavLink>
            ))}
          </nav>
          <div className="topbar-search"><SearchBox compact /></div>
          <AccountMenu />
        </div>
      </header>
      <main id="main"><Outlet /></main>
      {!immersive && <Footer />}
      <nav className="tabbar" aria-label="Main">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to}><Icon d={n.icon} /><span>{n.label}</span></NavLink>
        ))}
      </nav>
    </div>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="kathkuni" />
      <div className="container footer-inner">
        <div>
          <Wordmark light />
          <p className="footer-tag">Every connection tells a story. Every story has a source.</p>
        </div>
        <div className="footer-links">
          <Link to="/methodology">Methodology</Link>
          <Link to="/archive">Sources</Link>
          <Link to="/ledger">Evidence Ledger</Link>
          <Link to="/review">Review queue</Link>
          <a href="https://github.com/sachinndhimann/himachali-atlas">About &amp; contributors</a>
        </div>
      </div>
      <div className="container footer-fine">
        Sample data drawn from public-domain texts. Working prototype; names, design and data will change.
      </div>
    </footer>
  );
}
