"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { AccountPage } from "@/components/AccountPage";
import { SuccessModal } from "@/components/SuccessModal";

export default function ForgotPasswordPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState<"email" | "reset">("email");
  const [collegeEmail, setCollegeEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  React.useEffect(() => {
    if (!isLoading && user) {
      router.replace("/home");
    }
  }, [user, isLoading, router]);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((prev) => prev - 1), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = collegeEmail.trim().toLowerCase();
    if (!trimmed.endsWith("@ipec.org.in")) {
      setError("College email must end with @ipec.org.in (e.g. 2100300100045@ipec.org.in)");
      return;
    }
    setLoading(true);

    try {
      const res = await api.auth.forgotPassword(trimmed);
      setSuccessMsg(res.message);
      setStep("reset");
      setCooldown(60);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to send reset code.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.auth.forgotPassword(collegeEmail.trim().toLowerCase());
      setSuccessMsg(res.message);
      setCooldown(60);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to resend reset code.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await api.auth.resetPassword({
        college_email: collegeEmail.trim(),
        otp: otp.trim(),
        new_password: newPassword,
      });
      setShowSuccessModal(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AccountPage title={step === "email" ? "Reset password." : "New password."}
      subtitle={step === "email" ? "Enter your college email to get a reset code." : "Use the six-digit code from your email."}>
      {error && <p className="notice" role="alert">{error}</p>}
      {successMsg && !error && <p role="status" className="notice">{successMsg}</p>}
      {step === "email" ? (
        <form onSubmit={handleRequestOtp}>
          <label>College email
            <input type="email" required autoComplete="email" placeholder="you@ipec.org.in" value={collegeEmail} onChange={e => setCollegeEmail(e.target.value)} />
          </label>
          <button type="submit" disabled={loading}>{loading ? "Sending…" : "Send reset code"}</button>
        </form>
      ) : (
        <form onSubmit={handleResetPassword}>
          <label>Reset code
            <input inputMode="numeric" autoComplete="one-time-code" className="font-mono tracking-widest" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} required />
          </label>
          <label>New password
            <input type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} required />
          </label>
          <button type="submit" disabled={loading || otp.length !== 6}>{loading ? "Please wait…" : "Save new password"}</button>
          <div className="flex justify-between text-sm">
            <button type="button" onClick={() => { setStep("email"); setOtp(""); setError(null); setSuccessMsg(null); }}>Edit email</button>
            <button type="button" onClick={handleResend} disabled={cooldown > 0 || loading}>{cooldown ? "Resend in " + cooldown + "s" : "Resend code"}</button>
          </div>
        </form>
      )}
      <p className="footnote"><Link href="/login">Back to sign in</Link></p>
      <SuccessModal
        isOpen={showSuccessModal}
        title="Password updated"
        message="Your account password has been updated. You can now sign in with your new credentials."
        actionText="Sign in"
        onAction={() => {
          setShowSuccessModal(false);
          router.replace("/login");
        }}
      />
    </AccountPage>
  );
}
