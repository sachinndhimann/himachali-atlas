import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";

declare global { interface Window { google?: any } }

const GSI = "https://accounts.google.com/gsi/client";

function loadGsi(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const s = document.createElement("script");
    s.src = GSI; s.async = true; s.onload = () => resolve(); s.onerror = () => reject(new Error("gsi"));
    document.head.appendChild(s);
  });
}

/** Sign-in with Google, or the signed-in person's menu. Renders nothing where accounts are not set up. */
export default function AccountMenu() {
  const { enabled, clientId, user, signIn, signOut } = useAuth();
  const btn = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled || user || !clientId || !btn.current) return;
    let cancelled = false;
    loadGsi().then(() => {
      if (cancelled || !btn.current) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback: (r: { credential: string }) => { signIn(r.credential).catch(() => {}); } });
      window.google.accounts.id.renderButton(btn.current, { theme: "outline", size: "medium", text: "signin_with", shape: "pill" });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [enabled, user, clientId, signIn]);

  if (!enabled) return null;
  if (!user) return <div className="account-signin" ref={btn} aria-label="Sign in with Google" />;
  return (
    <div className="account-menu">
      <Link to="/saved" className="account-link">{user.picture ? <img src={user.picture} alt="" width={26} height={26} referrerPolicy="no-referrer" /> : null}<span>My atlas</span></Link>
      <button type="button" className="btn btn-quiet account-out" onClick={() => signOut()}>Sign out</button>
    </div>
  );
}
