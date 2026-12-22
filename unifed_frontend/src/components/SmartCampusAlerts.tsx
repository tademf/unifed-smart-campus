
import { useState, useEffect, FormEvent } from "react";
import type { User, CampusAlert } from "../types";
import { CampusDatabase } from "../services/api";
import {
  Bell,
  Radio,
  Send,
  AlertTriangle,
  Info,
  ShieldAlert,
  Smartphone,
  MessageSquare,
  Globe,
  Clock,
  CheckCircle2,
  Download,
  Pencil,
  Trash2,
} from "lucide-react";
import { motion } from "motion/react";
import { generateCsv, downloadCsv } from "../utils/csvExport";

interface SmartCampusAlertsProps {
  user: User;
}

export function SmartCampusAlerts({ user }: SmartCampusAlertsProps) {
  const [alerts, setAlerts] = useState<CampusAlert[]>([]);
  const [isLoadingAlerts, setIsLoadingAlerts] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState("");

  const [selectedSeverity, setSelectedSeverity] = useState<
    "ALL" | "CRITICAL" | "WARNING" | "INFO"
  >("ALL");

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingAlert, setEditingAlert] = useState<CampusAlert | null>(null);

  // Form state
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState<
    "ACADEMIC" | "EMERGENCY" | "WEATHER" | "FACILITY" | "FINANCE"
  >("ACADEMIC");

  const [severity, setSeverity] = useState<
    "INFO" | "WARNING" | "CRITICAL"
  >("INFO");

  const [targetAudience, setTargetAudience] = useState<
    "ALL" | "STUDENTS" | "FACULTY" | "STAFF"
  >("ALL");

  const [channels, setChannels] = useState<
    ("PORTAL" | "TELEGRAM" | "SMS")[]
  >(["PORTAL", "TELEGRAM"]);

  const canDispatch = [
    "ADMIN",
    "DEAN",
    "DEPARTMENT_HEAD",
    "REGISTRAR",
    "FINANCE_OFFICER",
  ].includes(user.role);

  // Load alerts
  const loadAlerts = async () => {
    try {
      const data = await CampusDatabase.getCampusAlerts();
      setAlerts(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("[alerts] failed to load:", err);
      throw err;
    }
  };

  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        const data = await CampusDatabase.getCampusAlerts();
        if (mounted) {
          setAlerts(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        console.error("[alerts] failed to load:", err);
        if (mounted) setAlerts([]);
      } finally {
        if (mounted) setIsLoadingAlerts(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // Success notification
  const showSuccess = (text: string) => {
    setSuccessMessage(text);
    window.setTimeout(() => setSuccessMessage(""), 4000);
  };

  // Reset form
  const resetForm = () => {
    setEditingAlert(null);
    setTitle("");
    setMessage("");
    setCategory("ACADEMIC");
    setSeverity("INFO");
    setTargetAudience("ALL");
    setChannels(["PORTAL", "TELEGRAM"]);
  };

  // Open create modal
  const openCreateModal = () => {
    resetForm();
    setShowCreateModal(true);
  };

  // Open edit modal
  const handleEditAlert = (a: CampusAlert) => {
    setEditingAlert(a);
    setTitle(a.title);
    setMessage(a.message);
    setCategory(a.category);
    setSeverity(a.severity);
    setTargetAudience(a.targetAudience);
    setChannels(
      Array.isArray(a.channelsSent) ? a.channelsSent : []
    );
    setShowCreateModal(true);
  };

  // Create or update alert
  const handleCreateAlert = async (e: FormEvent) => {
    e.preventDefault();

    if (!title.trim() || !message.trim()) {
      alert("Please provide both an alert title and message.");
      return;
    }

    if (channels.length === 0) {
      alert("Please select at least one broadcast channel.");
      return;
    }

    setIsSaving(true);
    const wasEditing = Boolean(editingAlert);

    try {
      const payload: any = {
        title: title.trim(),
        message: message.trim(),
        category,
        severity,
        target_audience: targetAudience,
        channels_sent: channels,
      };

      if (editingAlert) {
        await CampusDatabase.updateCampusAlert(
          String(editingAlert.id),
          payload
        );
      } else {
        const activeUntil = new Date();
        activeUntil.setDate(activeUntil.getDate() + 30);

        payload.sender_name = `${user.fullName} (${user.role})`;
        payload.active_until = activeUntil.toISOString();

        await CampusDatabase.addCampusAlert(payload);
      }

      // Reload alerts
      await loadAlerts();

      // Audit log
      CampusDatabase.addAuditLog(
        user.id,
        user.fullName,
        user.role,
        wasEditing
          ? "CAMPUS_ALERT_UPDATED"
          : "CAMPUS_ALERT_DISPATCHED",
        "CAMPUS_ALERT",
        String(editingAlert?.id ?? ""),
        wasEditing
          ? `Updated campus alert '${title}'.`
          : `Broadcasted campus alert '${title}'.`
      ).catch(() => {});

      setShowCreateModal(false);
      resetForm();

      showSuccess(
        wasEditing
          ? "Campus alert updated successfully!"
          : "Campus alert broadcast successfully!"
      );
    } catch (err: any) {
      console.error("[alerts] save failed:", err);

      alert(
        "Failed to save alert: " +
          (err?.response?.data
            ? JSON.stringify(err.response.data)
            : err?.message || "Unknown error")
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Delete alert
  const handleDeleteAlert = async (a: CampusAlert) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${a.title}"?`
    );

    if (!confirmed) return;

    setIsDeleting(String(a.id));

    try {
      await CampusDatabase.deleteCampusAlert(String(a.id));

      // Remove immediately from the UI
      setAlerts((previous) =>
        previous.filter((item) => item.id !== a.id)
      );

      CampusDatabase.addAuditLog(
        user.id,
        user.fullName,
        user.role,
        "CAMPUS_ALERT_DELETED",
        "CAMPUS_ALERT",
        String(a.id),
        `Deleted campus alert '${a.title}'.`
      ).catch(() => {});

      showSuccess("Campus alert deleted successfully!");
    } catch (err: any) {
      console.error("[alerts] delete failed:", err);

      alert(
        "Failed to delete alert: " +
          (err?.response?.data
            ? JSON.stringify(err.response.data)
            : err?.message || "Unknown error")
      );
    } finally {
      setIsDeleting(null);
    }
  };

  // Filter alerts
  const safeAlerts = Array.isArray(alerts) ? alerts : [];

  const filteredAlerts = safeAlerts.filter((a) => {
    if (selectedSeverity === "ALL") return true;
    return a.severity === selectedSeverity;
  });

  // Severity badge
  const getSeverityBadge = (sev: string) => {
    switch (sev) {
      case "CRITICAL":
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800 animate-pulse">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>CRITICAL BROADCAST</span>
          </span>
        );

      case "WARNING":
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>HIGH PRIORITY</span>
          </span>
        );

      default:
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            <Info className="w-3.5 h-3.5" />
            <span>ANNOUNCEMENT</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">

      {/* Success Toast */}
      {successMessage && (
        <motion.div
          initial={{ opacity: 0, y: -20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="fixed top-5 right-5 z-[100] w-[calc(100%-2.5rem)] sm:w-[380px]"
        >
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 shadow-xl shadow-emerald-900/10">
            <div className="flex items-center justify-center w-11 h-11 rounded-full bg-emerald-100 dark:bg-emerald-950">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            </div>

            <div className="flex-1">
              <p className="font-bold text-sm text-emerald-700 dark:text-emerald-400">
                Successful!
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {successMessage}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSuccessMessage("")}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              ✕
            </button>
          </div>
        </motion.div>
      )}

      {/* Header Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-primary to-indigo-900 text-white shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <Radio className="w-6 h-6 text-red-400 animate-pulse" />
            <h2 className="font-serif font-bold text-xl sm:text-2xl tracking-tight">
              Mekdela Amba Smart Broadcast & Emergency Dispatcher
            </h2>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Integrated multi-channel telecommunication dispatcher pushing
            real-time emergency notices, MoE ministerial circulars, and
            academic scheduling shifts via Web Portal, Telegram Bot, and SMS.
          </p>
        </div>

        {canDispatch && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (alerts.length === 0) {
                  alert("No alerts to export");
                  return;
                }

                const headers = [
                  "ID",
                  "Title",
                  "Message",
                  "Category",
                  "Severity",
                  "Target Audience",
                  "Sender Name",
                  "Active Until",
                  "Channels Sent",
                  "Created At",
                ];

                const rows = alerts.map((a) => [
                  a.id,
                  a.title,
                  a.message,
                  a.category,
                  a.severity,
                  a.targetAudience,
                  a.senderName,
                  a.activeUntil,
                  Array.isArray(a.channelsSent)
                    ? a.channelsSent.join(";")
                    : a.channelsSent || "",
                  a.createdAt || "",
                ]);

                const csv = generateCsv(headers, rows, (r) => r);

                downloadCsv(
                  csv,
                  `alerts-export-${new Date().toISOString().slice(0, 10)}.csv`
                );

                alert(`Exported ${alerts.length} alerts to CSV`);
              }}
              className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition"
            >
              <Download className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold text-xs sm:text-sm flex items-center space-x-2 transition shadow-lg cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Dispatch Broadcast Alert</span>
            </button>
          </div>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center space-x-2">
          <Bell className="w-4 h-4 text-primary" />
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Filter Alerts:
          </span>
        </div>

        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold">
          {(["ALL", "CRITICAL", "WARNING", "INFO"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSelectedSeverity(s)}
              className={`px-3 py-1.5 rounded-lg transition ${
                selectedSeverity === s
                  ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white font-bold shadow-xs"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              {s === "ALL" ? "All Broadcasts" : s}
            </button>
          ))}
        </div>
      </div>

      {/* Broadcast Feed */}
      <div className="space-y-3">
        {isLoadingAlerts ? (
          <div className="text-center py-8 text-xs text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            Loading campus alerts…
          </div>
        ) : filteredAlerts.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            No alerts match the current filter.
          </div>
        ) : (
          filteredAlerts.map((a) => (
            <div
              key={a.id}
              className={`p-5 rounded-2xl border bg-white dark:bg-slate-900 shadow-xs space-y-3 transition ${
                a.severity === "CRITICAL"
                  ? "border-red-300 dark:border-red-900/60 bg-red-50/20 dark:bg-red-950/10"
                  : a.severity === "WARNING"
                  ? "border-amber-300 dark:border-amber-900/60 bg-amber-50/20 dark:bg-amber-950/10"
                  : "border-slate-200 dark:border-slate-800"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center space-x-2 flex-wrap">
                  {getSeverityBadge(a.severity)}

                  <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {a.category}
                  </span>

                  <span className="text-xs text-slate-400 font-medium">
                    Audience: {a.targetAudience}
                  </span>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center space-x-2 text-xs text-slate-400">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {a.timestamp
                        ? new Date(a.timestamp).toLocaleDateString()
                        : "—"}
                    </span>
                  </div>

                  {canDispatch && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleEditAlert(a)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-400 transition"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>

                      <button
                        type="button"
                        disabled={isDeleting === String(a.id)}
                        onClick={() => handleDeleteAlert(a)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-950 dark:text-red-400 transition disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {isDeleting === String(a.id) ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <h3 className="font-serif font-bold text-base text-slate-900 dark:text-slate-100">
                  {a.title}
                </h3>

                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {a.message}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                <span className="text-slate-500">
                  Authorized by:{" "}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {a.senderName}
                  </strong>
                </span>

                {/* Channels Delivered */}
                <div className="flex items-center space-x-1.5 flex-wrap">
                  <span className="text-[11px] text-slate-400">
                    Delivered via:
                  </span>

                  {(Array.isArray(a.channelsSent) ? a.channelsSent : []).map(
                    (c) => (
                      <span
                        key={c}
                        className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                      >
                        {c === "TELEGRAM" ? (
                          <MessageSquare className="w-3 h-3 text-cyan-500" />
                        ) : c === "SMS" ? (
                          <Smartphone className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Globe className="w-3 h-3 text-primary" />
                        )}

                        <span>{c}</span>
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create / Edit Alert Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="flex items-center space-x-2">
                <Radio className="w-6 h-6 text-red-500" />
                <h3 className="font-serif font-bold text-lg">
                  {editingAlert
                    ? "Edit Campus Alert"
                    : "Broadcast Campus Alert"}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  resetForm();
                }}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleCreateAlert}
              className="space-y-4 text-xs sm:text-sm"
            >
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  Alert Title / Subject
                </label>

                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="E.g., University registration announcement"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Severity Level
                  </label>

                  <select
                    value={severity}
                    onChange={(e) =>
                      setSeverity(e.target.value as any)
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <option value="INFO">INFO (Standard Notice)</option>
                    <option value="WARNING">WARNING (High Priority)</option>
                    <option value="CRITICAL">
                      CRITICAL (Emergency / Immediate Action)
                    </option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Category
                  </label>

                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as any)
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <option value="ACADEMIC">ACADEMIC</option>
                    <option value="EMERGENCY">EMERGENCY</option>
                    <option value="WEATHER">WEATHER</option>
                    <option value="FACILITY">FACILITY</option>
                    <option value="FINANCE">FINANCE</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  Target Audience
                </label>

                <select
                  value={targetAudience}
                  onChange={(e) =>
                    setTargetAudience(e.target.value as any)
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <option value="ALL">ALL</option>
                  <option value="STUDENTS">STUDENTS</option>
                  <option value="FACULTY">FACULTY</option>
                  <option value="STAFF">STAFF</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  Detailed Message Body
                </label>

                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Enter full announcement text and instructions..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-primary"
                />
              </div>

              {/* Delivery Channels */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  Broadcast Channels
                </label>

                <div className="flex items-center space-x-4 flex-wrap">
                  {(["PORTAL", "TELEGRAM", "SMS"] as const).map((c) => (
                    <label
                      key={c}
                      className="flex items-center space-x-2 text-xs font-semibold cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={channels.includes(c)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setChannels((previous) =>
                              previous.includes(c)
                                ? previous
                                : [...previous, c]
                            );
                          } else {
                            setChannels((previous) =>
                              previous.filter((x) => x !== c)
                            );
                          }
                        }}
                        className="rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      <span>{c}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    resetForm();
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold cursor-pointer shadow-md flex items-center space-x-2"
                >
                  {isSaving && (
                    <span className="w-3 h-3 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                  )}

                  <span>
                    {isSaving
                      ? "Saving…"
                      : editingAlert
                      ? "Save Changes"
                      : "Broadcast Now"}
                  </span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
