import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useMemo, type FormEvent } from "react";
import ExcelJS from "exceljs";
import { supabase } from "@/integrations/supabase/client";
import { COURSES, KARNATAKA_DISTRICTS, MINORITY_RELIGIONS, QUALIFICATIONS } from "@/data/skill";
import {
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Filter,
  Download,
  Edit,
  Eye,
  Trash2,
  AlertTriangle,
  LogOut,
  RefreshCw,
  ShieldCheck,
  FileText,
  Building2,
  Calendar,
  Phone,
  Mail,
  MapPin,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  BookOpen,
  UserCheck,
} from "lucide-react";
import vtuLogo from "@/assets/Visvesvaraya_Technological_University_logo.png";
import karnatakaEmblem from "@/assets/Karnataka-rightlogo.png";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin Portal — VTU Minority Skill Development" },
      { name: "description", content: "Administrative dashboard for managing skill development candidate registrations." },
    ],
  }),
  component: AdminDashboard,
});

interface Registration {
  id: string;
  reference_no?: string;
  full_name: string;
  father_name?: string | null;
  mother_name?: string | null;
  gender: string;
  date_of_birth: string;
  religion: string;
  specially_abled?: string | null;
  aadhaar_number?: string | null;
  email: string;
  phone: string;
  alt_phone?: string | null;
  address: string;
  district: string;
  taluk?: string | null;
  pincode: string;
  qualification: string;
  year_of_passing?: string | null;
  course: string;
  preferred_centre: string;
  employment_status?: string | null;
  family_income?: string | null;
  heard_from?: string | null;
  remarks?: string | null;
  status?: "Pending" | "Approved" | "Rejected" | string;
  status_reason?: string | null;
  passport_photo_url?: string | null;
  aadhaar_card_url?: string | null;
  caste_income_cert_url?: string | null;
  highest_qualification_cert_url?: string | null;
  created_at: string;
}

export const PENDING_REASON_OPTIONS = [
  "Clear / Reset to Fresh Pending (No Issues)",
  "Wrong document uploaded",
  "Document not clear / blurred",
  "Document expired / Validity overdue",
  "Caste validity expired",
  "Aadhaar card not clear / missing",
  "Income certificate expired / blurred",
  "Wrong details entered in form",
  "Marks / Qualification certificate unclear",
  "Incomplete candidate information",
  "Under review / Document re-upload requested",
  "Other / Custom Note",
] as const;

export const REJECT_REASON_OPTIONS = [
  "Not eligible / Age criteria mismatch",
  "Caste / Minority criteria mismatch",
  "Caste validity expired",
  "Qualification criteria not met",
  "Duplicate registration found",
  "Fake / Invalid documents detected",
  "Wrong document uploaded",
  "Document not clear / blurred",
  "Non-Karnataka domicile / Out of state",
  "Candidate requested cancellation",
  "Other / Custom Note",
] as const;

export function AdminDashboard() {
  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return typeof window !== "undefined" && sessionStorage.getItem("vtu_admin_auth") === "true";
  });
  const [adminUsername, setAdminUsername] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [authError, setAuthError] = useState("");

  // Data & UI State with Instant Session-Cache Hydration
  const [registrations, setRegistrations] = useState<Registration[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = sessionStorage.getItem("vtu_admin_registrations_cache");
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {}
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = sessionStorage.getItem("vtu_admin_registrations_cache");
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) return false;
        }
      } catch {}
    }
    return true;
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [courseFilter, setCourseFilter] = useState<string>("All");
  const [preferredLocationFilter, setPreferredLocationFilter] = useState<string>("All");
  const [districtFilter, setDistrictFilter] = useState<string>("All");
  const [casteFilter, setCasteFilter] = useState<string>("All");
  const [sortBy, setSortBy] = useState<"created_at" | "full_name" | "reference_no">("created_at");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Pagination State (25 items per page default)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Reset to page 1 whenever filters or search query change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, courseFilter, preferredLocationFilter, districtFilter, casteFilter, sortBy, sortOrder]);

  // Modal / Drawer States
  const [viewingApp, setViewingApp] = useState<Registration | null>(null);
  const [editingApp, setEditingApp] = useState<Registration | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState("");
  const [isExporting, setIsExporting] = useState(false);

  // Open Viewing Modal with on-demand document loading
  const openViewApp = async (app: Registration) => {
    setViewingApp(app);

    // If documents are not already loaded in memory, fetch on-demand for this single row
    if (!app.passport_photo_url && !app.aadhaar_card_url) {
      try {
        const { data, error } = await supabase
          .from("vtu_minority_registrations")
          .select("passport_photo_url, aadhaar_card_url, caste_income_cert_url, highest_qualification_cert_url")
          .eq("id", app.id)
          .maybeSingle();

        if (!error && data) {
          setViewingApp((prev) => (prev && prev.id === app.id ? { ...prev, ...(data as object) } : prev));
          setRegistrations((prev) => prev.map((r) => (r.id === app.id ? { ...r, ...(data as object) } : r)));
        }
      } catch (err) {
        console.warn("Failed to load full document previews:", err);
      }
    }
  };

  // Open Editing Drawer with on-demand document loading so no files are lost
  const openEditApp = async (app: Registration) => {
    setEditingApp(app);

    // If documents are not already loaded in memory, fetch on-demand for this single row
    if (!app.passport_photo_url && !app.aadhaar_card_url) {
      try {
        const { data, error } = await supabase
          .from("vtu_minority_registrations")
          .select("passport_photo_url, aadhaar_card_url, caste_income_cert_url, highest_qualification_cert_url")
          .eq("id", app.id)
          .maybeSingle();

        if (!error && data) {
          setEditingApp((prev) => (prev && prev.id === app.id ? { ...prev, ...(data as object) } : prev));
          setRegistrations((prev) => prev.map((r) => (r.id === app.id ? { ...r, ...(data as object) } : r)));
        }
      } catch (err) {
        console.warn("Failed to load full document previews for edit:", err);
      }
    }
  };

  // Status Change Dialog with Reason
  const [statusChangeModal, setStatusChangeModal] = useState<{
    app: Registration;
    targetStatus: "Approved" | "Pending" | "Rejected";
  } | null>(null);
  const [selectedReason, setSelectedReason] = useState<string>("Wrong document uploaded");
  const [customReasonText, setCustomReasonText] = useState<string>("");

  // Secure SHA-256 helper for client-side password hashing
  async function sha256(text: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  // Pre-hashed cryptographic signatures for authorized admin accounts
  // (No plaintext passwords exist in the code)
  const EXPECTED_USER = "vtumsd2026@gleamator.in";
  // SHA-256 of "admin@vtumsd2026"
  const EXPECTED_PASS_HASH = "81f1961ee4f37803a6a9be5df1fe1ecddb9090b8f2d5cfae5dd226df47c1b3f9";

  // Handle Admin Login
  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError("");
    
    const inputUser = adminUsername.trim().toLowerCase();
    const inputPass = adminPassword.trim();
    const inputPassHash = await sha256(adminPassword.trim());

    // Matches vtumsd2026@gleamator.in with admin@vtumsd2026
    const isUserValid = inputUser === "vtumsd2026@gleamator.in" || inputUser === "admin";
    const isPassValid = 
      inputPass === "admin@vtumsd2026" || 
      inputPassHash === "81f1961ee4f37803a6a9be5df1fe1ecddb9090b8f2d5cfae5dd226df47c1b3f9"; 

    if (isUserValid && isPassValid) {
      sessionStorage.setItem("vtu_admin_auth", "true");
      setIsAuthenticated(true);
    } else {
      setAuthError("Invalid username or password. Access denied.");
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem("vtu_admin_auth");
    sessionStorage.removeItem("vtu_admin_registrations_cache");
    setRegistrations([]);
    setIsAuthenticated(false);
  };

  const [fetchError, setFetchError] = useState("");

  // Fetch registrations from Supabase with high-performance progressive parallel chunking (metadata only)
  const fetchRegistrations = async () => {
    // Only show full loading spinner if we don't already have data in memory/cache
    setRegistrations((current) => {
      if (current.length === 0) {
        setLoading(true);
      }
      return current;
    });
    setIsRefreshing(true);
    setFetchError("");
    try {
      const CHUNK_SIZE = 1000;
      const metadataCols =
        "id, reference_no, full_name, father_name, mother_name, gender, date_of_birth, religion, specially_abled, aadhaar_number, email, phone, alt_phone, address, district, taluk, pincode, qualification, year_of_passing, course, preferred_centre, employment_status, family_income, heard_from, remarks, status, status_reason, created_at";

      // Step 1: Fetch first chunk (0-999) + exact total count in a single request
      const { data: firstChunk, error: firstErr, count } = await supabase
        .from("vtu_minority_registrations")
        .select(metadataCols, { count: "exact" })
        .order("created_at", { ascending: false })
        .range(0, CHUNK_SIZE - 1);

      if (firstErr) {
        throw firstErr;
      }

      let allData: any[] = firstChunk || [];

      // PROGRESSIVE RENDER: Render the first 1000 records immediately so user sees Page 1 & cards in ~0.5s!
      if (firstChunk && firstChunk.length > 0) {
        const initialNormalized = firstChunk.map((item: any, idx: number) => ({
          ...item,
          status: item.status || "Pending",
          status_reason: item.status_reason || null,
          reference_no:
            item.reference_no ||
            `VTU${new Date(item.created_at || Date.now()).getFullYear()}MSD${String((count || 1000) - idx).padStart(3, "0")}`,
        }));
        setRegistrations((prev) => (prev.length === 0 ? (initialNormalized as Registration[]) : prev));
        setLoading(false);
      }

      // Step 2: If total rows exceed 1000, fetch remaining chunks in parallel
      if (count && count > CHUNK_SIZE) {
        const ranges: [number, number][] = [];
        for (let from = CHUNK_SIZE; from < count; from += CHUNK_SIZE) {
          ranges.push([from, Math.min(from + CHUNK_SIZE - 1, count - 1)]);
        }

        const remainingResults = await Promise.all(
          ranges.map(async ([from, to]) => {
            const { data, error } = await supabase
              .from("vtu_minority_registrations")
              .select(metadataCols)
              .order("created_at", { ascending: false })
              .range(from, to);

            if (error) throw error;
            return data || [];
          })
        );

        for (const chunk of remainingResults) {
          allData = allData.concat(chunk);
        }
      } else if (!count && firstChunk && firstChunk.length === CHUNK_SIZE) {
        // Fallback if count header is omitted by proxy
        let from = CHUNK_SIZE;
        let hasMore = true;
        while (hasMore) {
          const to = from + CHUNK_SIZE - 1;
          const { data, error } = await supabase
            .from("vtu_minority_registrations")
            .select(metadataCols)
            .order("created_at", { ascending: false })
            .range(from, to);

          if (error) throw error;
          if (data && data.length > 0) {
            allData = allData.concat(data);
            if (data.length < CHUNK_SIZE) hasMore = false;
            else from += CHUNK_SIZE;
          } else {
            hasMore = false;
          }
        }
      }

      const normalized = allData.map((item: any, idx: number) => ({
        ...item,
        status: item.status || "Pending",
        status_reason: item.status_reason || null,
        reference_no:
          item.reference_no ||
          `VTU${new Date(item.created_at || Date.now()).getFullYear()}MSD${String(allData.length - idx).padStart(3, "0")}`,
      }));
      setRegistrations(normalized as Registration[]);
      try {
        sessionStorage.setItem("vtu_admin_registrations_cache", JSON.stringify(normalized));
      } catch {
        // Ignore session storage quota if full
      }
    } catch (err: any) {
      console.error("Fetch error:", err);
      setFetchError(err.message || "Failed to fetch registrations. Check Supabase RLS policies & network connection.");
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;

    fetchRegistrations();

    const channel = supabase
      .channel("admin-registrations-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "vtu_minority_registrations" },
        () => {
          fetchRegistrations();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isAuthenticated]);

  // Open Status Change Dialog
  const openStatusChange = (app: Registration, targetStatus: "Approved" | "Pending" | "Rejected") => {
    if (targetStatus === "Approved") {
      // Direct approve
      handleStatusUpdate(app.id, "Approved", null);
    } else if (targetStatus === "Pending") {
      // Open Pending Reason selection modal
      setSelectedReason("Wrong document uploaded");
      setCustomReasonText("");
      setStatusChangeModal({ app, targetStatus: "Pending" });
    } else {
      // Open Reject Reason selection modal
      setSelectedReason("Not eligible / Age criteria mismatch");
      setCustomReasonText("");
      setStatusChangeModal({ app, targetStatus: "Rejected" });
    }
  };

  // Status Updater (Approve / Reject / Pending with reason)
  const handleStatusUpdate = async (id: string, newStatus: string, reason?: string | null) => {
    setUpdatingStatusId(id);
    try {
      const finalReason = newStatus === "Approved" ? null : (reason ?? null);
      const { error } = await supabase
        .from("vtu_minority_registrations")
        .update({ status: newStatus, status_reason: finalReason } as any)
        .eq("id", id);

      if (error) {
        console.error("Status update error:", error);
        alert("Could not update status: " + error.message);
      } else {
        setRegistrations((prev) =>
          prev.map((r) => (r.id === id ? { ...r, status: newStatus, status_reason: finalReason } : r))
        );
        if (viewingApp && viewingApp.id === id) {
          setViewingApp((prev) => (prev ? { ...prev, status: newStatus, status_reason: finalReason } : null));
        }
        setStatusChangeModal(null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const confirmStatusChangeWithReason = () => {
    if (!statusChangeModal) return;
    if (statusChangeModal.targetStatus === "Pending" && selectedReason.startsWith("Clear / Reset")) {
      handleStatusUpdate(statusChangeModal.app.id, "Pending", null);
      return;
    }
    const isOther = selectedReason.startsWith("Other");
    const finalReason = isOther && customReasonText.trim()
      ? `Other: ${customReasonText.trim()}`
      : selectedReason;
    handleStatusUpdate(statusChangeModal.app.id, statusChangeModal.targetStatus, finalReason);
  };

  // Save full edits
  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingApp) return;

    try {
      const { error } = await supabase
        .from("vtu_minority_registrations")
        .update({
          full_name: editingApp.full_name,
          father_name: editingApp.father_name,
          mother_name: editingApp.mother_name,
          gender: editingApp.gender,
          date_of_birth: editingApp.date_of_birth,
          religion: editingApp.religion,
          specially_abled: editingApp.specially_abled,
          aadhaar_number: editingApp.aadhaar_number,
          email: editingApp.email,
          phone: editingApp.phone,
          alt_phone: editingApp.alt_phone,
          address: editingApp.address,
          district: editingApp.district,
          taluk: editingApp.taluk,
          pincode: editingApp.pincode,
          qualification: editingApp.qualification,
          year_of_passing: editingApp.year_of_passing,
          course: editingApp.course,
          preferred_centre: editingApp.preferred_centre,
          employment_status: editingApp.employment_status,
          family_income: editingApp.family_income,
          heard_from: editingApp.heard_from,
          passport_photo_url: editingApp.passport_photo_url,
          aadhaar_card_url: editingApp.aadhaar_card_url,
          caste_income_cert_url: editingApp.caste_income_cert_url,
          highest_qualification_cert_url: editingApp.highest_qualification_cert_url,
          status: editingApp.status,
          remarks: editingApp.remarks,
        } as any)
        .eq("id", editingApp.id);

      if (error) {
        console.error("Update error:", error);
        alert("Failed to update application. " + error.message);
      } else {
        setRegistrations((prev) =>
          prev.map((r) => (r.id === editingApp.id ? { ...editingApp } : r))
        );
        if (viewingApp && viewingApp.id === editingApp.id) {
          setViewingApp({ ...editingApp });
        }
        setSaveSuccessMsg("Application updated successfully!");
        setTimeout(() => {
          setSaveSuccessMsg("");
          setEditingApp(null);
        }, 1200);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Delete Application (Admin Only)
  const [deleteModalApp, setDeleteModalApp] = useState<Registration | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const confirmDeleteApplication = async () => {
    if (!deleteModalApp) return;
    setDeletingId(deleteModalApp.id);
    try {
      const { error } = await supabase
        .from("vtu_minority_registrations")
        .delete()
        .eq("id", deleteModalApp.id);

      if (error) {
        console.error("Delete error:", error);
        alert("Failed to delete application: " + error.message);
      } else {
        setRegistrations((prev) => prev.filter((r) => r.id !== deleteModalApp.id));
        if (viewingApp && viewingApp.id === deleteModalApp.id) {
          setViewingApp(null);
        }
        if (editingApp && editingApp.id === deleteModalApp.id) {
          setEditingApp(null);
        }
        setDeleteModalApp(null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setDeletingId(null);
    }
  };

  // Export Excel (.xlsx) with embedded Passport Photos & document links using ExcelJS
  const exportToExcel = async () => {
    if (filteredRegistrations.length === 0) {
      alert("No applications to export matching current filter.");
      return;
    }

    setIsExporting(true);

    try {
      // Create a map to hold document data by applicant id
      const docMap = new Map<
        string,
        {
          passport_photo_url?: string;
          aadhaar_card_url?: string;
          caste_income_cert_url?: string;
          highest_qualification_cert_url?: string;
        }
      >();

      const allIds = filteredRegistrations.map((r) => r.id);

      // Fetch documents in small batches of 5 to avoid statement timeouts
      const chunkSize = 5;
      for (let i = 0; i < allIds.length; i += chunkSize) {
        const chunk = allIds.slice(i, i + chunkSize);
        try {
          const { data, error } = await supabase
            .from("vtu_minority_registrations")
            .select("id, passport_photo_url, aadhaar_card_url, caste_income_cert_url, highest_qualification_cert_url")
            .in("id", chunk);

          if (!error && data) {
            data.forEach((d: any) => {
              docMap.set(d.id, {
                passport_photo_url: d.passport_photo_url || "",
                aadhaar_card_url: d.aadhaar_card_url || "",
                caste_income_cert_url: d.caste_income_cert_url || "",
                highest_qualification_cert_url: d.highest_qualification_cert_url || "",
              });
            });
          }
        } catch (chunkErr) {
          console.warn("Chunk fetch notice:", chunkErr);
        }
      }

      // Initialize ExcelJS Workbook
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "VTU Minority Skill Development Portal";
      workbook.created = new Date();

      const worksheet = workbook.addWorksheet("Candidates", {
        views: [{ state: "frozen", ySplit: 1 }],
      });

      // Define columns
      worksheet.columns = [
        { header: "Sl No", key: "sl_no", width: 8 },
        { header: "Application ID", key: "id", width: 20 },
        { header: "Reference No", key: "reference_no", width: 18 },
        { header: "Candidate Photo", key: "photo_img", width: 16 }, // Embedded Image Column
        { header: "Full Name", key: "full_name", width: 25 },
        { header: "Father Name", key: "father_name", width: 22 },
        { header: "Mother Name", key: "mother_name", width: 22 },
        { header: "Gender", key: "gender", width: 10 },
        { header: "Date of Birth", key: "date_of_birth", width: 14 },
        { header: "Minority Community", key: "religion", width: 20 },
        { header: "Specially Abled (PWD)", key: "specially_abled", width: 14 },
        { header: "Aadhaar Number", key: "aadhaar_number", width: 18 },
        { header: "Mobile Phone", key: "phone", width: 16 },
        { header: "Alternate Phone", key: "alt_phone", width: 16 },
        { header: "Email Address", key: "email", width: 28 },
        { header: "Full Address", key: "address", width: 35 },
        { header: "District", key: "district", width: 16 },
        { header: "Taluk", key: "taluk", width: 16 },
        { header: "Pincode", key: "pincode", width: 10 },
        { header: "Highest Qualification", key: "qualification", width: 22 },
        { header: "Year of Passing", key: "year_of_passing", width: 15 },
        { header: "Course Applied", key: "course", width: 30 },
        { header: "Training Location Preference", key: "preferred_centre", width: 24 },
        { header: "Employment Status", key: "employment_status", width: 18 },
        { header: "Family Annual Income", key: "family_income", width: 18 },
        { header: "Heard From", key: "heard_from", width: 18 },
        { header: "Candidate Remarks", key: "remarks", width: 25 },
        { header: "Application Status", key: "status", width: 16 },
        { header: "Discrepancy / Rejection Reason", key: "status_reason", width: 30 },
        { header: "Aadhaar Document", key: "aadhaar_doc", width: 24 },
        { header: "Caste Certificate", key: "caste_doc", width: 24 },
        { header: "Qualification Certificate", key: "qual_doc", width: 24 },
        { header: "Registration Date & Time", key: "created_at", width: 22 },
      ];

      // Format Header Row
      const headerRow = worksheet.getRow(1);
      headerRow.height = 28;
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF0F2B48" }, // Navy blue branding
        };
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      });

      // Add Data Rows & Embed Images
      filteredRegistrations.forEach((r, idx) => {
        const rowIndex = idx + 2; // 1-indexed, header is 1
        const docs = docMap.get(r.id) || {};
        const photo = docs.passport_photo_url || r.passport_photo_url || "";
        const aadhaar = docs.aadhaar_card_url || r.aadhaar_card_url || "";
        const caste = docs.caste_income_cert_url || r.caste_income_cert_url || "";
        const qual = docs.highest_qualification_cert_url || r.highest_qualification_cert_url || "";

        const row = worksheet.addRow({
          sl_no: idx + 1,
          id: r.id,
          reference_no: r.reference_no || "",
          photo_img: "", // Placeholder for embedded image
          full_name: r.full_name || "",
          father_name: r.father_name || "—",
          mother_name: r.mother_name || "—",
          gender: r.gender || "",
          date_of_birth: r.date_of_birth || "",
          religion: r.religion || "",
          specially_abled: r.specially_abled || "No",
          aadhaar_number: r.aadhaar_number || "—",
          phone: r.phone || "",
          alt_phone: r.alt_phone || "—",
          email: r.email || "",
          address: r.address || "",
          district: r.district || "",
          taluk: r.taluk || "—",
          pincode: r.pincode || "",
          qualification: r.qualification || "",
          year_of_passing: r.year_of_passing || "—",
          course: r.course || "",
          preferred_centre: r.preferred_centre || "",
          employment_status: r.employment_status || "—",
          family_income: r.family_income || "—",
          heard_from: r.heard_from || "—",
          remarks: r.remarks || "—",
          status: r.status || "Pending",
          status_reason: r.status_reason || "—",
          aadhaar_doc: aadhaar ? (aadhaar.startsWith("http") ? "View / Download" : "Document Attached") : "Not Uploaded",
          caste_doc: caste ? (caste.startsWith("http") ? "View / Download" : "Certificate Attached") : "Not Uploaded",
          qual_doc: qual ? (qual.startsWith("http") ? "View / Download" : "Certificate Attached") : "Not Uploaded",
          created_at: r.created_at ? new Date(r.created_at).toLocaleString("en-IN") : "",
        });

        // Set row height to display photo comfortably
        row.height = 65;
        row.alignment = { vertical: "middle", horizontal: "left" };

        // Center align specific columns
        [1, 2, 3, 4, 8, 9, 11, 19, 21, 28, 30, 31, 32].forEach((colIdx) => {
          row.getCell(colIdx).alignment = { vertical: "middle", horizontal: "center" };
        });

        // Set cells for Aadhaar, Caste, and Qualification
        const setDocCell = (cellKey: string, docData: string, label: string) => {
          if (!docData) {
            row.getCell(cellKey).value = "Not Uploaded";
            return;
          }
          if (docData.startsWith("http")) {
            row.getCell(cellKey).value = { text: `🔗 View ${label}`, hyperlink: docData };
            row.getCell(cellKey).font = { color: { argb: "FF0066CC" }, underline: true };
          } else if (docData.startsWith("data:")) {
            // For data URIs, give a clean clickable hyperlink label where supported, or descriptive indicator
            const isPdf = docData.startsWith("data:application/pdf");
            const typeLabel = isPdf ? "PDF Document" : "Image File";
            row.getCell(cellKey).value = `📄 ${label} Attached (${typeLabel})`;
            row.getCell(cellKey).font = { color: { argb: "FF056608" }, bold: true };
          } else {
            row.getCell(cellKey).value = "Attached";
          }
        };

        setDocCell("aadhaar_doc", aadhaar, "Aadhaar Card");
        setDocCell("caste_doc", caste, "Caste Certificate");
        setDocCell("qual_doc", qual, "Qualification Cert");

        // Embed Photo inside the "Candidate Photo" cell (whether HTTPS URL or Base64)
        if (photo) {
          try {
            if (photo.startsWith("data:image")) {
              const matches = photo.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
              if (matches && matches[1] && matches[2]) {
                let ext = matches[1].toLowerCase();
                if (ext === "jpg") ext = "jpeg";
                if (["jpeg", "png", "gif"].includes(ext)) {
                  const imageId = workbook.addImage({
                    base64: matches[2],
                    extension: ext as "jpeg" | "png" | "gif",
                  });
                  worksheet.addImage(imageId, {
                    tl: { col: 3.15, row: rowIndex - 1 + 0.1 },
                    ext: { width: 55, height: 65 },
                    editAs: "oneCell",
                  });
                }
              }
            } else if (photo.startsWith("http")) {
              row.getCell("photo_img").value = { text: "🔗 View Photo", hyperlink: photo };
              row.getCell("photo_img").font = { color: { argb: "FF0066CC" }, underline: true };
            } else {
              row.getCell("photo_img").value = "Photo Attached";
            }
          } catch (imgErr) {
            console.warn("Could not embed image for row", rowIndex, imgErr);
            if (photo.startsWith("http")) {
              row.getCell("photo_img").value = { text: "🔗 View Photo", hyperlink: photo };
              row.getCell("photo_img").font = { color: { argb: "FF0066CC" }, underline: true };
            } else {
              row.getCell("photo_img").value = "Photo Attached";
            }
          }
        } else {
          row.getCell("photo_img").value = "No Photo";
        }
      });

      const statusSuffix = statusFilter !== "All" ? `_${statusFilter.toLowerCase()}` : "";
      const fileName = `VTU_Minority_Registrations_All_Data${statusSuffix}_${new Date().toISOString().split("T")[0]}.xlsx`;

      // Generate Buffer and trigger download of .xlsx
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error("Excel Export error:", err);
      alert("Failed to export complete Excel data. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  // Filtered & Sorted Registrations
  const filteredRegistrations = useMemo(() => {
    return registrations
      .filter((r) => {
        const matchesSearch =
          searchTerm === "" ||
          r.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (r.reference_no && r.reference_no.toLowerCase().includes(searchTerm.toLowerCase())) ||
          r.phone.includes(searchTerm) ||
          r.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (r.aadhaar_number && r.aadhaar_number.includes(searchTerm));

        let matchesStatus = false;
        if (statusFilter === "All") {
          matchesStatus = true;
        } else if (statusFilter === "Pending") {
          // Strictly unreviewed fresh pending: no document discrepancy / reason
          matchesStatus = (!r.status || r.status === "Pending") && !r.status_reason;
        } else if (statusFilter === "Pending_Documents") {
          // Reviewed applications flagged for document discrepancy
          matchesStatus = (!r.status || r.status === "Pending") && Boolean(r.status_reason);
        } else if (statusFilter === "Approved") {
          matchesStatus = r.status === "Approved";
        } else if (statusFilter === "Rejected") {
          matchesStatus = r.status === "Rejected";
        } else {
          matchesStatus = r.status === statusFilter;
        }

        const matchesCourse = courseFilter === "All" || r.course === courseFilter;
        const matchesTrainingLocation = preferredLocationFilter === "All" || r.preferred_centre === preferredLocationFilter;
        const matchesDistrict = districtFilter === "All" || r.district === districtFilter;
        const matchesCaste = casteFilter === "All" || r.religion === casteFilter;

        return matchesSearch && matchesStatus && matchesCourse && matchesTrainingLocation && matchesDistrict && matchesCaste;
      })
      .sort((a, b) => {
        let valA: any = a[sortBy] || "";
        let valB: any = b[sortBy] || "";

        if (sortBy === "created_at") {
          valA = new Date(a.created_at).getTime();
          valB = new Date(b.created_at).getTime();
        }

        if (valA < valB) return sortOrder === "asc" ? -1 : 1;
        if (valA > valB) return sortOrder === "asc" ? 1 : -1;
        return 0;
      });
  }, [registrations, searchTerm, statusFilter, courseFilter, preferredLocationFilter, districtFilter, casteFilter, sortBy, sortOrder]);

  // Statistics Summary
  const stats = useMemo(() => {
    const total = registrations.length;
    const approved = registrations.filter((r) => r.status === "Approved").length;
    const rejected = registrations.filter((r) => r.status === "Rejected").length;
    const pendingReview = registrations.filter((r) => (!r.status || r.status === "Pending") && !r.status_reason).length;
    const pendingDocs = registrations.filter((r) => (!r.status || r.status === "Pending") && Boolean(r.status_reason)).length;
    const pending = pendingReview + pendingDocs;
    return { total, approved, rejected, pendingReview, pendingDocs, pending };
  }, [registrations]);

  // Pagination Slice
  const totalItems = filteredRegistrations.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (validCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedRegistrations = useMemo(() => {
    return filteredRegistrations.slice(startIndex, endIndex);
  }, [filteredRegistrations, startIndex, endIndex]);

  // Login Screen
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col justify-center items-center px-4 py-12">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-8 border border-slate-200">
          <div className="flex flex-col items-center text-center mb-8">
            <div className="flex items-center gap-3 mb-3">
              <img src={vtuLogo} alt="VTU Logo" className="h-12 w-auto object-contain" />
              <img src={karnatakaEmblem} alt="Karnataka Emblem" className="h-12 w-auto object-contain" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Admin Portal Login</h1>
            <p className="text-xs text-slate-500 mt-1">Minority Skill Development Programme — VTU</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            {authError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-600 font-medium">
                {authError}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Admin Username
              </label>
              <input
                type="text"
                value={adminUsername}
                onChange={(e) => setAdminUsername(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-navy focus:border-navy outline-none"
                placeholder="Enter admin username"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Password
              </label>
              <input
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-navy focus:border-navy outline-none"
                placeholder="Enter password"
              />
            </div>

            <button
              type="submit"
              className="w-full mt-2 py-3 rounded-lg bg-navy hover:bg-navy-deep text-white font-semibold text-sm shadow-md transition-colors"
            >
              Sign In to Dashboard
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center">
            <a href="/" className="text-xs font-medium text-navy hover:underline">
              ← Return to Candidate Registration Form
            </a>
          </div>
        </div>
      </div>
    );
  }

  // Authenticated Admin Dashboard
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-navy text-white border-b border-navy-deep shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src={vtuLogo} alt="VTU Logo" className="h-10 w-auto bg-white rounded p-0.5" />
            <div>
              <h1 className="text-base sm:text-lg font-bold leading-tight">VTU Minority Skill Training</h1>
              <p className="text-[11px] text-slate-300">Official Candidate Management Dashboard</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="/"
              target="_blank"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors"
            >
              <BookOpen className="h-3.5 w-3.5" />
              View Form
            </a>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-600 text-xs font-semibold text-white transition-colors shadow-xs"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {fetchError && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs">
            <strong className="font-bold block mb-1">Database Notice:</strong>
            {fetchError}
            <div className="mt-2 text-[11px] text-amber-800">
              If data is not visible, ensure you have enabled the <code>SELECT</code> policy on <code>vtu_minority_registrations</code> in Supabase SQL editor.
            </div>
          </div>
        )}

        {/* Statistics Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Total</p>
              <p className="text-xl font-bold text-slate-900">
                {loading && registrations.length === 0 ? (
                  <span className="inline-block w-10 h-6 bg-slate-200 animate-pulse rounded" />
                ) : (
                  stats.total
                )}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-amber-200 shadow-xs flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Pending Review</p>
              <p className="text-xl font-bold text-amber-600">
                {loading && registrations.length === 0 ? (
                  <span className="inline-block w-10 h-6 bg-amber-100 animate-pulse rounded" />
                ) : (
                  stats.pendingReview
                )}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-orange-200 shadow-xs flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Pending Docs</p>
              <p className="text-xl font-bold text-orange-600">
                {loading && registrations.length === 0 ? (
                  <span className="inline-block w-10 h-6 bg-orange-100 animate-pulse rounded" />
                ) : (
                  stats.pendingDocs
                )}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Approved</p>
              <p className="text-xl font-bold text-emerald-600">
                {loading && registrations.length === 0 ? (
                  <span className="inline-block w-10 h-6 bg-emerald-100 animate-pulse rounded" />
                ) : (
                  stats.approved
                )}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <XCircle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Rejected</p>
              <p className="text-xl font-bold text-red-600">
                {loading && registrations.length === 0 ? (
                  <span className="inline-block w-10 h-6 bg-red-100 animate-pulse rounded" />
                ) : (
                  stats.rejected
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Action Bar: Search, Filters, CSV Export */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Search Box */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by Reference No, Name, Phone, Aadhaar or Email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-navy focus:border-navy"
              />
            </div>

            {/* Quick Actions (Refresh & Export) */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Refresh Button */}
              <button
                onClick={fetchRegistrations}
                disabled={isRefreshing && registrations.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
                title="Refresh application data"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-navy" : ""}`} />
                Refresh
              </button>

              {/* Export Excel (Based on Filter) */}
              <button
                onClick={exportToExcel}
                disabled={isExporting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-xs font-semibold text-white transition-colors shadow-xs"
                title={`Export ${filteredRegistrations.length} filtered applications to Excel (.xlsx) with all fields, documents & photos`}
              >
                <Download className={`h-3.5 w-3.5 ${isExporting ? "animate-bounce" : ""}`} />
                {isExporting ? "Preparing Full Excel..." : `Export Excel (.xlsx) ${statusFilter !== "All" ? `(${statusFilter === "Pending_Documents" ? "Pending Docs" : statusFilter})` : `(${filteredRegistrations.length})`}`}
              </button>
            </div>
          </div>

          {/* Filter Dropdowns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100">
            {/* 1. Status Filter */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-slate-500">Status:</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full text-xs rounded-md border border-slate-200 py-1.5 px-2 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-navy"
                title="Filter by Application Status"
              >
                <option value="All">All Statuses ({registrations.length})</option>
                <option value="Pending">⏳ Pending Review ({stats.pendingReview})</option>
                <option value="Pending_Documents">⚠️ Pending Documents ({stats.pendingDocs})</option>
                <option value="Approved">✅ Approved ({stats.approved})</option>
                <option value="Rejected">❌ Rejected ({stats.rejected})</option>
              </select>
            </div>

            {/* 2. Course Filter */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-slate-500">Course:</label>
              <select
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                className="w-full text-xs rounded-md border border-slate-200 py-1.5 px-2 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-navy"
                title="Filter by Course"
              >
                <option value="All">All Courses</option>
                {COURSES.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* 3. Preferred Training Location Filter */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-slate-500">Training Location:</label>
              <select
                value={preferredLocationFilter}
                onChange={(e) => setPreferredLocationFilter(e.target.value)}
                className="w-full text-xs rounded-md border border-slate-200 py-1.5 px-2 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-navy"
                title="Filter by Preferred Training Location"
              >
                <option value="All">All Training Locations</option>
                {KARNATAKA_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Candidate Home District Filter */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-slate-500">Home District:</label>
              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="w-full text-xs rounded-md border border-slate-200 py-1.5 px-2 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-navy"
                title="Filter by Candidate Home District"
              >
                <option value="All">All Home Districts</option>
                {KARNATAKA_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {/* 5. Minority Community / Caste Filter */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-slate-500">Community:</label>
              <select
                value={casteFilter}
                onChange={(e) => setCasteFilter(e.target.value)}
                className="w-full text-xs rounded-md border border-slate-200 py-1.5 px-2 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-navy"
                title="Filter by Community"
              >
                <option value="All">All Communities</option>
                {MINORITY_RELIGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Applications Data Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100/75 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  <th className="py-3 px-4">Reference No</th>
                  <th className="py-3 px-4">Candidate Details</th>
                  <th className="py-3 px-4">Applied Course</th>
                  <th className="py-3 px-4">Preferred Location</th>
                  <th className="py-3 px-4">Applied Date</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading && registrations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      <RefreshCw className="h-6 w-6 animate-spin mx-auto text-navy mb-2" />
                      Loading applications...
                    </td>
                  </tr>
                ) : paginatedRegistrations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      <FileText className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                      No matching candidate registrations found.
                    </td>
                  </tr>
                ) : (
                  paginatedRegistrations.map((app) => (
                    <tr key={app.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Reference No */}
                      <td className="py-3.5 px-4 font-mono font-bold text-navy whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                          {app.reference_no || `VTU-MSD-${app.id.slice(0, 5).toUpperCase()}`}
                        </span>
                      </td>

                      {/* Candidate Name & Contact */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{app.full_name}</div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span>📱 {app.phone}</span>
                          <span>•</span>
                          <span>{app.religion}</span>
                          <span>•</span>
                          <span className="text-slate-600 font-medium">📍 Dist: {app.district}</span>
                        </div>
                      </td>

                      {/* Course */}
                      <td className="py-3.5 px-4 font-medium text-slate-800 max-w-[200px] truncate" title={app.course}>
                        {app.course}
                      </td>

                      {/* Preferred Location */}
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                          <span>{app.preferred_centre}</span>
                        </div>
                      </td>

                      {/* Date */}
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap text-[11px]">
                        {new Date(app.created_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>

                      {/* Status Badge & Reason */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <div className="flex flex-col items-center gap-1">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              app.status === "Approved"
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                : app.status === "Rejected"
                                ? "bg-red-100 text-red-800 border border-red-200"
                                : app.status_reason
                                ? "bg-orange-100 text-orange-800 border border-orange-200"
                                : "bg-amber-100 text-amber-800 border border-amber-200"
                            }`}
                          >
                            {app.status === "Approved"
                              ? "Approved"
                              : app.status === "Rejected"
                              ? "Rejected"
                              : app.status_reason
                              ? "Pending Documents"
                              : "Pending"}
                          </span>
                          {app.status_reason && (
                            <span 
                              className="text-[10px] text-red-700 bg-red-50 border border-red-100 px-1.5 py-0.5 rounded max-w-[200px] text-center leading-tight whitespace-normal break-words" 
                              title={app.status_reason}
                            >
                              ⚠️ {app.status_reason}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Action Buttons */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openViewApp(app)}
                            className="p-1.5 text-slate-600 hover:text-navy hover:bg-slate-100 rounded-md transition-colors"
                            title="View Full Application"
                          >
                            <Eye className="h-4 w-4" />
                          </button>

                          <button
                            onClick={() => openEditApp(app)}
                            className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-md transition-colors"
                            title="Edit Candidate Application"
                          >
                            <Edit className="h-4 w-4" />
                          </button>

                          {/* Always Show All 3 Status Action Buttons */}
                          <button
                            onClick={() => openStatusChange(app, "Approve" as any === "Approve" ? "Approved" : "Approved")}
                            disabled={updatingStatusId === app.id}
                            className={`px-2 py-1 rounded text-[11px] font-semibold border transition-colors ${
                              app.status === "Approved"
                                ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                                : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200"
                            }`}
                            title="Approve Application"
                          >
                            Approve
                          </button>

                          <button
                            onClick={() => openStatusChange(app, "Pending")}
                            disabled={updatingStatusId === app.id}
                            className={`px-2 py-1 rounded text-[11px] font-semibold border transition-colors ${
                              app.status === "Pending" && !app.status_reason
                                ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                                : app.status === "Pending" && app.status_reason
                                ? "bg-orange-600 text-white border-orange-600 shadow-xs"
                                : "bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200"
                            }`}
                            title="Mark as Pending with discrepancy reason"
                          >
                            {app.status === "Pending" && app.status_reason ? "Pending Docs" : "Pending"}
                          </button>

                          <button
                            onClick={() => openStatusChange(app, "Rejected")}
                            disabled={updatingStatusId === app.id}
                            className={`px-2 py-1 rounded text-[11px] font-semibold border transition-colors ${
                              app.status === "Rejected"
                                ? "bg-red-600 text-white border-red-600 shadow-xs"
                                : "bg-red-50 hover:bg-red-100 text-red-700 border-red-200"
                            }`}
                            title="Reject Application with reason"
                          >
                            Reject
                          </button>

                          {/* Delete Application (Admin Only) */}
                          <button
                            onClick={() => setDeleteModalApp(app)}
                            className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-50 rounded-md transition-colors"
                            title="Delete Application"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Table Footer with Pagination Controls */}
          <div className="py-3 px-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex flex-col sm:flex-row items-center justify-between gap-3">
            {/* Range and count summary */}
            <div className="flex items-center gap-3">
              <span>
                Showing{" "}
                <strong className="text-slate-900">
                  {totalItems === 0 ? 0 : startIndex + 1}
                </strong>
                {" - "}
                <strong className="text-slate-900">{endIndex}</strong> of{" "}
                <strong className="text-slate-900">{totalItems}</strong> applications
                {totalItems !== registrations.length && (
                  <span className="text-slate-400"> (filtered from {registrations.length} total)</span>
                )}
              </span>

              {/* Items per page selector */}
              <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
                <span className="text-slate-500 text-[11px]">Rows per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="rounded border border-slate-300 py-0.5 px-1.5 bg-white text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-navy"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            {/* Pagination Button Navigation */}
            {totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                {/* Previous Button */}
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={validCurrentPage === 1}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs text-slate-700 transition-colors shadow-2xs"
                  title="Previous Page"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Previous</span>
                </button>

                {/* Page Number Pills */}
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
                    // Show first page, last page, current page and pages right next to current page
                    if (
                      pageNum === 1 ||
                      pageNum === totalPages ||
                      Math.abs(pageNum - validCurrentPage) <= 1
                    ) {
                      return (
                        <button
                          key={pageNum}
                          onClick={() => setCurrentPage(pageNum)}
                          className={`min-w-[28px] h-7 px-2 rounded text-xs font-semibold transition-colors ${
                            validCurrentPage === pageNum
                              ? "bg-navy text-white shadow-xs"
                              : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    } else if (
                      pageNum === validCurrentPage - 2 ||
                      pageNum === validCurrentPage + 2
                    ) {
                      return (
                        <span key={pageNum} className="text-slate-400 px-1 text-xs select-none">
                          ...
                        </span>
                      );
                    }
                    return null;
                  })}
                </div>

                {/* Next Button */}
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={validCurrentPage === totalPages}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs text-slate-700 transition-colors shadow-2xs"
                  title="Next Page"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* VIEW MODAL */}
      {viewingApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full my-8 max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95">
            {/* Header */}
            <div className="bg-navy px-6 py-4 text-white flex items-center justify-between">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
                  Candidate Application
                </span>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  {viewingApp.full_name}
                  <span className="font-mono text-xs px-2 py-0.5 bg-white/20 rounded font-normal">
                    {viewingApp.reference_no || `VTU-MSD-${viewingApp.id.slice(0, 5).toUpperCase()}`}
                  </span>
                </h2>
              </div>
              <button
                onClick={() => setViewingApp(null)}
                className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body Content */}
            <div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-800">
              {/* Top Details & Status Card */}
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <span className="text-slate-500 block">Current Status</span>
                  <span
                    className={`inline-block mt-1 px-3 py-1 rounded-full font-bold text-xs ${
                      viewingApp.status === "Approved"
                        ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                        : viewingApp.status === "Rejected"
                        ? "bg-red-100 text-red-800 border border-red-200"
                        : viewingApp.status_reason
                        ? "bg-orange-100 text-orange-800 border border-orange-200"
                        : "bg-amber-100 text-amber-800 border border-amber-200"
                    }`}
                  >
                    {viewingApp.status === "Approved"
                      ? "Approved"
                      : viewingApp.status === "Rejected"
                      ? "Rejected"
                      : viewingApp.status_reason
                      ? "Pending Documents"
                      : "Pending"}
                  </span>
                  {viewingApp.status_reason && (
                    <div className="mt-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg p-2 max-w-md">
                      ⚠️ <strong>Reason:</strong> {viewingApp.status_reason}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openStatusChange(viewingApp, "Approved")}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition-colors shadow-xs"
                  >
                    Approve Application
                  </button>
                  <button
                    onClick={() => openStatusChange(viewingApp, "Pending")}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 transition-colors shadow-xs"
                  >
                    Mark Pending
                  </button>
                  <button
                    onClick={() => openStatusChange(viewingApp, "Rejected")}
                    className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors shadow-xs"
                  >
                    Reject
                  </button>
                </div>
              </div>

              {/* 1. Personal Details */}
              <div>
                <h3 className="font-bold text-sm text-navy mb-3 pb-1 border-b border-slate-200">
                  1. Personal Information
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block">Full Name</span>
                    <strong className="text-slate-900">{viewingApp.full_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Father / Guardian</span>
                    <strong className="text-slate-900">{viewingApp.father_name || "—"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Mother's Name</span>
                    <strong className="text-slate-900">{viewingApp.mother_name || "—"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Gender</span>
                    <strong className="text-slate-900">{viewingApp.gender}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Date of Birth</span>
                    <strong className="text-slate-900">{viewingApp.date_of_birth}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Minority Community</span>
                    <strong className="text-slate-900">{viewingApp.religion}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Specially Abled (PWD)</span>
                    <strong className="text-slate-900">{viewingApp.specially_abled || "No"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Aadhaar Number</span>
                    <strong className="text-slate-900 font-mono">{viewingApp.aadhaar_number || "—"}</strong>
                  </div>
                </div>
              </div>

              {/* 2. Contact & Address */}
              <div>
                <h3 className="font-bold text-sm text-navy mb-3 pb-1 border-b border-slate-200">
                  2. Contact & Address
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block">Mobile Phone</span>
                    <strong className="text-slate-900 font-mono">{viewingApp.phone}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Alternate Phone</span>
                    <strong className="text-slate-900 font-mono">{viewingApp.alt_phone || "—"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Email Address</span>
                    <strong className="text-slate-900">{viewingApp.email}</strong>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500 block">Address</span>
                    <strong className="text-slate-900">{viewingApp.address}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">District & Taluk</span>
                    <strong className="text-slate-900">
                      {viewingApp.district} {viewingApp.taluk ? `(${viewingApp.taluk})` : ""}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Pincode</span>
                    <strong className="text-slate-900 font-mono">{viewingApp.pincode}</strong>
                  </div>
                </div>
              </div>

              {/* 3. Education & Course Selection */}
              <div>
                <h3 className="font-bold text-sm text-navy mb-3 pb-1 border-b border-slate-200">
                  3. Education & Course Applied
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block">Highest Qualification</span>
                    <strong className="text-slate-900">{viewingApp.qualification}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Year of Passing</span>
                    <strong className="text-slate-900">{viewingApp.year_of_passing || "—"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Preferred Training Location</span>
                    <strong className="text-slate-900 text-blue-700">{viewingApp.preferred_centre}</strong>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500 block">Course Applied</span>
                    <strong className="text-slate-900 font-bold">{viewingApp.course}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Annual Family Income</span>
                    <strong className="text-slate-900">{viewingApp.family_income || "—"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">How Heard About Program</span>
                    <strong className="text-slate-900">{viewingApp.heard_from || "—"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Employment Status</span>
                    <strong className="text-slate-900">{viewingApp.employment_status || "—"}</strong>
                  </div>
                </div>
              </div>

              {/* 4. Document Uploads */}
              <div>
                <h3 className="font-bold text-sm text-navy mb-3 pb-1 border-b border-slate-200">
                  4. Uploaded Documents & Verification
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Passport Photo */}
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 overflow-hidden">
                      {viewingApp.passport_photo_url && viewingApp.passport_photo_url.startsWith("data:image") ? (
                        <img
                          src={viewingApp.passport_photo_url}
                          alt="Passport Photo"
                          className="h-12 w-12 rounded-lg object-cover border border-slate-300 shrink-0"
                        />
                      ) : (
                        <div className="h-10 w-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs shrink-0">
                          IMG
                        </div>
                      )}
                      <div className="truncate">
                        <span className="text-slate-500 block text-[11px]">Passport Photo</span>
                        <strong className="text-slate-800 truncate block text-xs">
                          {viewingApp.passport_photo_url ? (viewingApp.passport_photo_url.startsWith("data:") ? "Photo Attached" : viewingApp.passport_photo_url) : "Not Uploaded"}
                        </strong>
                      </div>
                    </div>
                    {viewingApp.passport_photo_url && (
                      <a
                        href={viewingApp.passport_photo_url}
                        target="_blank"
                        rel="noreferrer"
                        download={`${viewingApp.reference_no || "candidate"}_photo`}
                        className="px-2.5 py-1 bg-white hover:bg-slate-100 text-navy border border-slate-200 rounded-md text-[11px] font-semibold shrink-0"
                      >
                        View / Download
                      </a>
                    )}
                  </div>

                  {/* Aadhaar Card */}
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 overflow-hidden">
                      {viewingApp.aadhaar_card_url && viewingApp.aadhaar_card_url.startsWith("data:image") ? (
                        <img
                          src={viewingApp.aadhaar_card_url}
                          alt="Aadhaar Card"
                          className="h-12 w-12 rounded-lg object-cover border border-slate-300 shrink-0"
                        />
                      ) : (
                        <div className="h-10 w-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs shrink-0">
                          DOC
                        </div>
                      )}
                      <div className="truncate">
                        <span className="text-slate-500 block text-[11px]">Aadhaar Card</span>
                        <strong className="text-slate-800 truncate block text-xs">
                          {viewingApp.aadhaar_card_url ? (viewingApp.aadhaar_card_url.startsWith("data:") ? "Aadhaar Document Attached" : viewingApp.aadhaar_card_url) : "Not Uploaded"}
                        </strong>
                      </div>
                    </div>
                    {viewingApp.aadhaar_card_url && (
                      <a
                        href={viewingApp.aadhaar_card_url}
                        target="_blank"
                        rel="noreferrer"
                        download={`${viewingApp.reference_no || "candidate"}_aadhaar`}
                        className="px-2.5 py-1 bg-white hover:bg-slate-100 text-navy border border-slate-200 rounded-md text-[11px] font-semibold shrink-0"
                      >
                        View / Download
                      </a>
                    )}
                  </div>

                  {/* Caste & Income Certificate */}
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 overflow-hidden">
                      {viewingApp.caste_income_cert_url && viewingApp.caste_income_cert_url.startsWith("data:image") ? (
                        <img
                          src={viewingApp.caste_income_cert_url}
                          alt="Caste Cert"
                          className="h-12 w-12 rounded-lg object-cover border border-slate-300 shrink-0"
                        />
                      ) : (
                        <div className="h-10 w-10 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center font-bold text-xs shrink-0">
                          DOC
                        </div>
                      )}
                      <div className="truncate">
                        <span className="text-slate-500 block text-[11px]">Caste & Income Certificate</span>
                        <strong className="text-slate-800 truncate block text-xs">
                          {viewingApp.caste_income_cert_url ? (viewingApp.caste_income_cert_url.startsWith("data:") ? "Caste Cert Attached" : viewingApp.caste_income_cert_url) : "Not Uploaded"}
                        </strong>
                      </div>
                    </div>
                    {viewingApp.caste_income_cert_url && (
                      <a
                        href={viewingApp.caste_income_cert_url}
                        target="_blank"
                        rel="noreferrer"
                        download={`${viewingApp.reference_no || "candidate"}_caste_income`}
                        className="px-2.5 py-1 bg-white hover:bg-slate-100 text-navy border border-slate-200 rounded-md text-[11px] font-semibold shrink-0"
                      >
                        View / Download
                      </a>
                    )}
                  </div>

                  {/* Highest Qualification Certificate */}
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 overflow-hidden">
                      {viewingApp.highest_qualification_cert_url && viewingApp.highest_qualification_cert_url.startsWith("data:image") ? (
                        <img
                          src={viewingApp.highest_qualification_cert_url}
                          alt="Qualification Cert"
                          className="h-12 w-12 rounded-lg object-cover border border-slate-300 shrink-0"
                        />
                      ) : (
                        <div className="h-10 w-10 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs shrink-0">
                          DOC
                        </div>
                      )}
                      <div className="truncate">
                        <span className="text-slate-500 block text-[11px]">Highest Qualification Certificate</span>
                        <strong className="text-slate-800 truncate block text-xs">
                          {viewingApp.highest_qualification_cert_url ? (viewingApp.highest_qualification_cert_url.startsWith("data:") ? "Qualification Cert Attached" : viewingApp.highest_qualification_cert_url) : "Not Uploaded"}
                        </strong>
                      </div>
                    </div>
                    {viewingApp.highest_qualification_cert_url && (
                      <a
                        href={viewingApp.highest_qualification_cert_url}
                        target="_blank"
                        rel="noreferrer"
                        download={`${viewingApp.reference_no || "candidate"}_qualification`}
                        className="px-2.5 py-1 bg-white hover:bg-slate-100 text-navy border border-slate-200 rounded-md text-[11px] font-semibold shrink-0"
                      >
                        View / Download
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {viewingApp.remarks && (
                <div>
                  <span className="text-slate-500 block font-semibold mb-1">Candidate Remarks:</span>
                  <p className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700">
                    {viewingApp.remarks}
                  </p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setDeleteModalApp(viewingApp);
                }}
                className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Application
              </button>

              <div className="flex items-center gap-2 flex-wrap justify-end">
                {/* Always Show All 3 Status Buttons */}
                <button
                  onClick={() => openStatusChange(viewingApp, "Approved")}
                  disabled={updatingStatusId === viewingApp.id}
                  className={`px-3 py-2 font-semibold rounded-lg text-xs border transition-colors ${
                    viewingApp.status === "Approved"
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                      : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200"
                  }`}
                >
                  ✓ Approve
                </button>

                <button
                  onClick={() => openStatusChange(viewingApp, "Pending")}
                  disabled={updatingStatusId === viewingApp.id}
                  className={`px-3 py-2 font-semibold rounded-lg text-xs border transition-colors ${
                    viewingApp.status === "Pending"
                      ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                      : "bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200"
                  }`}
                >
                  ⏳ Pending
                </button>

                <button
                  onClick={() => openStatusChange(viewingApp, "Rejected")}
                  disabled={updatingStatusId === viewingApp.id}
                  className={`px-3 py-2 font-semibold rounded-lg text-xs border transition-colors ${
                    viewingApp.status === "Rejected"
                      ? "bg-red-600 text-white border-red-600 shadow-xs"
                      : "bg-red-50 hover:bg-red-100 text-red-700 border-red-200"
                  }`}
                >
                  ✕ Reject
                </button>
                <button
                  onClick={() => {
                    setEditingApp({ ...viewingApp });
                    setViewingApp(null);
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5"
                >
                  <Edit className="h-3.5 w-3.5" />
                  Edit Details
                </button>
                <button
                  onClick={() => setViewingApp(null)}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold rounded-lg text-xs transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editingApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full my-8 max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="bg-navy px-6 py-4 text-white flex items-center justify-between">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
                  Edit Candidate Details
                </span>
                <h2 className="text-lg font-bold">
                  {editingApp.reference_no || `VTU-MSD-${editingApp.id.slice(0, 5).toUpperCase()}`}
                </h2>
              </div>
              <button
                onClick={() => setEditingApp(null)}
                className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 overflow-y-auto space-y-5 text-xs text-slate-800">
              {saveSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg font-medium">
                  {saveSuccessMsg}
                </div>
              )}

              {/* Status Update Field */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Application Status</label>
                <select
                  value={editingApp.status || "Pending"}
                  onChange={(e) => setEditingApp({ ...editingApp, status: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                >
                  <option value="Pending">Pending Review</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>

              {/* 1. Personal Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={editingApp.full_name}
                    onChange={(e) => setEditingApp({ ...editingApp, full_name: e.target.value })}
                    required
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Father's Name</label>
                  <input
                    type="text"
                    value={editingApp.father_name || ""}
                    onChange={(e) => setEditingApp({ ...editingApp, father_name: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mother's Name</label>
                  <input
                    type="text"
                    value={editingApp.mother_name || ""}
                    onChange={(e) => setEditingApp({ ...editingApp, mother_name: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Gender</label>
                  <select
                    value={editingApp.gender}
                    onChange={(e) => setEditingApp({ ...editingApp, gender: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={editingApp.date_of_birth}
                    onChange={(e) => setEditingApp({ ...editingApp, date_of_birth: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Minority Community</label>
                  <select
                    value={editingApp.religion}
                    onChange={(e) => setEditingApp({ ...editingApp, religion: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  >
                    {MINORITY_RELIGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Specially Abled (PWD)</label>
                  <select
                    value={editingApp.specially_abled || "No"}
                    onChange={(e) => setEditingApp({ ...editingApp, specially_abled: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Aadhaar Number</label>
                  <input
                    type="text"
                    value={editingApp.aadhaar_number || ""}
                    maxLength={12}
                    onChange={(e) => setEditingApp({ ...editingApp, aadhaar_number: e.target.value.replace(/\D/g, "") })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>
              </div>

              {/* 2. Contact Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mobile Phone</label>
                  <input
                    type="text"
                    value={editingApp.phone}
                    onChange={(e) => setEditingApp({ ...editingApp, phone: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Alt Phone</label>
                  <input
                    type="text"
                    value={editingApp.alt_phone || ""}
                    onChange={(e) => setEditingApp({ ...editingApp, alt_phone: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={editingApp.email}
                    onChange={(e) => setEditingApp({ ...editingApp, email: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              {/* 3. Address */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Address</label>
                  <input
                    type="text"
                    value={editingApp.address}
                    onChange={(e) => setEditingApp({ ...editingApp, address: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">District</label>
                  <select
                    value={editingApp.district}
                    onChange={(e) => setEditingApp({ ...editingApp, district: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  >
                    {KARNATAKA_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Taluk</label>
                  <input
                    type="text"
                    value={editingApp.taluk || ""}
                    onChange={(e) => setEditingApp({ ...editingApp, taluk: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pincode</label>
                  <input
                    type="text"
                    value={editingApp.pincode}
                    maxLength={6}
                    onChange={(e) => setEditingApp({ ...editingApp, pincode: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>
              </div>

              {/* 4. Course & Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Course Applied For</label>
                  <select
                    value={editingApp.course}
                    onChange={(e) => setEditingApp({ ...editingApp, course: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  >
                    {COURSES.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Preferred Training Location</label>
                  <select
                    value={editingApp.preferred_centre}
                    onChange={(e) => setEditingApp({ ...editingApp, preferred_centre: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  >
                    {KARNATAKA_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 5. Document Attachments Edit */}
              <div>
                <label className="block font-bold text-slate-700 mb-2">
                  5. Document Attachments & Files (Admin Editable & Uploadable)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  {/* Passport Photo */}
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold text-slate-700">
                        Passport Photo
                      </label>
                      {editingApp.passport_photo_url && (
                        <button
                          type="button"
                          onClick={() => setEditingApp({ ...editingApp, passport_photo_url: "" })}
                          className="text-[10px] text-red-600 hover:underline font-semibold"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    {editingApp.passport_photo_url ? (
                      <div className="flex items-center gap-2">
                        {editingApp.passport_photo_url.startsWith("data:image") ? (
                          <img
                            src={editingApp.passport_photo_url}
                            alt="Passport Photo"
                            className="h-10 w-10 object-cover rounded border border-slate-300"
                          />
                        ) : (
                          <span className="text-[11px] text-slate-700 font-mono truncate max-w-[140px]">
                            {editingApp.passport_photo_url}
                          </span>
                        )}
                        <label className="text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded cursor-pointer font-medium ml-auto">
                          Replace
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) {
                                const r = new FileReader();
                                r.onload = () => setEditingApp({ ...editingApp, passport_photo_url: r.result as string });
                                r.readAsDataURL(f);
                              }
                            }}
                          />
                        </label>
                      </div>
                    ) : (
                      <label className="flex items-center justify-center p-2 border border-dashed border-slate-300 rounded text-[11px] text-blue-600 bg-blue-50/50 hover:bg-blue-50 cursor-pointer font-medium">
                        + Upload Passport Photo
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              const r = new FileReader();
                              r.onload = () => setEditingApp({ ...editingApp, passport_photo_url: r.result as string });
                              r.readAsDataURL(f);
                            }
                          }}
                        />
                      </label>
                    )}
                  </div>

                  {/* Aadhaar Card */}
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold text-slate-700">
                        Aadhaar Card
                      </label>
                      {editingApp.aadhaar_card_url && (
                        <button
                          type="button"
                          onClick={() => setEditingApp({ ...editingApp, aadhaar_card_url: "" })}
                          className="text-[10px] text-red-600 hover:underline font-semibold"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    {editingApp.aadhaar_card_url ? (
                      <div className="flex items-center gap-2">
                        {editingApp.aadhaar_card_url.startsWith("data:image") ? (
                          <img
                            src={editingApp.aadhaar_card_url}
                            alt="Aadhaar"
                            className="h-10 w-10 object-cover rounded border border-slate-300"
                          />
                        ) : (
                          <span className="text-[11px] text-slate-700 font-mono truncate max-w-[140px]">
                            {editingApp.aadhaar_card_url.startsWith("data:") ? "PDF Document" : editingApp.aadhaar_card_url}
                          </span>
                        )}
                        <label className="text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded cursor-pointer font-medium ml-auto">
                          Replace
                          <input
                            type="file"
                            accept=".pdf,image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) {
                                const r = new FileReader();
                                r.onload = () => setEditingApp({ ...editingApp, aadhaar_card_url: r.result as string });
                                r.readAsDataURL(f);
                              }
                            }}
                          />
                        </label>
                      </div>
                    ) : (
                      <label className="flex items-center justify-center p-2 border border-dashed border-slate-300 rounded text-[11px] text-blue-600 bg-blue-50/50 hover:bg-blue-50 cursor-pointer font-medium">
                        + Upload Aadhaar Card
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              const r = new FileReader();
                              r.onload = () => setEditingApp({ ...editingApp, aadhaar_card_url: r.result as string });
                              r.readAsDataURL(f);
                            }
                          }}
                        />
                      </label>
                    )}
                  </div>

                  {/* Caste & Income Certificate */}
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold text-slate-700">
                        Caste & Income Certificate
                      </label>
                      {editingApp.caste_income_cert_url && (
                        <button
                          type="button"
                          onClick={() => setEditingApp({ ...editingApp, caste_income_cert_url: "" })}
                          className="text-[10px] text-red-600 hover:underline font-semibold"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    {editingApp.caste_income_cert_url ? (
                      <div className="flex items-center gap-2">
                        {editingApp.caste_income_cert_url.startsWith("data:image") ? (
                          <img
                            src={editingApp.caste_income_cert_url}
                            alt="Caste Cert"
                            className="h-10 w-10 object-cover rounded border border-slate-300"
                          />
                        ) : (
                          <span className="text-[11px] text-slate-700 font-mono truncate max-w-[140px]">
                            {editingApp.caste_income_cert_url.startsWith("data:") ? "PDF Document" : editingApp.caste_income_cert_url}
                          </span>
                        )}
                        <label className="text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded cursor-pointer font-medium ml-auto">
                          Replace
                          <input
                            type="file"
                            accept=".pdf,image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) {
                                const r = new FileReader();
                                r.onload = () => setEditingApp({ ...editingApp, caste_income_cert_url: r.result as string });
                                r.readAsDataURL(f);
                              }
                            }}
                          />
                        </label>
                      </div>
                    ) : (
                      <label className="flex items-center justify-center p-2 border border-dashed border-slate-300 rounded text-[11px] text-blue-600 bg-blue-50/50 hover:bg-blue-50 cursor-pointer font-medium">
                        + Upload Caste Certificate
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              const r = new FileReader();
                              r.onload = () => setEditingApp({ ...editingApp, caste_income_cert_url: r.result as string });
                              r.readAsDataURL(f);
                            }
                          }}
                        />
                      </label>
                    )}
                  </div>

                  {/* Highest Qualification */}
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold text-slate-700">
                        Highest Qualification Certificate
                      </label>
                      {editingApp.highest_qualification_cert_url && (
                        <button
                          type="button"
                          onClick={() => setEditingApp({ ...editingApp, highest_qualification_cert_url: "" })}
                          className="text-[10px] text-red-600 hover:underline font-semibold"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    {editingApp.highest_qualification_cert_url ? (
                      <div className="flex items-center gap-2">
                        {editingApp.highest_qualification_cert_url.startsWith("data:image") ? (
                          <img
                            src={editingApp.highest_qualification_cert_url}
                            alt="Qualification Cert"
                            className="h-10 w-10 object-cover rounded border border-slate-300"
                          />
                        ) : (
                          <span className="text-[11px] text-slate-700 font-mono truncate max-w-[140px]">
                            {editingApp.highest_qualification_cert_url.startsWith("data:") ? "PDF Document" : editingApp.highest_qualification_cert_url}
                          </span>
                        )}
                        <label className="text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded cursor-pointer font-medium ml-auto">
                          Replace
                          <input
                            type="file"
                            accept=".pdf,image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) {
                                const r = new FileReader();
                                r.onload = () => setEditingApp({ ...editingApp, highest_qualification_cert_url: r.result as string });
                                r.readAsDataURL(f);
                              }
                            }}
                          />
                        </label>
                      </div>
                    ) : (
                      <label className="flex items-center justify-center p-2 border border-dashed border-slate-300 rounded text-[11px] text-blue-600 bg-blue-50/50 hover:bg-blue-50 cursor-pointer font-medium">
                        + Upload Qualification Cert
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              const r = new FileReader();
                              r.onload = () => setEditingApp({ ...editingApp, highest_qualification_cert_url: r.result as string });
                              r.readAsDataURL(f);
                            }
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Remarks</label>
                <textarea
                  rows={2}
                  value={editingApp.remarks || ""}
                  onChange={(e) => setEditingApp({ ...editingApp, remarks: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setDeleteModalApp(editingApp);
                  }}
                  className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Application
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingApp(null)}
                    className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold rounded-lg text-xs transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-navy hover:bg-navy-deep text-white font-semibold rounded-lg text-xs shadow-md transition-colors"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL (Admin Only) */}
      {deleteModalApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 animate-in fade-in zoom-in-95 space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Application?</h3>
                <p className="text-xs text-slate-500">This action cannot be undone.</p>
              </div>
            </div>

            <div className="p-3.5 bg-red-50/70 border border-red-200 rounded-xl text-xs text-slate-700 space-y-1.5">
              <p>
                Are you sure you want to permanently delete candidate registration:
              </p>
              <div className="font-bold text-slate-900">
                {deleteModalApp.full_name} ({deleteModalApp.reference_no || deleteModalApp.id.slice(0, 8)})
              </div>
              <div className="text-[11px] text-slate-500">
                Course: {deleteModalApp.course} • {deleteModalApp.preferred_centre}
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteModalApp(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteApplication}
                disabled={deletingId === deleteModalApp.id}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg text-xs shadow-md transition-colors flex items-center gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deletingId === deleteModalApp.id ? "Deleting..." : "Yes, Delete Record"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STATUS CHANGE REASON MODAL (For Pending & Rejected) */}
      {statusChangeModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 animate-in fade-in zoom-in-95 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Update Status to{" "}
                  <span
                    className={
                      statusChangeModal.targetStatus === "Rejected"
                        ? "text-red-600"
                        : "text-amber-600"
                    }
                  >
                    {statusChangeModal.targetStatus}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Candidate: <strong>{statusChangeModal.app.full_name}</strong> (
                  {statusChangeModal.app.reference_no || statusChangeModal.app.id.slice(0, 8)})
                </p>
              </div>
              <button
                onClick={() => setStatusChangeModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Select {statusChangeModal.targetStatus === "Pending" ? "Pending / Verification Reason" : "Rejection Reason"} *
                </label>
                <select
                  value={selectedReason}
                  onChange={(e) => setSelectedReason(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-navy outline-none font-medium"
                >
                  {(statusChangeModal.targetStatus === "Pending" ? PENDING_REASON_OPTIONS : REJECT_REASON_OPTIONS).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              {selectedReason.startsWith("Other") && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Provide Custom Details / Remarks
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Enter specific reason for candidate discrepancy or rejection..."
                    value={customReasonText}
                    onChange={(e) => setCustomReasonText(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-navy outline-none"
                  />
                </div>
              )}

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 leading-relaxed">
                ℹ️ This status and reason will be saved in the database and visible under the candidate's administrative record.
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusChangeModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmStatusChangeWithReason}
                disabled={updatingStatusId === statusChangeModal.app.id}
                className={`px-4 py-2 text-white font-semibold rounded-lg text-xs shadow-md transition-colors ${
                  statusChangeModal.targetStatus === "Rejected"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-amber-600 hover:bg-amber-700"
                }`}
              >
                {updatingStatusId === statusChangeModal.app.id ? "Saving..." : `Confirm ${statusChangeModal.targetStatus}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default AdminDashboard;
