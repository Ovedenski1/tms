"use client";

import { useState } from "react";
import { createSupabaseClient } from "@/lib/supabase/client";

export default function SignupTempPage() {
  const supabase = createSupabaseClient(); // ✅ use client version

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setLoading(true);

    const { data, error } = await supabase.auth.signUp({ email, password });

    setLoading(false);

    if (error) {
      setMsg(error.message);
      return;
    }

    setMsg(
      data.user
        ? `User created ✅ ID: ${data.user.id}`
        : "User created ✅ Now check your email to confirm (or enable Auto Confirm)."
    );
  }

  return (
    <main style={{ maxWidth: 520, margin: "60px auto", padding: 16 }}>
      <h1 style={{ fontSize: 24, fontWeight: 800 }}>TEMP Signup (only for setup)</h1>
      <p style={{ color: "#666", marginTop: 8 }}>
        We will delete this page after we create the PM + Linguist users.
      </p>

      <form onSubmit={onSubmit} style={{ display: "grid", gap: 12, marginTop: 16 }}>
        <input
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          required
          style={{ padding: 10, border: "1px solid #ccc", borderRadius: 8 }}
        />
        <input
          placeholder="Password (min 6 chars)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          required
          minLength={6}
          style={{ padding: 10, border: "1px solid #ccc", borderRadius: 8 }}
        />

        <button
          disabled={loading}
          style={{
            padding: 10,
            borderRadius: 8,
            border: "1px solid #ccc",
            cursor: "pointer",
            fontWeight: 700,
          }}
        >
          {loading ? "Creating..." : "Create user"}
        </button>

        {msg && <p>{msg}</p>}
      </form>
    </main>
  );
}
