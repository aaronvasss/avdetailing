import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { sendInProgressSms } from "@/lib/in-progress-sms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Toggle } from "@/components/ui/toggle";
import { 
  ChevronLeft, ChevronRight, Calendar as CalendarIcon, 
  Loader2, Car, Droplets, Ship, Truck, Plane, MapPin
} from "lucide-react";
import { 
  format, startOfWeek, endOfWeek, startOfDay, addDays, startOfMonth, endOfMonth,
  isSameDay, isSameMonth, addWeeks, subWeeks, addMonths, subMonths, isToday 
} from "date-fns";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { WORKING_HOURS, BUFFER_MINUTES, formatDuration, PACKAGE_DURATIONS } from "@/lib/scheduling";
import { PaymentDetailsSection, getPaymentBadge, getStatusBadge, getPaymentMethodIcon, formatPaymentMethod } from "@/lib/payment-display";
import { formatTime12h } from "@/lib/time-format";

interface BookingAddOn {
  id: string;
  name: string;
  price: number;
}

interface Booking {
  id: string;
  scheduled_date: string;
  scheduled_time: string;
  status: string;
  payment_status: string;
  payment_method: string | null;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  total_price: number;
  subtotal: number | null;
  add_ons_total: number | null;
  tip_amount: number | null;
  vehicle_type: string;
  service_id: string | null;
  service_address: string;
  service_city: string;
  guest_name: string | null;
  guest_phone: string | null;
  user_id: string | null;
  assigned_worker_id: string | null;
  services: { name: string; slug: string } | null;
  profiles: { full_name: string; phone: string } | null;
  worker_name?: string | null;
  custom_service_description?: string | null;
  package_name?: string | null;
  package_price?: number | null;
  booking_add_ons?: BookingAddOn[];
}

interface AdminCalendarViewProps {
  isAdmin: boolean;
}

type ViewMode = "month" | "week" | "day";

const SERVICE_FILTERS = [
  { id: "car-detailing", label: "Car", icon: Car, color: "bg-blue-500" },
  { id: "ceramic-coating", label: "Ceramic", icon: Droplets, color: "bg-purple-500" },
  { id: "boat-detailing", label: "Boat", icon: Ship, color: "bg-cyan-500" },
  { id: "rv-detailing", label: "RV", icon: Truck, color: "bg-amber-500" },
  { id: "aircraft-detailing", label: "Aircraft", icon: Plane, color: "bg-rose-500" },
];

const getServiceColor = (slug: string | undefined) => {
  const service = SERVICE_FILTERS.find(s => s.id === slug);
  return service?.color || "bg-muted";
};

const getServiceColorClass = (slug: string | undefined) => {
  switch (slug) {
    case "car-detailing": return "border-l-blue-500 bg-blue-500/10";
    case "ceramic-coating": return "border-l-purple-500 bg-purple-500/10";
    case "boat-detailing": return "border-l-cyan-500 bg-cyan-500/10";
    case "rv-detailing": return "border-l-amber-500 bg-amber-500/10";
    case "aircraft-detailing": return "border-l-rose-500 bg-rose-500/10";
    default: return "border-l-muted bg-muted/50";
  }
};

export function AdminCalendarView({ isAdmin }: AdminCalendarViewProps) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("week");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [activeFilters, setActiveFilters] = useState<string[]>(SERVICE_FILTERS.map(s => s.id));
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [blockedDates, setBlockedDates] = useState<string[]>([]);

  const weekStart = startOfWeek(currentDate, { weekStartsOn: 0 });
  const weekEnd = endOfWeek(currentDate, { weekStartsOn: 0 });

  useEffect(() => {
    fetchBookings();
    fetchBlockedDates();
  }, [currentDate, viewMode]);

  const fetchBlockedDates = async () => {
    const { data } = await supabase
      .from("blocked_dates" as any)
      .select("blocked_date");
    if (data) {
      setBlockedDates((data as any[]).map((d: any) => d.blocked_date));
    }
  };

  const isDayBlocked = (date: Date) => {
    return blockedDates.includes(format(date, "yyyy-MM-dd"));
  };

  const fetchBookings = async () => {
    setLoading(true);
    let rangeStart: string;
    let rangeEnd: string;
    if (viewMode === "month") {
      const ms = startOfWeek(startOfMonth(currentDate), { weekStartsOn: 0 });
      const me = endOfWeek(endOfMonth(currentDate), { weekStartsOn: 0 });
      rangeStart = format(ms, "yyyy-MM-dd");
      rangeEnd = format(me, "yyyy-MM-dd");
    } else {
      rangeStart = format(subWeeks(weekStart, 1), "yyyy-MM-dd");
      rangeEnd = format(addWeeks(weekEnd, 1), "yyyy-MM-dd");
    }

    const { data, error } = await supabase
      .from("bookings")
      .select(`
        id,
        scheduled_date,
        scheduled_time,
        status,
        payment_status,
        payment_method,
        stripe_checkout_session_id,
        stripe_payment_intent_id,
        total_price,
        subtotal,
        add_ons_total,
        tip_amount,
        vehicle_type,
        service_id,
        service_address,
        service_city,
        guest_name,
        guest_phone,
        user_id,
        assigned_worker_id,
        custom_service_description,
        services (name, slug),
        booking_add_ons (id, name, price)
      `)
      .gte("scheduled_date", rangeStart)
      .lte("scheduled_date", rangeEnd)
      .neq("status", "cancelled")
      .order("scheduled_time", { ascending: true });

    if (error) {
      console.error("Error fetching bookings:", error);
      toast.error("Failed to load calendar");
      setLoading(false);
      return;
    }

    // Collect worker IDs for name lookup
    const workerIds = new Set<string>();
    (data || []).forEach((b: any) => {
      if (b.assigned_worker_id) workerIds.add(b.assigned_worker_id);
    });

    const workerNameMap: Record<string, string> = {};
    const ownerIds = new Set<string>();
    if (workerIds.size > 0) {
      const [{ data: workerProfiles }, { data: adminRoles }] = await Promise.all([
        supabase.from("profiles").select("user_id, full_name").in("user_id", Array.from(workerIds)),
        supabase.from("user_roles").select("user_id").eq("role", "admin").in("user_id", Array.from(workerIds)),
      ]);
      (workerProfiles || []).forEach((p) => {
        workerNameMap[p.user_id] = p.full_name || "Unknown";
      });
      (adminRoles || []).forEach((r: any) => ownerIds.add(r.user_id));
      ownerIds.forEach((uid) => {
        const name = workerNameMap[uid] || "Owner";
        const first = name.split(" ")[0] || name;
        const last = name.split(" ").slice(1).join(" ");
        const display = last ? `${first.charAt(0).toUpperCase() + first.slice(1)} ${last.charAt(0).toUpperCase()}.` : first;
        workerNameMap[uid] = `${display} (Owner)`;
      });
    }

    // Build lookup of (service_id, vehicle_type) -> package
    const packageKeys = new Set<string>();
    const serviceIds = new Set<string>();
    (data || []).forEach((b: any) => {
      if (b.service_id && b.vehicle_type) {
        packageKeys.add(`${b.service_id}|${b.vehicle_type}`);
        serviceIds.add(b.service_id);
      }
    });

    const packageMap: Record<string, { name: string; price: number }> = {};
    if (serviceIds.size > 0) {
      const { data: pkgs } = await supabase
        .from("service_packages")
        .select("service_id, vehicle_type, name, price")
        .in("service_id", Array.from(serviceIds));
      (pkgs || []).forEach((p: any) => {
        packageMap[`${p.service_id}|${p.vehicle_type}`] = { name: p.name, price: Number(p.price) };
      });
    }

    // Batch-fetch all customer profiles in a single query (fixes N+1)
    const userIds = Array.from(
      new Set((data || []).map((b: any) => b.user_id).filter(Boolean))
    );
    const profileMap: Record<string, { full_name: string; phone: string }> = {};
    if (userIds.length > 0) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("user_id, full_name, phone")
        .in("user_id", userIds);
      (profs || []).forEach((p: any) => {
        profileMap[p.user_id] = { full_name: p.full_name, phone: p.phone };
      });
    }

    const bookingsWithProfiles = (data || []).map((booking: any) => {
      const pkg = booking.service_id && booking.vehicle_type
        ? packageMap[`${booking.service_id}|${booking.vehicle_type}`]
        : null;
      return {
        ...booking,
        profiles: booking.user_id ? profileMap[booking.user_id] || null : null,
        worker_name: booking.assigned_worker_id ? workerNameMap[booking.assigned_worker_id] || null : null,
        package_name: pkg?.name || null,
        package_price: pkg?.price ?? null,
      };
    });

    setBookings(bookingsWithProfiles);
    setLoading(false);
  };

  const updateStatus = async (bookingId: string, newStatus: string) => {
    if (newStatus === "cancelled") {
      const confirmed = window.confirm(
        "Cancel this booking?\n\nIt will be removed from the calendar and excluded from revenue. You can still find it under Bookings → Cancelled."
      );
      if (!confirmed) return;
    }

    const updates: Record<string, any> = { status: newStatus };
    if (newStatus === "cancelled") {
      updates.payment_status = "cancelled";
    }

    // Optimistic update — remove cancelled bookings from view instantly
    if (newStatus === "cancelled") {
      setBookings((prev) => prev.filter((b) => b.id !== bookingId));
      setSelectedBooking(null);
    } else {
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: newStatus } : b))
      );
    }

    const { error } = await supabase
      .from("bookings")
      .update(updates)
      .eq("id", bookingId);

    if (error) {
      toast.error("Failed to update status");
      fetchBookings(); // rollback by refetching
    } else {
      toast.success(
        newStatus === "cancelled"
          ? "Booking cancelled — removed from calendar & revenue"
          : `Booking ${newStatus}`
      );
      if (newStatus === "in_progress") {
        sendInProgressSms(bookingId);
      }
      if (newStatus !== "cancelled") {
        setSelectedBooking(null);
      }
    }
  };



  const getCustomerName = (booking: Booking) => {
    return booking.profiles?.full_name || booking.guest_name || "Unknown";
  };

  const getCustomerPhone = (booking: Booking) => {
    return booking.profiles?.phone || booking.guest_phone || null;
  };

  const toggleFilter = (filterId: string) => {
    setActiveFilters(prev => 
      prev.includes(filterId) 
        ? prev.filter(f => f !== filterId)
        : [...prev, filterId]
    );
  };

  const filteredBookings = useMemo(() => {
    return bookings.filter(booking => {
      const serviceSlug = booking.services?.slug;
      return activeFilters.includes(serviceSlug || "");
    });
  }, [bookings, activeFilters]);

  const getBookingsForDay = (date: Date) => {
    return filteredBookings.filter(booking => 
      isSameDay(new Date(booking.scheduled_date), date)
    );
  };

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  // Half-hour rows. Starts at business hours and widens to include any owner-booked
  // early-morning or late-night appointment in view, so nothing is hidden.
  const timeSlots = useMemo(() => {
    let first = WORKING_HOURS.START_HOUR * 60;
    let last = WORKING_HOURS.END_HOUR * 60;
    const days = viewMode === "day" ? [currentDate] : viewMode === "week" ? weekDays : [];
    for (const booking of filteredBookings) {
      if (!days.some(d => isSameDay(new Date(booking.scheduled_date), d))) continue;
      const [h, m] = booking.scheduled_time.split(":").map(Number);
      const row = h * 60 + (m >= 30 ? 30 : 0);
      first = Math.min(first, row);
      last = Math.max(last, row);
    }
    const slots: string[] = [];
    for (let t = first; t <= last; t += 30) {
      slots.push(`${String(Math.floor(t / 60)).padStart(2, "0")}:${t % 60 === 0 ? "00" : "30"}`);
    }
    return slots;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredBookings, viewMode, currentDate.getTime(), weekStart.getTime()]);

  /** Each appointment appears once, in the half-hour row it starts in. */
  const startsInRow = (bookingTime: string, row: string) => {
    const [h, m] = bookingTime.split(":").map(Number);
    return `${String(h).padStart(2, "0")}:${m >= 30 ? "30" : "00"}` === row;
  };

  const getBookingPosition = (time: string) => {
    const [hours, minutes] = time.split(':').map(Number);
    const startHour = WORKING_HOURS.START_HOUR;
    const startMinute = WORKING_HOURS.START_MINUTE;
    return ((hours - startHour) * 60 + minutes - startMinute) / 60;
  };

  const navigatePrev = () => {
    if (viewMode === "month") {
      setCurrentDate(subMonths(currentDate, 1));
    } else if (viewMode === "week") {
      setCurrentDate(subWeeks(currentDate, 1));
    } else {
      setCurrentDate(addDays(currentDate, -1));
    }
  };

  const navigateNext = () => {
    if (viewMode === "month") {
      setCurrentDate(addMonths(currentDate, 1));
    } else if (viewMode === "week") {
      setCurrentDate(addWeeks(currentDate, 1));
    } else {
      setCurrentDate(addDays(currentDate, 1));
    }
  };

  const goToToday = () => {
    setCurrentDate(new Date());
  };

  // Month view helpers
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const monthCalendarStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const monthCalendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

  const monthWeeks = useMemo(() => {
    const weeks: Date[][] = [];
    let day = monthCalendarStart;
    while (day <= monthCalendarEnd) {
      const week: Date[] = [];
      for (let i = 0; i < 7; i++) {
        week.push(day);
        day = addDays(day, 1);
      }
      weeks.push(week);
    }
    return weeks;
  }, [currentDate]);

  const getHeaderTitle = () => {
    if (viewMode === "month") return format(currentDate, "MMMM yyyy");
    if (viewMode === "week") return `${format(weekStart, "MMM d")} - ${format(weekEnd, "MMM d, yyyy")}`;
    return format(currentDate, "EEEE, MMMM d, yyyy");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={navigatePrev}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" onClick={goToToday}>
            Today
          </Button>
          <Button variant="outline" size="icon" onClick={navigateNext}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <h2 className="text-lg font-semibold ml-2">
            {getHeaderTitle()}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <Button 
            variant={viewMode === "month" ? "default" : "outline"} 
            size="sm"
            onClick={() => setViewMode("month")}
          >
            Month
          </Button>
          <Button 
            variant={viewMode === "week" ? "default" : "outline"} 
            size="sm"
            onClick={() => setViewMode("week")}
          >
            Week
          </Button>
          <Button 
            variant={viewMode === "day" ? "default" : "outline"} 
            size="sm"
            onClick={() => setViewMode("day")}
          >
            Day
          </Button>
        </div>
      </div>

      {/* Service Filters */}
      <div className="flex flex-wrap gap-2">
        {SERVICE_FILTERS.map((filter) => {
          const Icon = filter.icon;
          const isActive = activeFilters.includes(filter.id);
          return (
            <Toggle
              key={filter.id}
              pressed={isActive}
              onPressedChange={() => toggleFilter(filter.id)}
              className={cn(
                "gap-2 data-[state=on]:text-foreground",
                isActive && filter.color.replace("bg-", "data-[state=on]:bg-").replace("500", "500/20")
              )}
            >
              <span className={cn("w-2 h-2 rounded-full", filter.color)} />
              <Icon className="h-4 w-4" />
              {filter.label}
            </Toggle>
          );
        })}
      </div>

      {/* Admin Summary Bar - visible jobs & expected revenue for current view */}
      {(() => {
        const visible = viewMode === "month"
          ? filteredBookings.filter(b => {
              const d = new Date(b.scheduled_date);
              return d >= monthStart && d <= monthEnd;
            })
          : viewMode === "week"
          ? filteredBookings.filter(b => {
              const d = new Date(b.scheduled_date);
              return d >= weekStart && d <= weekEnd;
            })
          : filteredBookings.filter(b => isSameDay(new Date(b.scheduled_date), currentDate));
        const expectedRevenue = visible.reduce((s, b) => s + (b.total_price || 0), 0);
        const unassigned = visible.filter(b => !b.assigned_worker_id && b.status !== "completed").length;
        const unpaid = visible.filter(b => b.payment_status === "unpaid").length;
        return (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-lg border bg-card px-3 py-2">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Jobs</div>
              <div className="text-lg font-bold">{visible.length}</div>
            </div>
            <div className="rounded-lg border bg-green-500/5 border-green-500/20 px-3 py-2">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Expected Revenue</div>
              <div className="text-lg font-bold text-green-600">${expectedRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
            </div>
            <div className={cn("rounded-lg border px-3 py-2", unassigned > 0 ? "bg-destructive/5 border-destructive/30" : "bg-card")}>
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Unassigned</div>
              <div className={cn("text-lg font-bold", unassigned > 0 && "text-destructive")}>{unassigned}</div>
            </div>
            <div className={cn("rounded-lg border px-3 py-2", unpaid > 0 ? "bg-yellow-500/5 border-yellow-500/30" : "bg-card")}>
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Unpaid</div>
              <div className={cn("text-lg font-bold", unpaid > 0 && "text-yellow-600")}>{unpaid}</div>
            </div>
          </div>
        );
      })()}


      {/* Calendar Grid */}
      <Card>
        <CardContent className="p-0">
          {viewMode === "month" ? (
            /* Month View */
            <div>
              {/* Day Headers */}
              <div className="grid grid-cols-7 border-b">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => (
                  <div key={d} className="p-2 text-center text-sm font-medium text-muted-foreground border-r last:border-r-0">
                    {d}
                  </div>
                ))}
              </div>
              {/* Weeks */}
              {monthWeeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-cols-7 border-b last:border-b-0">
                  {week.map((day, dIdx) => {
                    const dayBookings = getBookingsForDay(day);
                    const inMonth = isSameMonth(day, currentDate);
                    return (
                      <div
                        key={dIdx}
                        className={cn(
                          "min-h-[110px] p-1 border-r last:border-r-0 group cursor-pointer hover:bg-accent/30 transition-colors",
                          !inMonth && "opacity-40 bg-muted/20",
                          isToday(day) && "bg-primary/5",
                          isDayBlocked(day) && "bg-destructive/10"
                        )}
                        onClick={() => {
                          setCurrentDate(day);
                          setViewMode("day");
                        }}
                      >
                        <div className={cn(
                          "text-sm font-medium mb-1 text-center flex items-center justify-center gap-1",
                          isToday(day) && "text-primary",
                          isDayBlocked(day) && "text-destructive"
                        )}>
                          <span>{format(day, "d")}</span>
                          {dayBookings.length > 0 && (
                            <span className="text-[9px] font-semibold text-muted-foreground bg-muted/60 rounded px-1">
                              {dayBookings.length}
                            </span>
                          )}
                          {isDayBlocked(day) && (
                            <span className="block text-[9px] text-destructive font-normal">Blocked</span>
                          )}
                        </div>
                        <div className="space-y-0.5">
                          {dayBookings.slice(0, 4).map(booking => (
                            <button
                              key={booking.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedBooking(booking);
                              }}
                              className={cn(
                                "w-full text-left px-1 py-0.5 rounded text-[10px] leading-tight border-l-2 truncate hover:opacity-80",
                                getServiceColorClass(booking.services?.slug)
                              )}
                            >
                              {formatTime12h(booking.scheduled_time)} {getCustomerName(booking)}
                            </button>
                          ))}
                          {dayBookings.length > 4 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setCurrentDate(day);
                                setViewMode("day");
                              }}
                              className="w-full text-[10px] text-primary hover:underline text-center font-medium"
                            >
                              +{dayBookings.length - 4} more — view all
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>

          ) : viewMode === "week" ? (
            <div className="overflow-x-auto">
              {/* Week Header */}
              <div className="grid grid-cols-8 border-b">
                <div className="p-2 text-center text-sm font-medium text-muted-foreground border-r">
                  Time
                </div>
                {weekDays.map((day, idx) => {
                  const count = getBookingsForDay(day).length;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCurrentDate(day);
                        setViewMode("day");
                      }}
                      className={cn(
                        "p-2 text-center border-r last:border-r-0 hover:bg-accent/40 transition-colors cursor-pointer",
                        isToday(day) && "bg-primary/10",
                        isDayBlocked(day) && "bg-destructive/10"
                      )}
                    >
                      <div className="text-sm font-medium">{format(day, "EEE")}</div>
                      <div className={cn(
                        "text-lg font-bold",
                        isToday(day) && "text-primary",
                        isDayBlocked(day) && "text-destructive"
                      )}>
                        {format(day, "d")}
                      </div>
                      {count > 0 && (
                        <div className="text-[10px] text-muted-foreground">{count} job{count > 1 ? "s" : ""}</div>
                      )}
                      {isDayBlocked(day) && (
                        <div className="text-[10px] text-destructive">Blocked</div>
                      )}
                    </button>
                  );
                })}

              </div>

              {/* Time Grid */}
              <div className="relative">
                {timeSlots.map((time, idx) => (
                  <div key={time} className="grid grid-cols-8 border-b last:border-b-0 min-h-16">
                    <div className="p-2 text-xs text-muted-foreground border-r flex items-start justify-center">
                      {time}
                    </div>
                    {weekDays.map((day, dayIdx) => {
                      const dayBookings = getBookingsForDay(day)
                        .filter(b => startsInRow(b.scheduled_time, time))
                        .sort((x, y) => x.scheduled_time.localeCompare(y.scheduled_time));

                      return (
                        <div 
                          key={dayIdx} 
                          className={cn(
                            "p-1 border-r last:border-r-0 relative flex gap-1 items-start min-w-0",
                            isToday(day) && "bg-primary/5"
                          )}
                        >
                          {dayBookings.map((booking) => {
                            // Calculate duration for buffer visualization
                            const duration = PACKAGE_DURATIONS[booking.services?.slug || ""] || 120;
                            const bufferHeight = 4; // Fixed small indicator for buffer
                            
                            return (
                              <div key={booking.id} className="mb-1 flex-1 min-w-0">
                                <button
                                  onClick={() => setSelectedBooking(booking)}
                                  className={cn(
                                    "w-full text-left p-1.5 rounded text-xs border-l-2 hover:opacity-80 transition-opacity truncate",
                                    getServiceColorClass(booking.services?.slug)
                                  )}
                                >
                                  <div className="font-medium truncate">{getCustomerName(booking)}</div>
                                  <div className="text-muted-foreground truncate">
                                    {formatTime12h(booking.scheduled_time)} • {booking.package_name || booking.custom_service_description || booking.services?.name || "Detailing Service"}
                                  </div>
                                  {booking.booking_add_ons && booking.booking_add_ons.length > 0 && (
                                    <div className="text-[10px] text-muted-foreground truncate">
                                      +{booking.booking_add_ons.length} add-on{booking.booking_add_ons.length > 1 ? "s" : ""}
                                    </div>
                                  )}
                                  <div className="mt-0.5">
                                    {getPaymentBadge(booking.payment_status)}
                                  </div>
                                </button>
                                {/* Buffer indicator */}
                                <div 
                                  className="w-full h-1 bg-amber-400/50 rounded-sm mt-0.5" 
                                  title={`30 min buffer after appointment`}
                                />
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* Day View */
            <div className="divide-y">
              {timeSlots.map((time) => {
                const hourBookings = getBookingsForDay(currentDate)
                  .filter(b => startsInRow(b.scheduled_time, time))
                  .sort((x, y) => x.scheduled_time.localeCompare(y.scheduled_time));

                return (
                  <div key={time} className="flex min-h-[80px]">
                    <div className="w-20 p-3 text-sm text-muted-foreground border-r flex-shrink-0">
                      {time}
                    </div>
                    <div className={cn("flex-1 p-2 grid gap-2 items-start min-w-0", hourBookings.length === 2 && "sm:grid-cols-2", hourBookings.length > 2 && "sm:grid-cols-2 lg:grid-cols-3")}>
                      {hourBookings.map((booking) => {
                        const duration = PACKAGE_DURATIONS[booking.services?.slug || ""] || 120;
                        return (
                          <div key={booking.id}>
                            <button
                              onClick={() => setSelectedBooking(booking)}
                              className={cn(
                                "w-full text-left p-3 rounded-lg border-l-4 hover:opacity-80 transition-opacity",
                                getServiceColorClass(booking.services?.slug)
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="font-medium">{getCustomerName(booking)}</div>
                                <div className="flex items-center gap-1.5">
                                  {getStatusBadge(booking.status)}
                                  {getPaymentBadge(booking.payment_status)}
                                </div>
                              </div>
                              <div className="text-sm text-muted-foreground mt-1">
                                {formatTime12h(booking.scheduled_time)} • {booking.package_name || booking.custom_service_description || booking.services?.name || "Detailing Service"} • {booking.vehicle_type}
                                <span className="ml-2 text-xs">({formatDuration(duration)})</span>
                              </div>
                              {booking.booking_add_ons && booking.booking_add_ons.length > 0 && (
                                <div className="text-xs text-muted-foreground mt-0.5">
                                  Add-ons: {booking.booking_add_ons.map(a => a.name).join(", ")}
                                </div>
                              )}
                              <div className="text-sm text-muted-foreground">
                                {booking.service_address}, {booking.service_city}
                              </div>
                              <div className="text-xs mt-0.5">
                                {booking.worker_name ? (
                                  <span className="text-foreground font-medium">👷 {booking.worker_name}</span>
                                ) : (
                                  <span className="text-destructive font-medium">Unassigned</span>
                                )}
                              </div>
                              {isAdmin && (
                                <div className="text-sm font-medium text-primary mt-1">
                                  ${booking.total_price?.toFixed(2)}
                                  {booking.tip_amount && booking.tip_amount > 0 ? (
                                    <span className="text-xs text-emerald-500 ml-2">+${Number(booking.tip_amount).toFixed(2)} tip</span>
                                  ) : null}
                                </div>
                              )}
                            </button>
                            {/* Buffer time indicator */}
                            <div className="flex items-center gap-1 mt-1 ml-4">
                              <div className="h-1.5 w-16 bg-amber-400/60 rounded-full" />
                              <span className="text-xs text-muted-foreground">+30m buffer</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Booking Detail Dialog */}
      <Dialog open={!!selectedBooking} onOpenChange={() => setSelectedBooking(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Booking Details</DialogTitle>
          </DialogHeader>
          {selectedBooking && (
            <div className="space-y-4">
              <div className={cn(
                "p-3 rounded-lg border-l-4",
                getServiceColorClass(selectedBooking.services?.slug)
              )}>
                <div className="font-medium">
                  {selectedBooking.package_name || selectedBooking.custom_service_description || selectedBooking.services?.name || "Detailing Service"}
                </div>
                <div className="text-sm text-muted-foreground capitalize">
                  {selectedBooking.services?.name && selectedBooking.package_name
                    ? `${selectedBooking.services.name} • `
                    : ""}
                  {selectedBooking.vehicle_type}
                </div>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Customer</span>
                  <span className="font-medium">{getCustomerName(selectedBooking)}</span>
                </div>
                {getCustomerPhone(selectedBooking) && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Phone</span>
                    <a href={`tel:${getCustomerPhone(selectedBooking)}`} className="text-primary hover:underline">
                      {getCustomerPhone(selectedBooking)}
                    </a>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Date</span>
                  <span>{format(new Date(selectedBooking.scheduled_date), "MMM d, yyyy")}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Time</span>
                  <span>{formatTime12h(selectedBooking.scheduled_time)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Service Location</span>
                  <a 
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${selectedBooking.service_address}, ${selectedBooking.service_city}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline cursor-pointer text-right max-w-[60%] flex items-center gap-1 justify-end"
                  >
                    <MapPin className="h-3 w-3 flex-shrink-0" />
                    📍 {selectedBooking.service_address}, {selectedBooking.service_city}
                  </a>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Status</span>
                  {getStatusBadge(selectedBooking.status)}
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Payment</span>
                  <div className="flex items-center gap-2">
                    {getPaymentMethodIcon(selectedBooking.payment_method)}
                    <span className="text-sm">{formatPaymentMethod(selectedBooking.payment_method)}</span>
                    {getPaymentBadge(selectedBooking.payment_status)}
                  </div>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Technician</span>
                  {selectedBooking.worker_name ? (
                    <span className="font-medium">{selectedBooking.worker_name}</span>
                  ) : (
                    <span className="text-destructive font-medium">Unassigned</span>
                  )}
                </div>

              </div>

              {isAdmin && (
                <>
                  {selectedBooking.booking_add_ons && selectedBooking.booking_add_ons.length > 0 && (
                    <div className="border-t pt-3 space-y-1">
                      <div className="text-sm font-medium mb-1">Add-ons</div>
                      {selectedBooking.booking_add_ons.map((addon) => (
                        <div key={addon.id} className="flex justify-between text-xs text-muted-foreground">
                          <span>+ {addon.name}</span>
                          <span>${Number(addon.price).toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <PaymentDetailsSection
                    payment_method={selectedBooking.payment_method}
                    payment_status={selectedBooking.payment_status}
                    stripe_checkout_session_id={selectedBooking.stripe_checkout_session_id}
                    stripe_payment_intent_id={selectedBooking.stripe_payment_intent_id}
                    subtotal={selectedBooking.subtotal}
                    add_ons_total={selectedBooking.add_ons_total}
                    tip_amount={selectedBooking.tip_amount}
                    total_price={selectedBooking.total_price}
                  />
                </>
              )}

              <div className="flex gap-2 pt-2">
                {selectedBooking.status === "pending" && (
                  <Button 
                    className="flex-1" 
                    onClick={() => updateStatus(selectedBooking.id, "confirmed")}
                  >
                    Confirm
                  </Button>
                )}
                {selectedBooking.status === "confirmed" && (
                  <Button 
                    className="flex-1" 
                    onClick={() => updateStatus(selectedBooking.id, "completed")}
                  >
                    Complete
                  </Button>
                )}
                <Button 
                  variant="destructive" 
                  onClick={() => updateStatus(selectedBooking.id, "cancelled")}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
