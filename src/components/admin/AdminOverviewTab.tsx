import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { sendInProgressSms } from "@/lib/in-progress-sms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { 
  Calendar, Clock, MapPin, Phone, DollarSign, 
  Users, AlertCircle, CheckCircle2, XCircle,
  Loader2, MessageSquare, Eye, ChevronRight,
  CreditCard, UserCheck
} from "lucide-react";
import { format } from "date-fns";
import { parseDateString } from "@/lib/time-format";
import { revenueSplit, wholeDollars } from "@/lib/scheduled-revenue";
import { overviewPeriods, overviewMonthTips, overviewCustomerCount, readOverviewRows, shiftOverviewDate } from "@/lib/admin-overview";
import { toast } from "sonner";
import { checkRecentNotification, logNotification } from "@/lib/notification-log";

const formatStatusLabel = (status: string): string => {
  return status
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
};

interface Booking {
  id: string;
  scheduled_date: string;
  scheduled_time: string;
  status: string;
  payment_status: string;
  payment_method: string | null;
  created_at: string | null;
  total_price: number;
  vehicle_type: string;
  vehicle_size: string | null;
  service_address: string;
  service_city: string;
  guest_name: string | null;
  guest_phone: string | null;
  user_id: string | null;
  assigned_worker_id: string | null;
  services: { name: string } | null;
  profiles: { full_name: string; phone: string } | null;
  worker_name?: string | null;
}

interface AdminOverviewTabProps {
  isAdmin: boolean;
  onViewBooking: (booking: Booking) => void;
  onTextCustomer: (phone: string) => void;
  onNavigateTab?: (tab: string) => void;
}

export function AdminOverviewTab({ isAdmin, onViewBooking, onTextCustomer, onNavigateTab }: AdminOverviewTabProps) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeMemberships, setActiveMemberships] = useState(0);
  const [totalCustomers, setTotalCustomers] = useState(0);
  const [monthTips, setMonthTips] = useState(0);
  const [sendingBulk, setSendingBulk] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ current: number; total: number; skipped: number } | null>(null);

  useEffect(() => {
    fetchBookings();
    if (isAdmin) {
      fetchMemberships();
      fetchCustomerCount();
      fetchMonthTips();
    }
  }, []);

  const fetchBookings = async () => {
    setLoading(true);
    try {
    const data = await readOverviewRows((from, to) => supabase
      .from("bookings")
      .select(`
        id,
        scheduled_date,
        scheduled_time,
        status,
        payment_status,
        payment_method,
        created_at,
        total_price,
        vehicle_type,
        vehicle_size,
        service_address,
        service_city,
        guest_name,
        guest_phone,
        user_id,
        assigned_worker_id,
        services (name)
      `)
      .gte("scheduled_date", shiftOverviewDate(overviewPeriods().today, -30))
      .order("scheduled_date", { ascending: true })
      .order("scheduled_time", { ascending: true })
      .order("id", { ascending: true }).range(from, to));

    // Fetch profiles for bookings with user_id, and worker names for assigned bookings
    const workerIds = new Set<string>();
    (data || []).forEach((b: any) => {
      if (b.assigned_worker_id) workerIds.add(b.assigned_worker_id);
    });

    const workerNameMap: Record<string, string> = {};
    if (workerIds.size > 0) {
      const [{ data: workerProfiles }, { data: adminRoles }] = await Promise.all([
        supabase.from("profiles").select("user_id, full_name").in("user_id", Array.from(workerIds)),
        supabase.from("user_roles").select("user_id").eq("role", "admin").in("user_id", Array.from(workerIds)),
      ]);
      (workerProfiles || []).forEach((p) => {
        workerNameMap[p.user_id] = p.full_name || "Unknown";
      });
      const ownerIds = new Set((adminRoles || []).map((r: any) => r.user_id));
      ownerIds.forEach((uid) => {
        const name = workerNameMap[uid as string] || "Owner";
        const parts = name.split(" ");
        const first = (parts[0] || "").replace(/^./, (c) => c.toUpperCase());
        const lastInitial = parts[1] ? `${parts[1].charAt(0).toUpperCase()}.` : "";
        workerNameMap[uid as string] = `${first}${lastInitial ? " " + lastInitial : ""} (Owner)`;
      });
    }

    // Batch-fetch all profiles in a single query (avoid N+1)
    const userIds = Array.from(
      new Set((data || []).map((b: any) => b.user_id).filter(Boolean) as string[])
    );
    const profileMap: Record<string, { full_name: string; phone: string } | null> = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, full_name, phone")
        .in("user_id", userIds);
      (profiles || []).forEach((p: any) => {
        profileMap[p.user_id] = { full_name: p.full_name, phone: p.phone };
      });
    }

    const bookingsWithProfiles = (data || []).map((booking: any) => ({
      ...booking,
      profiles: booking.user_id ? profileMap[booking.user_id] || null : null,
      worker_name: booking.assigned_worker_id ? workerNameMap[booking.assigned_worker_id] || null : null,
    }));


    setBookings(bookingsWithProfiles);
    } catch (error) {
      console.error("Error fetching bookings:", error);
      toast.error("Failed to load bookings");
    } finally {
      setLoading(false);
    }
  };

  const fetchMemberships = async () => {
    const { count } = await supabase
      .from("customer_memberships")
      .select("id", { count: "exact", head: true })
      .eq("status", "active");
    setActiveMemberships(count || 0);
  };

  const fetchCustomerCount = async () => {
    try {
      const [profiles, roles] = await Promise.all([
        readOverviewRows((from, to) => supabase.from("profiles").select("user_id").order("id").range(from, to)),
        readOverviewRows((from, to) => supabase.from("user_roles").select("user_id, role").order("id").range(from, to)),
      ]);
      setTotalCustomers(overviewCustomerCount(profiles, roles));
    } catch { toast.error("Failed to load customer count"); }
  };

  const fetchMonthTips = async () => {
    const { monthStart, today, monthStartInstant, tomorrowInstant } = overviewPeriods();
    try {
    const [onlineRes, bookingRes] = await Promise.all([
      readOverviewRows((from, to) => supabase.from("payment_records")
        .select("booking_id, amount_cents, created_at").eq("payment_type", "tip").eq("status", "paid")
        .gte("created_at", monthStartInstant).lt("created_at", tomorrowInstant).order("id").range(from, to)),
      readOverviewRows((from, to) => supabase.from("bookings").select("id, scheduled_date, tip_amount")
        .gt("tip_amount", 0).gte("scheduled_date", monthStart).lte("scheduled_date", today).order("id").range(from, to)),
    ]);
    // Also detect mirrored tips paid outside this month, without pulling the all-time ledger.
    const recordedBookingIds = new Set<string>();
    for (let offset = 0; offset < bookingRes.length; offset += 100) {
      const records = await readOverviewRows((from, to) => supabase.from("payment_records").select("booking_id")
        .eq("payment_type", "tip").eq("status", "paid")
        .in("booking_id", bookingRes.slice(offset, offset + 100).map(b => b.id)).order("id").range(from, to));
      records.forEach(r => recordedBookingIds.add(r.booking_id));
    }
    setMonthTips(overviewMonthTips(onlineRes, bookingRes, recordedBookingIds, monthStart, today));
    } catch { toast.error("Failed to load monthly tips"); }
  };

  const updateStatus = async (bookingId: string, newStatus: string) => {
    const { error } = await supabase
      .from("bookings")
      .update({ status: newStatus })
      .eq("id", bookingId);

    if (error) {
      toast.error("Failed to update status");
    } else {
      toast.success(`Booking marked as ${newStatus}`);
      if (newStatus === "in_progress") {
        sendInProgressSms(bookingId);
      }
      fetchBookings();
    }
  };

  const getCustomerName = (booking: Booking) => {
    return booking.profiles?.full_name || booking.guest_name || "Unknown";
  };

  const getCustomerPhone = (booking: Booking) => {
    return booking.profiles?.phone || booking.guest_phone || null;
  };

  // Calculate KPIs
  const { today: todayStr, weekStart, weekEnd, monthStart, monthEnd } = overviewPeriods();
  const today = parseDateString(todayStr);
  const todaysBookings = bookings.filter(b => b.scheduled_date === todayStr);
  const thisWeekBookings = bookings.filter(b => b.scheduled_date >= weekStart && b.scheduled_date <= weekEnd);
  const upcomingBookings = bookings.filter(b => b.scheduled_date >= todayStr && b.scheduled_date <= shiftOverviewDate(todayStr, 7));
  const pendingBookings = bookings.filter(b => b.status === "pending");
  const unpaidBookings = bookings.filter(b => 
    b.payment_status === "unpaid" && b.status !== "cancelled"
  );
  const cancelledBookings = bookings.filter(b => 
    b.status === "cancelled" && b.scheduled_date >= shiftOverviewDate(todayStr, -7)
  );
  // Scheduled revenue: the loaded list reaches back 30 days and has no end date, so it always covers this month.
  const todayRevenue = revenueSplit(bookings, todayStr, todayStr);
  const weekRevenue = revenueSplit(bookings, weekStart, weekEnd);
  const monthRevenue = revenueSplit(bookings, monthStart, monthEnd);


  const unassignedUpcoming = bookings.filter(b =>
    b.status === "confirmed" &&
    !b.assigned_worker_id &&
    b.scheduled_date >= todayStr
  );
  const unpaidCompleted = bookings.filter(b =>
    b.status === "completed" && b.payment_status === "unpaid"
  );

  const sendAllPaymentReminders = async () => {
    if (unpaidCompleted.length === 0) return;
    if (!window.confirm(`Send payment reminders to ${unpaidCompleted.length} customer${unpaidCompleted.length === 1 ? "" : "s"}?`)) return;
    setSendingBulk(true);
    setBulkProgress({ current: 0, total: unpaidCompleted.length, skipped: 0 });
    try {
      const ids = unpaidCompleted.map(b => b.id);
      const { data: full } = await supabase
        .from("bookings")
        .select("id, total_price, scheduled_date, manage_token, guest_name, guest_email, guest_phone, user_id, services(name)")
        .in("id", ids);

      let sent = 0;
      let failed = 0;
      let skipped = 0;
      const origin = window.location.origin;
      const fullList = full || [];
      for (let i = 0; i < fullList.length; i++) {
        const b = fullList[i];
        setBulkProgress({ current: i + 1, total: fullList.length, skipped });
        const overview = unpaidCompleted.find(x => x.id === b.id);
        const name = overview ? getCustomerName(overview) : (b.guest_name || "Customer");
        const phone = overview ? getCustomerPhone(overview) : b.guest_phone;
        let email = b.guest_email as string | null;
        if (!email && b.user_id) {
          const { data: prof } = await supabase.from("profiles").select("email").eq("user_id", b.user_id).maybeSingle();
          email = prof?.email || null;
        }
        if (!phone && !email) { failed++; continue; }

        // Duplicate check — skip if either channel was reminded in last 24h
        const [recentSms, recentEmail] = await Promise.all([
          phone ? checkRecentNotification(b.id, "payment_reminder_sms") : Promise.resolve(null),
          email ? checkRecentNotification(b.id, "payment_reminder_email") : Promise.resolve(null),
        ]);
        if (recentSms || recentEmail) { skipped++; setBulkProgress({ current: i + 1, total: fullList.length, skipped }); continue; }

        const pkg = (b as any).services?.name || "detailing";
        const dateStr = format(new Date(b.scheduled_date), "MMM d");
        const longDate = format(new Date(b.scheduled_date), "MMM d, yyyy");
        const amount = Number(b.total_price || 0).toFixed(2);
        const link = b.manage_token ? `${origin}/booking/manage?token=${b.manage_token}` : `${origin}/booking`;
        const smsMessage = `Hi ${name}! AV Detailing here 👋 Your ${pkg} service on ${dateStr} has a balance of $${amount} due. Pay here: ${link} or call (225) 521-6264. Reply STOP to opt out.`;
        const emailSubject = `Payment Due — AV Detailing Service on ${longDate}`;

        let anyOk = false;
        if (phone) {
          try {
            const { error } = await supabase.functions.invoke("send-booking-sms", { body: { to: phone, message: smsMessage } });
            if (error) throw error;
            anyOk = true;
            await logNotification({ bookingId: b.id, notificationType: "payment_reminder_sms", recipient: phone, status: "sent" });
          } catch (err: any) {
            await logNotification({ bookingId: b.id, notificationType: "payment_reminder_sms", recipient: phone, status: "failed", errorMessage: String(err?.message || err) });
          }
        }
        if (email) {
          try {
            const { error } = await supabase.functions.invoke("send-contact-email", { body: { name: "AV Detailing", email, service: emailSubject, message: smsMessage } });
            if (error) throw error;
            anyOk = true;
            await logNotification({ bookingId: b.id, notificationType: "payment_reminder_email", recipient: email, status: "sent" });
          } catch (err: any) {
            await logNotification({ bookingId: b.id, notificationType: "payment_reminder_email", recipient: email, status: "failed", errorMessage: String(err?.message || err) });
          }
        }
        if (anyOk) sent++; else failed++;
      }
      const parts = [`✅ Sent ${sent} reminder${sent === 1 ? "" : "s"}`];
      if (skipped > 0) parts.push(`⏭️ Skipped ${skipped} (already sent today)`);
      if (failed > 0) parts.push(`❌ ${failed} failed`);
      toast.success(parts.join(" | "));
    } catch (err) {
      console.error("Bulk send error:", err);
      toast.error("Failed to send reminders");
    } finally {
      setSendingBulk(false);
      setBulkProgress(null);
    }
  };

  const getStatusBadge = (status: string) => {
    const config: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; icon: React.ReactNode }> = {
      pending: { variant: "secondary", icon: <AlertCircle className="h-3 w-3" /> },
      pending_payment: { variant: "secondary", icon: <AlertCircle className="h-3 w-3" /> },
      confirmed: { variant: "default", icon: <CheckCircle2 className="h-3 w-3" /> },
      in_progress: { variant: "default", icon: <Loader2 className="h-3 w-3" /> },
      completed: { variant: "outline", icon: <CheckCircle2 className="h-3 w-3" /> },
      cancelled: { variant: "destructive", icon: <XCircle className="h-3 w-3" /> },
    };
    const { variant, icon } = config[status] || { variant: "secondary", icon: null };
    return (
      <Badge variant={variant} className="gap-1">
        {icon}
        {formatStatusLabel(status)}
      </Badge>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Alert Banners */}
      {isAdmin && unassignedUpcoming.length > 0 && (
        <button
          onClick={() => onNavigateTab?.("calendar")}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-destructive/40 bg-destructive/10 hover:bg-destructive/15 transition-colors text-left"
        >
          <AlertCircle className="h-5 w-5 text-destructive flex-shrink-0" />
          <span className="text-sm font-medium text-destructive">
            ⚠️ {unassignedUpcoming.length} confirmed booking{unassignedUpcoming.length === 1 ? "" : "s"} have no technician assigned — click to assign
          </span>
          <ChevronRight className="h-4 w-4 text-destructive ml-auto flex-shrink-0" />
        </button>
      )}
      {isAdmin && unpaidCompleted.length > 0 && (
        <div className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-yellow-500/40 bg-yellow-500/10">
          <DollarSign className="h-5 w-5 text-yellow-600 flex-shrink-0" />
          <button
            onClick={() => onNavigateTab?.("bookings")}
            className="flex-1 text-left text-sm font-medium text-yellow-700 dark:text-yellow-500 hover:underline"
          >
            💰 {unpaidCompleted.length} completed job{unpaidCompleted.length === 1 ? "" : "s"} still unpaid — click to follow up
          </button>
          <Button
            size="sm"
            variant="outline"
            className="border-yellow-500/40 text-yellow-700 hover:bg-yellow-500/20 flex-shrink-0"
            onClick={sendAllPaymentReminders}
            disabled={sendingBulk}
          >
            {sendingBulk ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <MessageSquare className="h-3.5 w-3.5 mr-1" />}
            {sendingBulk && bulkProgress
              ? `Sending ${bulkProgress.current} of ${bulkProgress.total}${bulkProgress.skipped > 0 ? ` (${bulkProgress.skipped} skipped)` : ""}`
              : "Send All Reminders"}
          </Button>
        </div>
      )}

      {/* KPI Cards */}
      <TooltipProvider>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { value: todaysBookings.length, label: "Today", icon: Calendar, iconColor: "text-primary/50", cardClass: "bg-gradient-to-br from-primary/10 to-primary/5 border-primary/20", valueColor: "text-primary" },
            { value: thisWeekBookings.length, label: "This Week", icon: Clock, iconColor: "text-muted-foreground/50", cardClass: "", valueColor: "" },
            ...(isAdmin ? [
              { value: wholeDollars(todayRevenue.total), split: todayRevenue, label: "Today's Revenue", icon: DollarSign, iconColor: "text-green-500/50", cardClass: "bg-gradient-to-br from-green-500/10 to-green-500/5 border-green-500/20", valueColor: "text-green-600" },
              { value: wholeDollars(weekRevenue.total), split: weekRevenue, label: "This Week Revenue", icon: DollarSign, iconColor: "text-green-500/50", cardClass: "bg-gradient-to-br from-green-500/10 to-green-500/5 border-green-500/20", valueColor: "text-green-600" },
              { value: wholeDollars(monthRevenue.total), split: monthRevenue, label: "Revenue MTD", icon: DollarSign, iconColor: "text-green-500/50", cardClass: "bg-gradient-to-br from-green-500/10 to-green-500/5 border-green-500/20", valueColor: "text-green-600" },
              { value: activeMemberships, label: "Members", icon: CreditCard, iconColor: "text-blue-500/50", cardClass: "bg-gradient-to-br from-blue-500/10 to-blue-500/5 border-blue-500/20", valueColor: "text-blue-600" },
            ] : []),
            { value: pendingBookings.length, label: "Pending", icon: AlertCircle, iconColor: "text-yellow-500/50", cardClass: "bg-gradient-to-br from-yellow-500/10 to-yellow-500/5 border-yellow-500/20", valueColor: "text-yellow-600" },
            ...(isAdmin ? [
              { value: totalCustomers, label: "Customers", icon: UserCheck, iconColor: "text-muted-foreground/50", cardClass: "", valueColor: "" },
              { value: `$${monthTips.toLocaleString(undefined, { maximumFractionDigits: 0 })}`, label: "Tips MTD", icon: DollarSign, iconColor: "text-emerald-500/50", cardClass: "bg-gradient-to-br from-emerald-500/10 to-emerald-500/5 border-emerald-500/20", valueColor: "text-emerald-600" },
            ] : []),
          ].map((card: { value: string | number; label: string; icon: typeof Calendar; iconColor: string; cardClass: string; valueColor: string; split?: { completed: number; upcoming: number } }, idx, arr) => {
            const Icon = card.icon;
            const isLastOdd = idx === arr.length - 1 && arr.length % 2 !== 0;
            const fullLabels: Record<string, string> = {
              "Today's Revenue": "Every job scheduled today that is not cancelled or a no-show, at its total price without tips. Payment status is not used.",
              "This Week Revenue": "Every job scheduled Monday to Sunday this week (Central Time) that is not cancelled or a no-show, at its total price without tips.",
              "Revenue MTD": "Every job scheduled this calendar month (Central Time) that is not cancelled or a no-show, at its total price without tips: completed so far plus still upcoming.",
              "Members": "Active Membership Subscribers",
              "Customers": "Registered customers, excluding admin, staff, manager and worker roles",
              "Tips MTD": "Month-to-date in Central Time: paid tips by payment date, manual tips by appointment date; counted once per booking",
            };
            const tooltip = fullLabels[card.label];
            const cardEl = (
              <Card key={idx} className={`${card.cardClass} ${isLastOdd ? "col-span-2 md:col-span-1" : ""}`}>
                <CardContent className="p-4 min-h-[80px] h-full flex items-center">
                  <div className="flex items-center justify-between w-full">
                    <div className="min-w-0">
                      <div className={`text-xl font-bold leading-tight ${card.valueColor}`}>{card.value}</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5 truncate">{card.label}</div>
                      {card.split && (
                        <div className="mt-1 whitespace-nowrap text-[10px] leading-tight text-muted-foreground">
                          <div>Completed {wholeDollars(card.split.completed)}</div>
                          <div>Upcoming {wholeDollars(card.split.upcoming)}</div>
                        </div>
                      )}
                    </div>
                    {!card.split && <Icon className={`h-6 w-6 flex-shrink-0 ml-2 ${card.iconColor}`} />}
                  </div>
                </CardContent>
              </Card>
            );
            return tooltip ? (
              <Tooltip key={idx}>
                <TooltipTrigger asChild>{cardEl}</TooltipTrigger>
                <TooltipContent><p>{tooltip}</p></TooltipContent>
              </Tooltip>
            ) : (
              cardEl
            );
          })}
        </div>
      </TooltipProvider>

      {/* Today's Schedule */}
      <Card>
        <CardHeader className="pb-3 px-4">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Calendar className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
              Today's Schedule
            </CardTitle>
            <Badge variant="outline" className="font-normal text-[10px] sm:text-xs">
              {format(today, "MMM d")}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="px-4">
          {todaysBookings.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Calendar className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>No bookings scheduled for today</p>
            </div>
          ) : (
            <div className="space-y-2">
              {todaysBookings.map((booking) => (
                <div 
                  key={booking.id} 
                  className="relative p-4 rounded-xl border bg-muted/30 hover:bg-muted/50 transition-colors"
                >
                  {/* Status badge - top right */}
                  <div className="absolute top-3 right-3">
                    {getStatusBadge(booking.status)}
                  </div>

                  <div className="flex gap-3">
                    {/* Time - left column */}
                    <div className="flex-shrink-0 min-w-[52px] pt-0.5">
                      <div className="text-base sm:text-lg font-bold text-primary leading-tight">
                        {booking.scheduled_time.slice(0, 5)}
                      </div>
                    </div>

                    {/* Details - right column */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="font-semibold text-foreground text-sm sm:text-base leading-tight pr-20 sm:pr-24 truncate">
                        {getCustomerName(booking)}
                      </div>
                      <div className="text-xs sm:text-sm text-muted-foreground truncate">
                        {booking.services?.name || "Detailing"} • {booking.vehicle_type}
                      </div>
                      <a 
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${booking.service_address}, ${booking.service_city}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-primary hover:underline cursor-pointer flex items-center gap-1 truncate"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <MapPin className="h-3 w-3 flex-shrink-0" />
                        <span className="truncate">📍 {booking.service_address}, {booking.service_city}</span>
                      </a>
                      <div className="flex items-center gap-1">
                        <UserCheck className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                        {booking.worker_name ? (
                          <span className="text-xs text-muted-foreground">{booking.worker_name}</span>
                        ) : (
                          <span className="text-xs font-medium text-destructive">Unassigned</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action buttons - bottom right */}
                  <div className="flex items-center justify-end gap-2 mt-2 pt-2 border-t border-border/50">
                    <Button 
                      size="sm" 
                      variant="ghost"
                      className="h-8 w-8 p-0"
                      onClick={() => onViewBooking(booking)}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    
                    {getCustomerPhone(booking) && (
                      <Button 
                        size="sm" 
                        variant="ghost"
                        className="h-8 w-8 p-0"
                        onClick={() => onTextCustomer(getCustomerPhone(booking)!)}
                      >
                        <MessageSquare className="h-4 w-4" />
                      </Button>
                    )}

                    {!booking.assigned_worker_id && isAdmin && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs border-destructive/40 text-destructive hover:bg-destructive/10"
                        onClick={() => onNavigateTab?.("calendar")}
                      >
                        <UserCheck className="h-3.5 w-3.5 mr-1" />
                        Assign
                      </Button>
                    )}

                    {booking.status === "confirmed" && (
                      <Button 
                        size="sm" 
                        variant="default"
                        className="h-8 text-xs"
                        onClick={() => updateStatus(booking.id, "completed")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                        Complete
                      </Button>
                    )}

                    {booking.status === "pending" && (
                      <Button 
                        size="sm" 
                        variant="default"
                        className="h-8 text-xs"
                        onClick={() => updateStatus(booking.id, "confirmed")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                        Confirm
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Upcoming This Week */}
      <Card>
        <CardHeader className="pb-3 px-4">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Clock className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
              Upcoming This Week
            </CardTitle>
            <Badge variant="secondary" className="text-[10px] sm:text-xs">{upcomingBookings.length} bookings</Badge>
          </div>
        </CardHeader>
        <CardContent className="px-4">
          {upcomingBookings.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Clock className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>No upcoming bookings this week</p>
            </div>
          ) : (
            <div className="space-y-2">
              {upcomingBookings.slice(0, 10).map((booking) => (
                <div 
                  key={booking.id} 
                  className="flex items-center gap-3 p-3 rounded-xl border bg-muted/30 hover:bg-muted/50 transition-colors cursor-pointer"
                  onClick={() => onViewBooking(booking)}
                >
                  {/* Date + Time - left column */}
                  <div className="flex-shrink-0 min-w-[68px] text-center">
                    <div className="text-sm font-semibold text-foreground leading-tight">
                      {format(parseDateString(booking.scheduled_date), "EEE, MMM d")}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {booking.scheduled_time.slice(0, 5)}
                    </div>
                  </div>

                  {/* Details - middle column */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="font-semibold text-foreground text-sm leading-tight truncate">
                      {getCustomerName(booking)}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {booking.services?.name || "Detailing"} • {booking.service_city}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      {isAdmin && (
                        <span className="text-xs font-semibold text-foreground">${booking.total_price?.toFixed(0)}</span>
                      )}
                      {getStatusBadge(booking.status)}
                    </div>
                  </div>

                  {/* Chevron */}
                  <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
