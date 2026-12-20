"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { AccountPage } from "@/components/AccountPage";
import { checkImageSafety } from "@/lib/nsfw";

const COURSE_OPTIONS = ["B.Tech", "MCA", "MBA", "M.Tech"];

const BRANCH_OPTIONS = [
  "Computer Science & Engineering (CSE)",
  "CSE (Artificial Intelligence & Machine Learning)",
  "CSE (Data Science)",
  "Information Technology (IT)",
  "Electronics & Communication Engineering (ECE)",
  "Mechanical Engineering (ME)",
  "Civil Engineering (CE)",
  "Applied Sciences / Other",
];

const YEAR_OPTIONS = [
  "1st Year",
  "2nd Year",
  "3rd Year",
  "4th Year",
  "Alumni (Passed Out)",
];

const GENDER_OPTIONS = [
  { id: "Male", label: "Male" },
  { id: "Female", label: "Female" },
  { id: "Other", label: "Other" },
  { id: "Prefer not to say", label: "Prefer not to say" },
];

export default function RegisterPage() {
  const { user, isLoading, login } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState<"profile" | "college" | "otp">("profile");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [collegeEmail, setCollegeEmail] = useState("");
  const [password, setPassword] = useState("");
  const [gender, setGender] = useState("Prefer not to say");

  useEffect(() => {
    if (!isLoading && user) {
      router.replace("/home");
    }
  }, [user, isLoading, router]);

  // Academic Identity
  const [course, setCourse] = useState("B.Tech");
  const [branch, setBranch] = useState("Computer Science & Engineering (CSE)");
  const [year, setYear] = useState("1st Year");
  const [rollNumber, setRollNumber] = useState("");
  const [isYearBack, setIsYearBack] = useState(false);
  const [linkedinUrl, setLinkedinUrl] = useState("");

  // Document verification type: College ID Card (default) or Fee Receipt (if ID not issued, e.g. 2nd Year)
  const [docType, setDocType] = useState<"id_card" | "fee_receipt">("id_card");

  // ID Card / Fee Receipt Upload
  const [idCardFile, setIdCardFile] = useState<File | null>(null);
  const [idCardPreview, setIdCardPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => () => {
    if (idCardPreview) URL.revokeObjectURL(idCardPreview);
  }, [idCardPreview]);

  // Resend cooldown timer
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Automatically fill roll number if typed in college email
  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setCollegeEmail(val);
    const localPart = val.split("@")[0];
    if (/^\d{10,14}$/.test(localPart) && (!rollNumber || /^\d+$/.test(rollNumber))) {
      setRollNumber(localPart);
    }
  };

  // Compress camera photos for fast mobile uploads and reliable OCR
  const compressImage = (file: File, maxWidth = 1600, quality = 0.85): Promise<File> => {
    return new Promise((resolve) => {
      if (!file.type.startsWith("image/") || file.size < 500 * 1024) {
        return resolve(file);
      }
      const img = document.createElement("img");
      const reader = new FileReader();
      reader.onload = (e) => {
        img.src = e.target?.result as string;
      };
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(file);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve(file);
            const compressed = new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), {
              type: "image/jpeg",
              lastModified: Date.now(),
            });
            resolve(compressed);
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = () => resolve(file);
      reader.onerror = () => resolve(file);
      reader.readAsDataURL(file);
    });
  };

  const handleIdCardSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0]) return;
    const file = e.target.files[0];
    if (file.size > 10 * 1024 * 1024) {
      setError("ID card image must be smaller than 10MB.");
      return;
    }

    // Pre-flight NSFW scan
    const safety = await checkImageSafety(file);
    if (safety.isExplicit) {
      setError(safety.reason || "Uploaded image violates community content safety guidelines.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setError(null);
    const processedFile = await compressImage(file);
    setIdCardFile(processedFile);
    setIdCardPreview(URL.createObjectURL(processedFile));
  };

  const removeIdCard = () => {
    setIdCardFile(null);
    setIdCardPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const email = collegeEmail.trim().toLowerCase();
    if (!email.endsWith("@ipec.org.in")) {
      setError("College email must end with @ipec.org.in (e.g. 2300300100032@ipec.org.in)");
      setLoading(false);
      return;
    }

    const localPart = email.split("@")[0];
    const isStandard13 = /^\d{13}$/.test(localPart) && localPart.substring(2, 6) === "0030";
    const isLegacy10 = /^\d{10}$/.test(localPart) && localPart.substring(2, 5) === "030";
    const isAutonomous = /^\d{8,14}$/.test(localPart) && ["23", "24", "25", "26"].includes(localPart.substring(0, 2));
    const isStudentId = /^\d{5,7}$/.test(localPart);

    if (!isStandard13 && !isLegacy10 && !isAutonomous && !isStudentId) {
      setError(
        "Invalid college email: Must contain your official Student ID or roll number under @ipec.org.in (e.g. 592603@ipec.org.in or 2100300100045@ipec.org.in)."
      );
      setLoading(false);
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      setLoading(false);
      return;
    }

    if (linkedinUrl && !/^https:\/\/(www\.)?linkedin\.com\//i.test(linkedinUrl.trim())) {
      setError("Please provide a valid LinkedIn URL (e.g. https://linkedin.com/in/yourprofile).");
      setLoading(false);
      return;
    }

    if (step === "profile") {
      setLoading(false);
      setStep("college");
      window.scrollTo(0, 0);
      return;
    }

    if (!idCardFile) {
      setError(
        docType === "id_card"
          ? "Official College ID card photo is required to verify your enrollment."
          : "Official College Fee Receipt photo is required to verify your enrollment."
      );
      setLoading(false);
      return;
    }

    try {
      // 1. Upload ID card with OCR name verification
      const uploadRes = await api.auth.uploadIdCard(
        idCardFile,
        fullName.trim(),
        rollNumber.trim() || localPart,
        email,
        year.startsWith("Alumni") ? "Alumni" : year,
        isYearBack
      );
      const uploadedIdCardUrl = uploadRes.id_card_url;

      const isAlumni = year.startsWith("Alumni");

      const res = await api.auth.register({
        full_name: fullName.trim(),
        username: username.trim().toLowerCase(),
        college_email: collegeEmail.trim(),
        password,
        gender,
        roll_number: rollNumber.trim() || localPart,
        course,
        branch,
        year: isAlumni ? "Alumni" : year,
        is_year_back: isYearBack,
        is_alumni: isAlumni,
        id_card_url: uploadedIdCardUrl,
        linkedin_url: linkedinUrl.trim() || undefined,
      });

      setSuccessMsg(res.message);
      setStep("otp");
      window.scrollTo(0, 0);
      setCooldown(60);
    } catch (err: unknown) {
      window.scrollTo(0, 0);
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await api.auth.verifyEmail({
        college_email: collegeEmail.trim(),
        otp: otp.trim(),
      });
      await login(res.access_token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || loading) return;
    setLoading(true);
    setError(null);

    try {
      const res = await api.auth.resendOtp(collegeEmail.trim());
      setSuccessMsg(res.message);
      setCooldown(60);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to resend OTP.");
    } finally {
      setLoading(false);
    }
  };

  function goBack() {
    setError(null);
    setSuccessMsg(null);
    setOtp("");
    setStep(step === "otp" ? "college" : "profile");
    window.scrollTo(0, 0);
  }

  const headings = {
    profile: ["Join Unitter.", "Step 1 of 3 · Start with your profile."],
    college: ["College details.", "Step 2 of 3 · Match your details to your ID or fee receipt."],
    otp: ["Check your email.", "Step 3 of 3 · Enter the code we sent to " + collegeEmail + "."],
  };

  return (
    <AccountPage register title={headings[step][0]} subtitle={headings[step][1]}>
      {error && <p role="alert" className="notice">{error}</p>}
      {successMsg && !error && <p role="status" className="notice">{successMsg}</p>}
      {step === "profile" && (
        <form onSubmit={handleRegister}>
          <div className="row">
            <label>Full name
              <input value={fullName} autoComplete="name" maxLength={100} required placeholder="As on your ID" onChange={e => setFullName(e.target.value)} />
            </label>
            <label>Username
              <input value={username} maxLength={30} required autoComplete="username" autoCapitalize="none" onChange={e => setUsername(e.target.value)} />
            </label>
          </div>
          <label>College email
            <input type="email" autoComplete="email" placeholder="592603@ipec.org.in" required value={collegeEmail} onChange={handleEmailChange}/>
          </label>
          <div>
            <label>Password
              <input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)}/>
            </label>
            <p className="hint">Use 8+ characters, uppercase, lowercase, a number and a symbol.</p>
          </div>
          <fieldset><legend>Gender <span className="hint">(shown on your profile)</span></legend>
            <div className="choices">{GENDER_OPTIONS.map(opt =>
              <button type="button" key={opt.id} aria-pressed={gender === opt.id} onClick={() => setGender(opt.id)}>{opt.label}</button>)}
            </div>
          </fieldset>
          <label>LinkedIn <span className="hint">(optional)</span>
            <input type="url" placeholder="https://linkedin.com/in/…" value={linkedinUrl} onChange={e => setLinkedinUrl(e.target.value)}/>
          </label>
          <button type="submit">Continue</button>
        </form>
      )}
      {step === "college" && (
        <form onSubmit={handleRegister}>
          <div className="row">
            <label>Course<select value={course} onChange={e => setCourse(e.target.value)}>
              {COURSE_OPTIONS.map(c => <option key={c}>{c}</option>)}
            </select></label>
            <label>Year<select value={year} onChange={e => setYear(e.target.value)}>
              {YEAR_OPTIONS.map(y => <option key={y}>{y}</option>)}
            </select></label>
          </div>
          <label>Branch<select value={branch} onChange={e => setBranch(e.target.value)}>
            {BRANCH_OPTIONS.map(b => <option key={b}>{b}</option>)}
          </select></label>
          <div>
            <label>Roll number or ERP ID
              <input inputMode="numeric" className="font-mono tracking-widest" placeholder={collegeEmail.split("@")[0]} maxLength={14} value={rollNumber} onChange={e => setRollNumber(e.target.value)} />
            </label>
            <p className="hint">Leave blank to use the number in your email. If you use a separate ERP ID, show both numbers on your document.</p>
          </div>
          <label><input type="checkbox" checked={isYearBack} onChange={e => setIsYearBack(e.target.checked)} className="mr-2 accent-slate-900" />
            I’ve repeated a year or taken a study break
          </label>
          <fieldset>
            <legend>Proof of enrollment</legend>
            <div className="choices">
              <button type="button" aria-pressed={docType === "id_card"} onClick={() => setDocType("id_card")}>College ID</button>
              <button type="button" aria-pressed={docType === "fee_receipt"} onClick={() => setDocType("fee_receipt")}>Fee receipt</button>
            </div>
            <input type="file" ref={fileInputRef} onChange={handleIdCardSelect} accept="image/jpeg,image/png,image/webp" className="hidden" />
            {idCardPreview ? (
              <div className="mt-3"><Image src={idCardPreview} alt="Selected document" width={320} height={180} className="max-h-40 object-contain" unoptimized/>
                <button type="button" className="text-link" onClick={removeIdCard}>Remove document</button>
              </div>
            ) : <button type="button" className="upload" onClick={() => fileInputRef.current?.click()}>
              {docType === "id_card" ? "Choose ID photo" : "Choose receipt photo"}
              <span className="hint block">JPEG, PNG or WebP · up to 10 MB</span>
            </button>}
            <p className="hint">Show your college name, full name and enrollment number. Include your current year for ERP-only IDs or study breaks.</p>
          </fieldset>
          <button type="submit" disabled={loading}>{loading ? "Verifying document…" : "Verify and send code"}</button>
          <button type="button" className="text-link" disabled={loading} onClick={goBack}>Edit profile details</button>
        </form>
      )}
      {step === "otp" && (
        <form onSubmit={handleVerifyOtp}>
          <label>Verification code
            <input inputMode="numeric" autoComplete="one-time-code" className="font-mono tracking-widest" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, "").slice(0,6))} required />
          </label>
          <button type="submit" disabled={otp.length !== 6 || loading}>{loading ? "Please wait…" : "Create account"}</button>
          <div className="flex justify-between text-sm">
            <button type="button" onClick={goBack} disabled={loading}>Edit details</button>
            <button type="button" onClick={handleResend} disabled={cooldown > 0 || loading}>{cooldown ? "Resend in " + cooldown + "s" : "Resend code"}</button>
          </div>
        </form>
      )}
      {step === "profile" && <p className="footnote">Already a member? <Link href="/login">Sign in</Link></p>}
    </AccountPage>
  );
}
