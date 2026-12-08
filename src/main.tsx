import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";

const root = ReactDOM.createRoot(document.getElementById("root")!);

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Never boot into a blank page: if the deployment is missing its public
 * Supabase configuration, show exactly what to add instead of throwing inside
 * a module import (which unmounts React before anything renders).
 */
if (!supabaseUrl || !supabaseAnonKey) {
  root.render(
    <React.StrictMode>
      <main
        style={{
          maxWidth: 640,
          margin: "10vh auto",
          padding: "0 24px",
          fontFamily: "system-ui, sans-serif",
          lineHeight: 1.5,
          color: "#1F1A17",
        }}
      >
        <h1 style={{ fontSize: 24, marginBottom: 8 }}>Roll &amp; Load — setup needed</h1>
        <p style={{ marginTop: 0 }}>
          This deployment is missing its Supabase configuration, so the app cannot start.
        </p>
        <p>Add these environment variables in your hosting dashboard, then redeploy:</p>
        <pre style={{ background: "#FFF3DC", padding: 12, borderRadius: 8, overflowX: "auto" }}>
          VITE_SUPABASE_URL=https://&lt;project-ref&gt;.supabase.co{"\n"}
          VITE_SUPABASE_ANON_KEY=&lt;publishable-or-anon-key&gt;
        </pre>
        <p style={{ fontSize: 14, color: "#6b625c" }}>
          On Vercel: Project → Settings → Environment Variables, add both for
          Production, Preview and Development, then trigger a new deployment.
        </p>
      </main>
    </React.StrictMode>,
  );
} else {
  // Load the app (and the Supabase client) only when configuration exists.
  void import("./App").then(({ default: App }) => {
    root.render(
      <React.StrictMode>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </React.StrictMode>,
    );
  });
}
