import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Loader2, CalendarIcon, Plus, Search, User, X, Save, Trash2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { format, startOfDay, isBefore } from "date-fns";
import { useWorkersList } from "@/hooks/useWorkersList";
import { resolveAssignedWorkerUserId } from "@/lib/workerAssignments";
import { fetchClientVehicles, findOrCreateClientVehicle, describeVehicle, type CustomerVehicle } from "@/lib/customerVehicles";
import { Car, CheckCircle2, Clock } from "lucide-react";
import { generateTimeSlots, getPackageDuration, formatDuration, DEFAULT_DURATION, parseExactTime } from "@/lib/scheduling";
import { fetchWorkerOverlapJobs, workerOverlappingJobs, workerOverlapWarning, type WorkerOverlapJob } from "@/lib/admin-worker-overlap";
import { useSchedulingSettings } from "@/hooks/useSchedulingSettings";
import { useAdminCheck } from "@/hooks/useAdminCheck";
import { toDbTime, formatTime12h, toDateString, addMinutesTo12h, groupSlotsByPeriod, parseDateString, businessAppointmentInstant } from "@/lib/time-format";
import { fetchRecentCustomerBookings, type PastBooking } from "@/lib/recentBookings";
import { RecentAppointmentsPanel } from "@/components/account/RecentAppointmentsPanel";

interface AdminBookingModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

const serviceTypes = [
  { id: "car", label: "Car Detailing", serviceId: "3763f8d6-9045-45d5-99cd-cb878bdceeb8" },
  { id: "ceramic", label: "Ceramic Coating", serviceId: "5017f8e7-3046-4dc4-8254-3bf04c962818" },
  { id: "paint", label: "Paint Correction", serviceId: "806e631d-f058-4cd7-9318-582c60b10a32" },
  { id: "boat", label: "Boat Detailing", serviceId: "c15abb75-415f-499e-a681-7ce59e2faaa5" },
  { id: "rv", label: "RV/Motorhome", serviceId: "895a1ea3-4309-4a75-9406-555cf568b370" },
  { id: "aircraft", label: "Aircraft", serviceId: "71c8e20e-4bdf-42b8-ba46-d7565121c9d9" },
  { id: "membership", label: "Membership Service", serviceId: "3763f8d6-9045-45d5-99cd-cb878bdceeb8" },
  { id: "custom", label: "Custom Service", serviceId: "3763f8d6-9045-45d5-99cd-cb878bdceeb8" },
];

const vehicleTypes = [
  { id: "sedan", label: "Car (Sedan / Coupe)" },
  { id: "suv-5", label: "SUV (5 seats)" },
  { id: "suv-8", label: "SUV (8 seats / 3-row)" },
  { id: "truck", label: "Truck" },
];

// Package rows fetched from service_packages table
interface PackageRow {
  slug: string;
  name: string;
  vehicle_type: string;
  price: number;
  sort_order: number;
  stripe_price_id: string | null;
}

interface AddOnRow {
  id: string;
  name: string;
  price: number;
  stripe_price_id: string | null;
}

const specialtyServices = ["ceramic", "paint", "boat", "aircraft"];

interface MembershipDef {
  id: string;
  label: string;
  price: number;
}

const membershipPackages: MembershipDef[] = [
  { id: "monthly", label: "Monthly", price: 135 },
  { id: "bi-weekly", label: "Bi-Weekly", price: 130 },
  { id: "weekly", label: "Weekly", price: 130 },
];

const formatPhone = (value: string): string => {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  let formatted = "";
  if (digits.length > 0) formatted = "(" + digits.slice(0, 3);
  if (digits.length >= 3) formatted += ") " + digits.slice(3, 6);
  if (digits.length >= 6) formatted += "-" + digits.slice(6, 10);
  return formatted;
};

const DRAFT_KEY = "admin-booking-draft";

interface DraftData {
  form: {
    firstName: string; lastName: string; email: string; phone: string;
    address: string; city: string; zip: string; serviceType: string;
    vehicleType: string; vehicleMake: string; vehicleModel: string; vehicleYear: string;
    vehicleColor?: string; licensePlate?: string;
    scheduledDate?: string; scheduledTime: string; paymentMethod: string;
    internalNotes: string; customerNotes: string; tipAmount: string;
    customServiceDescription?: string;
  };
  pricingMode: "package" | "custom";
  selectedPackageId: string;
  selectedAddOns: string[];
  customPrice: string;
  assignedWorkerId: string;
  selectedClientId: string | null;
  selectedClientName: string | null;
}

function loadDraft(): DraftData | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function AdminBookingModal({ open, onOpenChange, onSuccess }: AdminBookingModalProps) {
  const { isAdmin } = useAdminCheck();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [pricingMode, setPricingMode] = useState<"package" | "custom">("package");
  const [selectedPackageId, setSelectedPackageId] = useState("");
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>([]);
  const [customPrice, setCustomPrice] = useState("");
  const [assignedWorkerId, setAssignedWorkerId] = useState<string>("unassigned");
  const [useCustomPayRate, setUseCustomPayRate] = useState(false);
  const [customPayType, setCustomPayType] = useState<"hourly">("hourly");
  const [customPayRate, setCustomPayRate] = useState("");
  const [workerDefaultPayType, setWorkerDefaultPayType] = useState<"hourly">("hourly");
  const [workerDefaultPayRate, setWorkerDefaultPayRate] = useState<string>("");
  const [draftSavedVisible, setDraftSavedVisible] = useState(false);
  const { workers } = useWorkersList();

  // Dynamic pricing data fetched from DB
  const [packageRows, setPackageRows] = useState<PackageRow[]>([]);
  const [addOnsList, setAddOnsList] = useState<AddOnRow[]>([]);
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingError, setPricingError] = useState(false);

  // Auto-fetch worker default pay rate when assigned
  const handleWorkerAssign = async (workerId: string) => {
    setAssignedWorkerId(workerId);
    setUseCustomPayRate(false);
    
    if (workerId !== "unassigned") {
      const { data: wp } = await supabase
        .from("worker_profiles")
        .select("pay_type, pay_rate")
        .eq("user_id", workerId)
        .maybeSingle();

      if (wp) {
        setWorkerDefaultPayType("hourly");
        setWorkerDefaultPayRate(String(wp.pay_rate));
        setCustomPayType("hourly");
        setCustomPayRate(String(wp.pay_rate));
      } else {
        setWorkerDefaultPayType("hourly");
        setWorkerDefaultPayRate("");
        setCustomPayType("hourly");
        setCustomPayRate("");
      }
    } else {
      setWorkerDefaultPayType("hourly");
      setWorkerDefaultPayRate("");
      setCustomPayType("hourly");
      setCustomPayRate("");
    }
  };

  // Customer search state
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerResults, setCustomerResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedClientName, setSelectedClientName] = useState<string | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  // Saved vehicles for the selected customer
  const [savedVehicles, setSavedVehicles] = useState<CustomerVehicle[]>([]);
  const [vehiclesLoading, setVehiclesLoading] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);

  // Recent appointments for the selected customer (read-only history)
  const [recentBookings, setRecentBookings] = useState<PastBooking[]>([]);
  const [recentLoading, setRecentLoading] = useState(false);
  const [repeatSource, setRepeatSource] = useState<{ id: string; date: string; total: number } | null>(null);
  const pendingRepeatRef = useRef<{ packageSlug: string | null; addOnIds: string[] } | null>(null);

  // Scheduling (shared business hours / buffer / blocked dates / conflicts)
  const { config: schedulingConfig, isDateBlocked } = useSchedulingSettings();
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [workerJobs, setWorkerJobs] = useState<{ date: string; jobs: WorkerOverlapJob[] } | null>(null);
  const [exactTimeText, setExactTimeText] = useState("");
  const [exactTimeInvalid, setExactTimeInvalid] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const defaultForm = {
    firstName: "", lastName: "", email: "", phone: "",
    address: "", city: "", zip: "",
    serviceType: "", vehicleType: "", vehicleMake: "", vehicleModel: "", vehicleYear: "",
    vehicleColor: "", licensePlate: "",
    scheduledDate: undefined as Date | undefined, scheduledTime: "",
    paymentMethod: "in_person", internalNotes: "", customerNotes: "",
    tipAmount: "", customServiceDescription: "",
    boatType: "", boatLength: "", boatBrand: "",
    aircraftType: "", tailNumber: "",
  };

  const [form, setForm] = useState(defaultForm);
  const draftRestoredRef = useRef(false);

  // Restore draft on first open
  useEffect(() => {
    if (open && !draftRestoredRef.current) {
      draftRestoredRef.current = true;
      const draft = loadDraft();
      if (draft) {
        setForm({
          ...defaultForm,
          ...draft.form,
          customServiceDescription: draft.form.customServiceDescription || "",
          scheduledDate: draft.form.scheduledDate ? new Date(draft.form.scheduledDate) : undefined,
        });
        setPricingMode(draft.pricingMode);
        setSelectedPackageId(draft.selectedPackageId);
        setSelectedAddOns(draft.selectedAddOns);
        setCustomPrice(draft.customPrice);
        setAssignedWorkerId(draft.assignedWorkerId);
        setSelectedClientId(draft.selectedClientId);
        setSelectedClientName(draft.selectedClientName);
      }
    }
    if (!open) {
      draftRestoredRef.current = false;
    }
  }, [open]);

  // Auto-save draft to localStorage
  const saveDraft = useCallback(() => {
    const draft: DraftData = {
      form: {
        ...form,
        scheduledDate: form.scheduledDate ? form.scheduledDate.toISOString() : undefined,
      },
      pricingMode, selectedPackageId, selectedAddOns, customPrice,
      assignedWorkerId, selectedClientId, selectedClientName,
    };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    setDraftSavedVisible(true);
    setTimeout(() => setDraftSavedVisible(false), 2000);
  }, [form, pricingMode, selectedPackageId, selectedAddOns, customPrice, assignedWorkerId, selectedClientId, selectedClientName]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(saveDraft, 500);
    return () => clearTimeout(timer);
  }, [saveDraft, open]);

  // Fetch packages + add-ons for selected service when modal opens
  useEffect(() => {
    if (!open) return;
    const sid = serviceTypes.find(s => s.id === form.serviceType)?.serviceId;
    if (!sid) {
      setPackageRows([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setPricingLoading(true);
      setPricingError(false);
      try {
        const [pkgRes, addRes] = await Promise.all([
          supabase
            .from("service_packages")
            .select("slug, name, vehicle_type, price, sort_order, stripe_price_id")
            .eq("service_id", sid)
            .eq("is_active", true)
            .order("sort_order", { ascending: true }),
          supabase
            .from("service_add_ons")
            .select("id, name, price, stripe_price_id")
            .eq("is_active", true)
            .order("price", { ascending: true }),
        ]);
        if (cancelled) return;
        if (pkgRes.error || addRes.error) throw pkgRes.error || addRes.error;
        setPackageRows((pkgRes.data || []).map(r => ({ ...r, price: Number(r.price) })));
        setAddOnsList((addRes.data || []).map(r => ({ ...r, price: Number(r.price) })));
      } catch (err) {
        console.error("Failed to load pricing:", err);
        if (!cancelled) setPricingError(true);
      } finally {
        if (!cancelled) setPricingLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, form.serviceType]);

  const clearDraft = () => {
    localStorage.removeItem(DRAFT_KEY);
    setForm(defaultForm);
    setPricingMode("package");
    setSelectedPackageId("");
    setSelectedAddOns([]);
    setCustomPrice("");
    setAssignedWorkerId("unassigned");
    setUseCustomPayRate(false);
    setCustomPayType("hourly");
    setCustomPayRate("");
    setSelectedClientId(null);
    setSelectedClientName(null);
    setSavedVehicles([]);
    setSelectedVehicleId(null);
    setRecentBookings([]);
    setRepeatSource(null);
    pendingRepeatRef.current = null;
    setCustomerSearch("");
    toast.info("Form cleared");
  };

  // Search clients as user types
  useEffect(() => {
    if (customerSearch.length < 2) {
      setCustomerResults([]);
      setShowResults(false);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const search = customerSearch.trim();
        const digitsOnly = search.replace(/\D/g, "");
        
        let query = supabase
          .from("clients")
          .select("id, full_name, first_name, last_name, email, phone, address_line1, city, zip")
          .limit(8);

        if (digitsOnly.length >= 3) {
          query = query.or(`phone.ilike.%${digitsOnly}%,full_name.ilike.%${search}%,first_name.ilike.%${search}%,last_name.ilike.%${search}%,email.ilike.%${search}%`);
        } else {
          query = query.or(`full_name.ilike.%${search}%,first_name.ilike.%${search}%,last_name.ilike.%${search}%,email.ilike.%${search}%`);
        }

        const { data } = await query;
        setCustomerResults(data || []);
        setShowResults(true);
      } catch (err) {
        console.error("Customer search error:", err);
      } finally {
        setIsSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [customerSearch]);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowResults(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const selectClient = (client: any) => {
    const firstName = client.first_name || (client.full_name?.split(" ")[0]) || "";
    const lastName = client.last_name || (client.full_name?.split(" ").slice(1).join(" ")) || "";
    setForm(prev => ({
      ...prev,
      firstName,
      lastName,
      email: client.email || prev.email,
      phone: client.phone ? formatPhone(client.phone) : prev.phone,
      address: client.address_line1 || prev.address,
      city: client.city || prev.city,
      zip: client.zip || prev.zip,
    }));
    setSelectedClientId(client.id);
    setSelectedVehicleId(null);
    setSelectedClientName(client.full_name || `${firstName} ${lastName}`);
    setCustomerSearch("");
    setShowResults(false);
    toast.success(`Loaded details for ${client.full_name || firstName}`);
  };

  const clearSelectedClient = () => {
    setSelectedClientId(null);
    setSelectedClientName(null);
    setSavedVehicles([]);
    setSelectedVehicleId(null);
    setRecentBookings([]);
    setRepeatSource(null);
    pendingRepeatRef.current = null;
  };

  // Load the selected customer's saved vehicles
  useEffect(() => {
    if (!open || !selectedClientId) {
      setSavedVehicles([]);
      return;
    }
    let cancelled = false;
    setVehiclesLoading(true);
    fetchClientVehicles(selectedClientId)
      .then(rows => { if (!cancelled) setSavedVehicles(rows); })
      .catch(err => {
        console.error("Failed to load customer vehicles:", err);
        if (!cancelled) setSavedVehicles([]);
      })
      .finally(() => { if (!cancelled) setVehiclesLoading(false); });
    return () => { cancelled = true; };
  }, [open, selectedClientId]);

  // Load the selected customer's three most recent appointments
  useEffect(() => {
    if (!open || !selectedClientId) {
      setRecentBookings([]);
      return;
    }
    let cancelled = false;
    setRecentLoading(true);
    fetchRecentCustomerBookings({
      clientId: selectedClientId,
      email: form.email || null,
      phone: form.phone || null,
      limit: 3,
    })
      .then(rows => { if (!cancelled) setRecentBookings(rows); })
      .catch(err => {
        console.error("Failed to load recent appointments:", err);
        if (!cancelled) setRecentBookings([]);
      })
      .finally(() => { if (!cancelled) setRecentLoading(false); });
    return () => { cancelled = true; };
  }, [open, selectedClientId]);

  /**
   * Copy a past appointment into the new-booking form.
   * Never copies date, time, status, payment status, tip or transaction data,
   * and never modifies the original booking.
   */
  const applyPastBooking = (b: PastBooking) => {
    const matched = serviceTypes.find(s => s.serviceId === b.service_id);
    const serviceType = b.custom_service_description ? "custom" : (matched?.id || "car");

    setForm(prev => ({
      ...prev,
      serviceType,
      vehicleType: b.vehicle_type || "",
      vehicleMake: b.vehicle_make || "",
      vehicleModel: b.vehicle_model || "",
      vehicleYear: b.vehicle_year ? String(b.vehicle_year) : "",
      vehicleColor: b.vehicle_color || "",
      licensePlate: b.license_plate || "",
      address: b.service_address || prev.address,
      city: b.service_city || prev.city,
      zip: b.service_zip || prev.zip,
      customerNotes: b.customer_notes || "",
      customServiceDescription: b.custom_service_description || "",
      // Intentionally not copied: date, time, status, payment status, tip, transactions
      scheduledDate: undefined,
      scheduledTime: "",
      tipAmount: "",
    }));

    setSelectedVehicleId(null);
    setSelectedPackageId("");
    setSelectedAddOns([]);
    setCustomPrice("");
    setPricingMode(b.custom_service_description ? "custom" : "package");
    pendingRepeatRef.current = {
      packageSlug: b.package_slug,
      addOnIds: b.add_ons.map(a => a.add_on_id).filter(Boolean) as string[],
    };
    setRepeatSource({ id: b.id, date: b.scheduled_date, total: Number(b.total_price ?? 0) });

    toast.success("Appointment details copied — choose a new date and time");
    setTimeout(() => {
      document.getElementById("section-schedule")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);
  };

  // Re-apply the repeated package / add-ons once current pricing has loaded,
  // so the new booking always uses today's prices.
  useEffect(() => {
    const pending = pendingRepeatRef.current;
    if (!pending || pricingLoading) return;
    if (packageRows.length === 0 && addOnsList.length === 0) return;
    if (pending.packageSlug && packageRows.some(r => r.slug === pending.packageSlug)) {
      setSelectedPackageId(pending.packageSlug);
    }
    setSelectedAddOns(pending.addOnIds.filter(id => addOnsList.some(a => a.id === id)));
    pendingRepeatRef.current = null;
  }, [packageRows, addOnsList, pricingLoading]);

  const applySavedVehicle = (vehicle: CustomerVehicle) => {
    setSelectedVehicleId(vehicle.id);
    setForm(prev => ({
      ...prev,
      vehicleType: vehicle.vehicle_type || prev.vehicleType,
      vehicleMake: vehicle.make || "",
      vehicleModel: vehicle.model || "",
      vehicleYear: vehicle.year ? String(vehicle.year) : "",
      vehicleColor: vehicle.color || "",
      licensePlate: vehicle.license_plate || "",
    }));
    setSelectedPackageId("");
  };

  const startNewVehicle = () => {
    setSelectedVehicleId(null);
    setForm(prev => ({
      ...prev,
      vehicleMake: "", vehicleModel: "", vehicleYear: "", vehicleColor: "", licensePlate: "",
    }));
  };

  const selectedService = serviceTypes.find(s => s.id === form.serviceType);
  const isSpecialty = specialtyServices.includes(form.serviceType);
  const isMembership = form.serviceType === "membership";
  const isCustomService = form.serviceType === "custom";
  const needsVehicleType = ["car", "ceramic", "paint", "membership"].includes(form.serviceType);
  const isBoat = form.serviceType === "boat";
  const isAircraft = form.serviceType === "aircraft";
  const showCarVehicleFields = needsVehicleType || form.serviceType === "rv";
  // Calculate package price
  // Build unique car packages list (one per slug) for rendering buttons
  const carPackages = useMemo(() => {
    const seen = new Map<string, { slug: string; label: string; sort_order: number }>();
    for (const r of packageRows) {
      if (!seen.has(r.slug)) {
        seen.set(r.slug, { slug: r.slug, label: r.name, sort_order: r.sort_order });
      }
    }
    return Array.from(seen.values()).sort((a, b) => a.sort_order - b.sort_order);
  }, [packageRows]);

  // Get price for a slug given current vehicle type
  const getPackagePrice = useCallback(
    (slug: string, vehicleType: string): number | null => {
      const row = packageRows.find(r => r.slug === slug && r.vehicle_type === vehicleType);
      return row ? Number(row.price) : null;
    },
    [packageRows]
  );

  const packagePrice = useMemo(() => {
    if (isSpecialty) return 100; // deposit
    if (isMembership) {
      const mp = membershipPackages.find(p => p.id === selectedPackageId);
      return mp?.price || 0;
    }
    if (!selectedPackageId || !form.vehicleType) return 0;
    return getPackagePrice(selectedPackageId, form.vehicleType) || 0;
  }, [selectedPackageId, form.vehicleType, isSpecialty, isMembership, getPackagePrice]);

  // Calculate add-ons total
  const addOnsTotal = useMemo(() => {
    return addOnsList
      .filter(a => selectedAddOns.includes(a.id))
      .reduce((sum, a) => sum + Number(a.price), 0);
  }, [selectedAddOns, addOnsList]);

  const totalPrice = pricingMode === "custom"
    ? parseFloat(customPrice) || 0
    : packagePrice + addOnsTotal;

  const handleChange = (field: string, value: string) => {
    if (field === "phone") value = formatPhone(value);
    setForm(prev => ({ ...prev, [field]: value }));

    if (field === "serviceType") {
      setSelectedPackageId("");
      setSelectedAddOns([]);
      setForm(prev => ({
        ...prev,
        vehicleType: "", vehicleMake: "", vehicleModel: "", vehicleYear: "",
        vehicleColor: "", licensePlate: "",
        boatType: "", boatLength: "", boatBrand: "",
        aircraftType: "", tailNumber: "",
      }));
      if (value === "custom") {
        setPricingMode("custom");
      }
    }
    if (field === "vehicleType") {
      setSelectedPackageId("");
    }
  };

  const toggleAddOn = (id: string) => {
    setSelectedAddOns(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  // Service duration comes from the selected package (falls back to business default)
  const serviceDurationMinutes = useMemo(() => {
    if (pricingMode === "package" && selectedPackageId) {
      return getPackageDuration(selectedPackageId);
    }
    return schedulingConfig.defaultDuration ?? DEFAULT_DURATION;
  }, [pricingMode, selectedPackageId, schedulingConfig.defaultDuration]);

  // Owners (admin role, re-verified by the server) see every start of the day with no
  // hours, overlap or past-time filtering; other staff keep the normal rules.
  useEffect(() => {
    if (!open || !form.scheduledDate) {
      setAvailableSlots([]);
      return;
    }
    let cancelled = false;
    const dateStr = toDateString(form.scheduledDate);
    (async () => {
      setLoadingSlots(true);
      try {
        const { data: existing } = await supabase
          .from("bookings")
          .select("id, scheduled_time, duration_minutes")
          .eq("scheduled_date", dateStr)
          .in("status", ["pending", "confirmed", "in_progress"]);
        if (cancelled) return;
        setAvailableSlots(
          generateTimeSlots(serviceDurationMinutes, existing || [], schedulingConfig, { dateStr, allowOutsideHours: isAdmin })
        );
      } catch (err) {
        if (!cancelled) {
          setAvailableSlots(
            generateTimeSlots(serviceDurationMinutes, [], schedulingConfig, { dateStr, allowOutsideHours: isAdmin })
          );
        }
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, form.scheduledDate, serviceDurationMinutes, schedulingConfig, isAdmin]);

  const timeOptions = useMemo(() => {
    const slots = [...availableSlots];
    // keep an already-chosen time visible (e.g. restored draft)
    if (form.scheduledTime && !slots.includes(form.scheduledTime)) slots.unshift(form.scheduledTime);
    return groupSlotsByPeriod(slots);
  }, [availableSlots, form.scheduledTime]);

  const workerDate = form.scheduledDate ? toDateString(form.scheduledDate) : "";
  useEffect(() => {
    if (!open || !workerDate) { setWorkerJobs(null); return; }
    let cancelled = false;
    setWorkerJobs(null);
    fetchWorkerOverlapJobs(workerDate).then(jobs => {
      if (!cancelled) setWorkerJobs({ date: workerDate, jobs });
    }).catch(() => { if (!cancelled) toast.error("Could not check technician availability. You can still book."); });
    return () => { cancelled = true; };
  }, [open, workerDate]);
  const workerAvailabilityReady = workerJobs?.date === workerDate && !!form.scheduledTime;
  const workerConflicts = (workerId: string) => workerOverlappingJobs(workerId, workerDate, form.scheduledTime,
    serviceDurationMinutes, workerAvailabilityReady ? workerJobs.jobs : [], schedulingConfig, workers);
  const selectedWorkerName = workers.find(w => w.user_id === resolveAssignedWorkerUserId(assignedWorkerId, workers))?.display_name || "Technician";

  // Keep the typed-time box in step with the dropdown / restored drafts.
  useEffect(() => {
    setExactTimeText(form.scheduledTime ? formatTime12h(form.scheduledTime) : "");
    setExactTimeInvalid(false);
  }, [form.scheduledTime]);

  const applyExactTime = (text: string) => {
    if (!text.trim()) { setExactTimeInvalid(false); return; }
    const parsed = parseExactTime(text);
    if (!parsed) { setExactTimeInvalid(true); return; }
    setExactTimeInvalid(false);
    handleChange("scheduledTime", parsed);
    setExactTimeText(formatTime12h(parsed));
  };

  // Required-field map used for the review summary + scroll-to-incomplete
  const requiredIssues = useMemo(() => {
    const issues: Array<{ id: string; label: string }> = [];
    if (!form.firstName || !form.lastName) issues.push({ id: "section-customer", label: "Customer name" });
    if (!form.serviceType) issues.push({ id: "section-service", label: "Service" });
    if (!form.scheduledDate) issues.push({ id: "section-schedule", label: "Date" });
    if (!form.scheduledTime) issues.push({ id: "section-schedule", label: "Time" });
    return issues;
  }, [form.firstName, form.lastName, form.serviceType, form.scheduledDate, form.scheduledTime]);

  const focusFirstIssue = () => {
    const first = requiredIssues[0];
    if (!first) return;
    const el = document.getElementById(first.id);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const handleSubmit = async () => {
    const scheduledDate = form.scheduledDate;
    const scheduledTime = toDbTime(form.scheduledTime);
    if (requiredIssues.length > 0) {
      toast.error(`Missing required: ${requiredIssues.map(i => i.label).join(", ")}`);
      focusFirstIssue();
      return;
    }
    if (!scheduledDate || !scheduledTime) {
      toast.error(`Invalid time: ${form.scheduledTime}`);
      focusFirstIssue();
      return;
    }
    if (!selectedService) return;
    setIsSubmitting(true);

    try {
      const selectedAddOnDetails = addOnsList.filter(a => selectedAddOns.includes(a.id));
      const isPastDate = form.scheduledDate ? isBefore(startOfDay(form.scheduledDate), startOfDay(new Date())) : false;
      // Historical record = the start (Central Time) has already passed; the server re-checks this.
      let startAlreadyPassed = isPastDate;
      try { startAlreadyPassed = businessAppointmentInstant(toDateString(scheduledDate), scheduledTime).getTime() < Date.now(); } catch { /* keep date-based value */ }
      const resolvedAssignedWorkerId = resolveAssignedWorkerUserId(assignedWorkerId, workers);

      const tipAmountNum = form.tipAmount ? parseFloat(form.tipAmount) : null;

      const { data, error } = await supabase.functions.invoke("create-booking", {
        body: {
          service_id: selectedService.serviceId,
          scheduled_date: toDateString(scheduledDate),
          scheduled_time: scheduledTime,
          admin_hours_override: isAdmin,
          duration_minutes: serviceDurationMinutes,
          guest_name: `${form.firstName} ${form.lastName}`,
          guest_email: form.email || null,
          guest_phone: form.phone.replace(/\D/g, "") || null,
          vehicle_type: form.vehicleType || null,
          vehicle_make: form.vehicleMake || null,
          vehicle_model: form.vehicleModel || null,
          vehicle_year: form.vehicleYear ? parseInt(form.vehicleYear) : null,
          vehicle_size: form.vehicleType || null,
          vehicle_color: form.vehicleColor || null,
          license_plate: form.licensePlate || null,
          service_address: form.address || null,
          service_city: form.city || null,
          service_zip: form.zip || null,
          customer_notes: form.customerNotes || null,
          payment_method: form.paymentMethod,
          subtotal: pricingMode === "custom" ? totalPrice : packagePrice,
          add_ons_total: pricingMode === "custom" ? 0 : addOnsTotal,
          total_price: totalPrice,
          tip_amount: tipAmountNum && tipAmountNum > 0 ? tipAmountNum : null,
          status: isPastDate ? "completed" : (form.paymentMethod === "in_person" ? "confirmed" : "pending"),
          payment_status: "unpaid",
          assigned_worker_id: resolvedAssignedWorkerId,
           worker_pay_type: resolvedAssignedWorkerId && customPayRate ? "hourly" : null,
            worker_pay_rate: resolvedAssignedWorkerId && customPayRate ? parseFloat(customPayRate) : null,
          client_id: selectedClientId,
          add_ons: pricingMode === "package"
            ? selectedAddOnDetails.map(a => ({ add_on_id: a.id, name: a.name, price: a.price, stripe_price_id: a.stripe_price_id }))
            : [],
          package_slug: pricingMode === "package" && !isSpecialty && !isMembership ? selectedPackageId : null,
          package_stripe_price_id: pricingMode === "package" && !isSpecialty && !isMembership && form.vehicleType
            ? (packageRows.find(r => r.slug === selectedPackageId && r.vehicle_type === form.vehicleType)?.stripe_price_id || null)
            : null,
          skip_notifications: startAlreadyPassed,
          custom_service_description: form.serviceType === "custom" ? (form.customServiceDescription || null) : null,
          // Boat-specific fields
          boat_type: isBoat ? (form.boatType || null) : null,
          boat_length: isBoat ? (form.boatLength || null) : null,
          boat_brand: isBoat ? (form.boatBrand || null) : null,
          // Aircraft-specific fields
          aircraft_type: isAircraft ? (form.aircraftType || null) : null,
          tail_number: isAircraft ? (form.tailNumber || null) : null,
        },
      });

      if (error) throw new Error(error.message);

      const bookingId = data?.booking?.id || data?.booking_id;

      // ── Persist the vehicle on the customer record and link it to the booking ──
      if (bookingId && showCarVehicleFields && (form.vehicleMake || form.vehicleModel || form.vehicleYear)) {
        try {
          let vehicleId = selectedVehicleId;
          let clientIdForVehicle = selectedClientId;

          if (!clientIdForVehicle) {
            const { data: bookingRow } = await supabase
              .from("bookings")
              .select("client_id")
              .eq("id", bookingId)
              .maybeSingle();
            clientIdForVehicle = (bookingRow as any)?.client_id || null;
          }

          if (clientIdForVehicle && !vehicleId) {
            const { vehicle, created } = await findOrCreateClientVehicle(clientIdForVehicle, {
              vehicleType: form.vehicleType,
              make: form.vehicleMake,
              model: form.vehicleModel,
              year: form.vehicleYear,
              color: form.vehicleColor,
              licensePlate: form.licensePlate,
            });
            vehicleId = vehicle.id;
            if (created) toast.success(`Saved ${describeVehicle(vehicle)} to this customer`);
          }

          if (vehicleId) {
            const { error: linkError } = await supabase
              .from("bookings")
              .update({ vehicle_id: vehicleId })
              .eq("id", bookingId);
            if (linkError) throw linkError;
          }
        } catch (vehicleErr: any) {
          console.error("Vehicle save failed:", vehicleErr);
          toast.error(`Booking created, but the vehicle could not be saved: ${vehicleErr?.message || "unknown error"}`);
        }
      }

      if (form.internalNotes && bookingId) {
        await supabase.from("booking_internal_notes").insert({
          booking_id: bookingId,
          note: form.internalNotes,
        });
      }

      // Notify assigned worker
        if (resolvedAssignedWorkerId && bookingId) {
        const formatTime12 = (t: string) => {
          const [h, m] = t.split(":");
          const hour = parseInt(h);
          return `${hour % 12 || 12}:${m} ${hour >= 12 ? "PM" : "AM"}`;
        };
        try {
          await supabase.from("worker_notifications").insert({
            user_id: resolvedAssignedWorkerId,
            title: "You've been assigned a new job! 🚗",
            body: `${form.serviceType === "custom" && form.customServiceDescription ? form.customServiceDescription : selectedService.label} for ${form.firstName} on ${format(form.scheduledDate!, "MMM d, yyyy")} at ${formatTime12(form.scheduledTime)}${form.address ? ` — ${form.address}` : ""}`,
            type: "assignment",
            booking_id: bookingId,
          });
        } catch (notifyErr) {
          console.error("Failed to notify worker:", notifyErr);
        }
      }

      toast.success("Booking created successfully!");
      localStorage.removeItem(DRAFT_KEY);
      onOpenChange(false);
      onSuccess();

      // Reset
      setForm(defaultForm);
      setSelectedVehicleId(null);
      setSavedVehicles([]);
      setSelectedPackageId("");
      setSelectedAddOns([]);
      setCustomPrice("");
      setPricingMode("package");
      setAssignedWorkerId("unassigned");
      setUseCustomPayRate(false);
      setCustomPayType("hourly");
      setCustomPayRate("");
      setWorkerDefaultPayType("hourly");
      setWorkerDefaultPayRate("");
      setSelectedClientId(null);
      setSelectedClientName(null);
      setCustomerSearch("");
    } catch (err) {
      console.error("Admin booking error:", err);
      toast.error("Failed to create booking. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="text-xl flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Create New Booking
            </DialogTitle>
            <div className="flex items-center gap-2">
              {draftSavedVisible && (
                <span className="text-xs text-muted-foreground flex items-center gap-1 animate-in fade-in">
                  <Save className="h-3 w-3" />
                  Draft saved
                </span>
              )}
              <Button type="button" variant="ghost" size="sm" onClick={clearDraft} className="text-xs h-7 px-2">
                <Trash2 className="h-3 w-3 mr-1" />
                Clear
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-5 mt-2">
          {/* Customer Info */}
          <div>
            <h3 id="section-customer" className="scroll-mt-4 text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Customer Info</h3>
            
            {/* Customer Search */}
            <div ref={searchRef} className="relative mb-3">
              {selectedClientId ? (
                <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2">
                  <User className="h-4 w-4 text-primary" />
                  <span className="text-sm font-medium flex-1">{selectedClientName}</span>
                  <Badge variant="secondary" className="text-xs">Existing Customer</Badge>
                  <button onClick={clearSelectedClient} className="text-muted-foreground hover:text-foreground">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={customerSearch}
                      onChange={e => setCustomerSearch(e.target.value)}
                      onFocus={() => customerResults.length > 0 && setShowResults(true)}
                      placeholder="Search existing customer by name, phone, or email..."
                      className="pl-9"
                    />
                    {isSearching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />}
                  </div>
                  {showResults && customerResults.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 rounded-md border border-border bg-popover shadow-md max-h-60 overflow-y-auto">
                      {customerResults.map(client => (
                        <button
                          key={client.id}
                          type="button"
                          onClick={() => selectClient(client)}
                          className="w-full text-left px-3 py-2 hover:bg-accent transition-colors border-b border-border last:border-0"
                        >
                          <p className="text-sm font-medium">{client.full_name || `${client.first_name || ""} ${client.last_name || ""}`}</p>
                          <p className="text-xs text-muted-foreground">
                            {client.phone && <span>{client.phone}</span>}
                            {client.phone && client.email && <span> · </span>}
                            {client.email && <span>{client.email}</span>}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                  {showResults && customerSearch.length >= 2 && customerResults.length === 0 && !isSearching && (
                    <div className="absolute z-50 w-full mt-1 rounded-md border border-border bg-popover shadow-md px-3 py-3 text-center">
                      <p className="text-sm text-muted-foreground">No matching customers found</p>
                      <p className="text-xs text-muted-foreground mt-1">Fill in the details below to create a new customer</p>
                    </div>
                  )}
                </>
              )}
            </div>

            {selectedClientId && (
              <div className="mb-4">
                <RecentAppointmentsPanel
                  bookings={recentBookings}
                  loading={recentLoading}
                  onUse={applyPastBooking}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>First Name *</Label>
                <Input value={form.firstName} onChange={e => handleChange("firstName", e.target.value)} placeholder="First name" />
              </div>
              <div>
                <Label>Last Name *</Label>
                <Input value={form.lastName} onChange={e => handleChange("lastName", e.target.value)} placeholder="Last name" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <div>
                <Label>Email</Label>
                <Input type="email" value={form.email} onChange={e => handleChange("email", e.target.value)} placeholder="email@example.com" />
              </div>
              <div>
                <Label>Phone</Label>
                <Input type="tel" value={form.phone} onChange={e => handleChange("phone", e.target.value)} placeholder="(225) 555-0000" />
              </div>
            </div>
          </div>

          {/* Address */}
          <div>
            <h3 id="section-location" className="scroll-mt-4 text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Service Location</h3>
            <Input value={form.address} onChange={e => handleChange("address", e.target.value)} placeholder="Street address" />
          </div>

          {/* Service Selection */}
          <div>
            <h3 id="section-service" className="scroll-mt-4 text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Service *</h3>
            <Select value={form.serviceType} onValueChange={v => handleChange("serviceType", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Select service type" />
              </SelectTrigger>
              <SelectContent>
                {serviceTypes.map(s => (
                  <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isCustomService && (
              <div className="mt-2">
                <Label>Service Description *</Label>
                <Input
                  value={form.customServiceDescription}
                  onChange={e => handleChange("customServiceDescription", e.target.value)}
                  placeholder="e.g. RV Full Detail + Ceramic Coat"
                />
              </div>
            )}
          </div>

          {/* Dynamic Vehicle Fields based on service type */}
          {needsVehicleType && (
            <div>
              <Label>Vehicle Type</Label>
              <Select value={form.vehicleType} onValueChange={v => handleChange("vehicleType", v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select vehicle type" />
                </SelectTrigger>
                <SelectContent>
                  {vehicleTypes.map(v => (
                    <SelectItem key={v.id} value={v.id}>{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Saved vehicles for the selected customer */}
          {showCarVehicleFields && !isBoat && !isAircraft && !isCustomService && selectedClientId && (
            <div>
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                Customer's Vehicles
              </h3>
              {vehiclesLoading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading saved vehicles…
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {savedVehicles.map(v => {
                    const isActive = selectedVehicleId === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => applySavedVehicle(v)}
                        aria-pressed={isActive}
                        className={cn(
                          "relative text-left rounded-lg border p-4 transition-colors min-h-24",
                          isActive
                            ? "border-primary bg-primary/10"
                            : "border-border hover:border-primary/50 hover:bg-accent"
                        )}
                      >
                        {isActive && (
                          <CheckCircle2 className="absolute right-3 top-3 h-5 w-5 text-primary" />
                        )}
                        <div className="flex items-center gap-2 mb-1">
                          <Car className="h-4 w-4 text-primary" />
                          <span className="font-semibold text-base">{describeVehicle(v)}</span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {[
                            v.vehicle_type,
                            v.color ? `Color: ${v.color}` : null,
                            v.license_plate ? `Plate: ${v.license_plate}` : null,
                          ].filter(Boolean).join(" · ") || "No extra details saved"}
                        </p>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={startNewVehicle}
                    aria-pressed={selectedVehicleId === null}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed p-4 min-h-24 transition-colors",
                      selectedVehicleId === null
                        ? "border-primary bg-primary/10"
                        : "border-border hover:border-primary/50 hover:bg-accent"
                    )}
                  >
                    <Plus className="h-5 w-5 text-primary" />
                    <span className="text-sm font-medium">Add New Vehicle</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Car/RV Vehicle Details */}
          {showCarVehicleFields && !isBoat && !isAircraft && !isCustomService && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label>Make</Label>
                  <Input value={form.vehicleMake} onChange={e => handleChange("vehicleMake", e.target.value)} placeholder="Toyota" />
                </div>
                <div>
                  <Label>Model</Label>
                  <Input value={form.vehicleModel} onChange={e => handleChange("vehicleModel", e.target.value)} placeholder="Camry" />
                </div>
                <div>
                  <Label>Year</Label>
                  <Input value={form.vehicleYear} onChange={e => handleChange("vehicleYear", e.target.value)} placeholder="2024" maxLength={4} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Color</Label>
                  <Input value={form.vehicleColor} onChange={e => handleChange("vehicleColor", e.target.value)} placeholder="Black" />
                </div>
                <div>
                  <Label>License Plate</Label>
                  <Input value={form.licensePlate} onChange={e => handleChange("licensePlate", e.target.value)} placeholder="ABC 1234" />
                </div>
              </div>
            </div>
          )}

          {/* Boat Details */}
          {isBoat && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Boat Type *</Label>
                  <Input value={form.boatType} onChange={e => handleChange("boatType", e.target.value)} placeholder="e.g. Pontoon, Ski Boat, Bass Boat" />
                </div>
                <div>
                  <Label>Boat Length (ft) *</Label>
                  <Input type="number" value={form.boatLength} onChange={e => handleChange("boatLength", e.target.value)} placeholder="24" />
                </div>
              </div>
              <div>
                <Label>Boat Make/Brand (optional)</Label>
                <Input value={form.boatBrand} onChange={e => handleChange("boatBrand", e.target.value)} placeholder="e.g. Tracker, Yamaha, Sea Ray" />
              </div>
            </div>
          )}

          {/* Aircraft Details */}
          {isAircraft && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Aircraft Type *</Label>
                <Input value={form.aircraftType} onChange={e => handleChange("aircraftType", e.target.value)} placeholder="e.g. Cessna 172, Piper, Helicopter" />
              </div>
              <div>
                <Label>Tail Number (optional)</Label>
                <Input value={form.tailNumber} onChange={e => handleChange("tailNumber", e.target.value)} placeholder="N12345" />
              </div>
            </div>
          )}

          {/* Schedule */}
          <div>
            <h3 id="section-schedule" className="scroll-mt-4 text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Schedule *</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Date</Label>
                <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !form.scheduledDate && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {form.scheduledDate ? format(form.scheduledDate, "MMM d, yyyy") : "Pick a date"}
                      {form.scheduledDate && isBefore(startOfDay(form.scheduledDate), startOfDay(new Date())) && (
                        <Badge variant="outline" className="ml-auto text-xs text-muted-foreground border-muted-foreground/30">Past Date</Badge>
                      )}
                      {form.scheduledDate && isDateBlocked(form.scheduledDate) && (
                        <Badge variant="outline" className="ml-auto text-xs text-destructive border-destructive/40">Blocked date</Badge>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={form.scheduledDate}
                      disabled={(date) => !isAdmin && isDateBlocked(date)}
                      modifiers={{ blocked: (date) => isDateBlocked(date) }}
                      modifiersClassNames={{ blocked: "text-destructive underline decoration-dotted" }}
                      onSelect={(date) => {
                        setForm(prev => ({ ...prev, scheduledDate: date }));
                        setCalendarOpen(false);
                      }}
                      initialFocus
                      className={cn("p-3 pointer-events-auto")}
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div>
                <Label htmlFor="admin-booking-time">Time *</Label>
                <Select value={form.scheduledTime} onValueChange={v => handleChange("scheduledTime", v)}>
                  <SelectTrigger id="admin-booking-time" className="h-11">
                    <SelectValue placeholder={loadingSlots ? "Loading times..." : "Select time"} />
                  </SelectTrigger>
                  <SelectContent>
                    {timeOptions.map(({ period, slots }) => (
                      <SelectGroup key={period}>
                        <SelectLabel>{period}</SelectLabel>
                        {slots.map(time => (
                          <SelectItem key={time} value={time}>
                            {formatTime12h(time)}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
                {isAdmin && (
                  <div className="mt-2">
                    <Label htmlFor="admin-booking-exact-time" className="text-xs text-muted-foreground">Or type an exact time</Label>
                    <Input
                      id="admin-booking-exact-time"
                      value={exactTimeText}
                      placeholder="e.g. 7:15 AM or 10:45 PM"
                      autoComplete="off"
                      aria-invalid={exactTimeInvalid}
                      className={cn("h-11", exactTimeInvalid && "border-destructive")}
                      onChange={e => { setExactTimeText(e.target.value); setExactTimeInvalid(false); }}
                      onBlur={e => applyExactTime(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); applyExactTime(e.currentTarget.value); } }}
                    />
                    {exactTimeInvalid && (
                      <p className="text-xs text-destructive mt-1">Enter a time like 7:15 AM or 10:45 PM.</p>
                    )}
                  </div>
                )}
                {form.scheduledTime && (
                  <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDuration(serviceDurationMinutes)} · ends around{" "}
                    {addMinutesTo12h(form.scheduledTime, serviceDurationMinutes)}
                  </p>
                )}
                {workerConflicts(assignedWorkerId).map(job => (
                  <p key={job.id} role="status" className="text-xs text-amber-500 mt-1 flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    {workerOverlapWarning(selectedWorkerName, job)}
                  </p>
                ))}
              </div>
            </div>
          </div>

          {/* ── Pricing Section ── */}
          {form.serviceType && (
            <div>
              <h3 id="section-pricing" className="scroll-mt-4 text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Pricing</h3>

              {repeatSource && (
                <div className="mb-4 rounded-lg border border-primary/30 bg-primary/5 p-3">
                  <p className="text-sm font-medium">
                    Repeating appointment from{" "}
                    {(() => {
                      try { return format(parseDateString(repeatSource.date), "MMM d, yyyy"); }
                      catch { return repeatSource.date; }
                    })()}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span className="text-muted-foreground">
                      Previous price: <span className="line-through">${repeatSource.total.toFixed(2)}</span>
                    </span>
                    <span className="font-semibold">
                      Current price: <span className="text-primary">${totalPrice.toFixed(2)}</span>
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {Math.abs(totalPrice - repeatSource.total) >= 0.01
                      ? "Prices have changed since the last appointment. This booking uses today's service and add-on prices."
                      : "Today's prices match the previous appointment."}
                  </p>
                  {pricingMode === "package" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2 h-9"
                      onClick={() => {
                        setPricingMode("custom");
                        setCustomPrice(totalPrice ? totalPrice.toFixed(2) : "");
                      }}
                    >
                      Enter a custom price instead
                    </Button>
                  )}
                </div>
              )}

              {/* Mode toggle */}
              <RadioGroup
                value={pricingMode}
                onValueChange={(v) => setPricingMode(v as "package" | "custom")}
                className="flex gap-4 mb-4"
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="package" id="mode-package" />
                  <Label htmlFor="mode-package" className="cursor-pointer text-sm font-medium">Use Package Pricing</Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="custom" id="mode-custom" />
                  <Label htmlFor="mode-custom" className="cursor-pointer text-sm font-medium">Custom Price</Label>
                </div>
              </RadioGroup>

              {pricingMode === "package" ? (
                <div className="space-y-4">
                  {/* Specialty deposit notice */}
                  {isSpecialty && (
                    <div className="rounded-lg border border-border bg-muted/50 p-3">
                      <p className="text-sm font-medium">Specialty Deposit: <span className="text-primary">$100</span></p>
                      <p className="text-xs text-muted-foreground mt-1">Boat, Ceramic Coating & Paint Correction retain their existing $100 deposit rules. Aircraft bookings do not require a deposit under the owner-confirmed policy; existing aircraft payment enforcement is pending review.</p>
                    </div>
                  )}

                  {/* Membership packages */}
                  {isMembership && (
                    <div>
                      <Label className="mb-2 block">Membership Frequency</Label>
                      <div className="grid grid-cols-3 gap-2">
                        {membershipPackages.map(mp => (
                          <button
                            key={mp.id}
                            type="button"
                            onClick={() => setSelectedPackageId(mp.id)}
                            className={cn(
                              "rounded-lg border-2 p-3 text-center transition-all",
                              selectedPackageId === mp.id
                                ? "border-primary bg-primary/5"
                                : "border-border hover:border-muted-foreground/40"
                            )}
                          >
                            <p className="text-sm font-semibold">{mp.label}</p>
                            <p className="text-lg font-bold text-primary">${mp.price}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Package selector for car / rv detailing */}
                  {!isSpecialty && !isMembership && (
                    <div>
                      <Label className="mb-2 block">Package</Label>
                      {pricingLoading ? (
                        <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Loading packages...
                        </div>
                      ) : pricingError || carPackages.length === 0 ? (
                        <p className="text-sm text-destructive p-3 rounded-lg border border-destructive/30 bg-destructive/5">
                          Price unavailable — contact admin
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          {carPackages.map(pkg => {
                            const price = form.vehicleType
                              ? getPackagePrice(pkg.slug, form.vehicleType)
                              : null;
                            return (
                              <button
                                key={pkg.slug}
                                type="button"
                                onClick={() => setSelectedPackageId(pkg.slug)}
                                className={cn(
                                  "rounded-lg border-2 p-3 text-left transition-all",
                                  selectedPackageId === pkg.slug
                                    ? "border-primary bg-primary/5"
                                    : "border-border hover:border-muted-foreground/40"
                                )}
                              >
                                <p className="text-sm font-semibold">{pkg.label}</p>
                                {price !== null ? (
                                  <p className="text-lg font-bold text-primary">${price.toFixed(2)}</p>
                                ) : (
                                  <p className="text-xs text-muted-foreground">
                                    {form.vehicleType ? "Price unavailable" : "Select vehicle type"}
                                  </p>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Add-ons */}
                  <div>
                    <Label className="mb-2 block">Add-ons</Label>
                    {pricingLoading ? (
                      <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading add-ons...
                      </div>
                    ) : pricingError || addOnsList.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No add-ons available</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {addOnsList.map(addOn => (
                          <div
                            key={addOn.id}
                            onClick={() => toggleAddOn(addOn.id)}
                            className={cn(
                              "flex items-center gap-3 p-3 rounded-lg border-2 cursor-pointer transition-all",
                              selectedAddOns.includes(addOn.id)
                                ? "border-primary bg-primary/5"
                                : "border-border hover:border-muted-foreground/40"
                            )}
                          >
                            <Checkbox
                              checked={selectedAddOns.includes(addOn.id)}
                              onCheckedChange={() => toggleAddOn(addOn.id)}
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium">{addOn.name}</p>
                            </div>
                            <p className="text-sm font-semibold text-primary">+${Number(addOn.price).toFixed(2)}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Price breakdown */}
                  {(packagePrice > 0 || addOnsTotal > 0) && (
                    <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-1.5">
                      <div className="flex justify-between text-sm">
                        <span>
                          {isSpecialty
                            ? "Specialty Deposit"
                            : isMembership
                              ? `Membership: ${membershipPackages.find(p => p.id === selectedPackageId)?.label || ""}`
                              : `Package: ${carPackages.find(p => p.slug === selectedPackageId)?.label || ""}`}
                        </span>
                        <span className="font-medium">${packagePrice.toFixed(2)}</span>
                      </div>
                      {selectedAddOns.map(id => {
                        const a = addOnsList.find(x => x.id === id)!;
                        return (
                          <div key={id} className="flex justify-between text-sm text-muted-foreground">
                            <span>+ {a.name}</span>
                            <span>${a.price.toFixed(2)}</span>
                          </div>
                        );
                      })}
                      <div className={cn("flex justify-between text-sm font-bold", selectedAddOns.length > 0 && "border-t border-border pt-1.5 mt-1.5")}>
                        <span>Total</span>
                        <span className="text-primary">${totalPrice.toFixed(2)}</span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Custom price mode */
                <div>
                  <Label>Enter Custom Price ($)</Label>
                  <Input
                    type="number"
                    value={customPrice}
                    onChange={e => setCustomPrice(e.target.value)}
                    placeholder="0.00"
                    className="mt-1 text-lg font-semibold"
                  />
                </div>
              )}
            </div>
          )}

          {/* Assign Technician */}
          <div>
            <h3 id="section-technician" className="scroll-mt-4 text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Assign Technician</h3>
            <Select value={assignedWorkerId} onValueChange={handleWorkerAssign}>
              <SelectTrigger>
                <SelectValue placeholder="Select technician" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unassigned">Unassigned</SelectItem>
                {workers.map((w) => (
                  <SelectItem key={w.user_id} value={w.user_id}>
                    {w.display_name}{workerAvailabilityReady ? ` — ${workerConflicts(w.user_id).length ? "Busy" : "Free"}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Hourly rate - auto-applied from worker profile */}
            {assignedWorkerId !== "unassigned" && (
              <div className="mt-3 space-y-3">
                {workerDefaultPayRate && !useCustomPayRate && (
                  <div className="p-2 bg-muted rounded-md">
                    <p className="text-xs text-muted-foreground">Default Hourly Rate</p>
                    <p className="text-sm font-semibold">
                      ${Number(workerDefaultPayRate).toFixed(2)} / hour
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Pay is calculated from clocked hours.
                    </p>
                  </div>
                )}

                <label className="flex items-center gap-2 cursor-pointer">
                  <Checkbox
                    checked={useCustomPayRate}
                    onCheckedChange={(checked) => {
                      const isCustom = !!checked;
                      setUseCustomPayRate(isCustom);
                      if (!isCustom && workerDefaultPayRate) {
                        setCustomPayRate(workerDefaultPayRate);
                      }
                    }}
                  />
                  <span className="text-sm">Custom hourly rate for this job</span>
                </label>
                {useCustomPayRate && (
                  <div className="max-w-[220px]">
                    <Label className="text-xs">Hourly Rate ($/hr)</Label>
                    <Input
                      type="number"
                      step="0.5"
                      min="0"
                      value={customPayRate}
                      onChange={(e) => setCustomPayRate(e.target.value)}
                      placeholder="18"
                      className="h-9"
                    />
                  </div>
                )}
              </div>
            )}

          </div>

          {/* Payment */}
          <div>
            <h3 id="section-payment" className="scroll-mt-4 text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Payment Method</h3>
            <Select value={form.paymentMethod} onValueChange={v => handleChange("paymentMethod", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="in_person">Cash / In-Person</SelectItem>
                <SelectItem value="cashapp">Cash App</SelectItem>
                <SelectItem value="zelle">Zelle</SelectItem>
                <SelectItem value="venmo">Venmo</SelectItem>
                <SelectItem value="check">Check</SelectItem>
                <SelectItem value="online">Charge via Stripe</SelectItem>
              </SelectContent>
            </Select>

            {/* Tip Amount for non-online payments */}
            {form.paymentMethod !== "online" && (
              <div className="mt-3">
                <Label>Tip Amount (optional)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.tipAmount || ""}
                  onChange={e => setForm(prev => ({ ...prev, tipAmount: e.target.value }))}
                  placeholder="0.00"
                  className="mt-1"
                />
                {form.tipAmount && parseFloat(form.tipAmount) > 0 && totalPrice > 0 && (
                  <div className="mt-2 rounded-lg border border-border bg-muted/30 p-3 space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Service</span>
                      <span>${totalPrice.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-emerald-600">
                      <span>Tip</span>
                      <span>${parseFloat(form.tipAmount).toFixed(2)}</span>
                    </div>
                    <Separator className="my-1" />
                    <div className="flex justify-between font-semibold">
                      <span>Total Collected</span>
                      <span className="text-primary">${(totalPrice + parseFloat(form.tipAmount)).toFixed(2)}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <h3 id="section-notes" className="scroll-mt-4 text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Notes</h3>
            <div className="space-y-3">
              <div>
                <Label>Customer Notes</Label>
                <Textarea
                  value={form.customerNotes}
                  onChange={e => handleChange("customerNotes", e.target.value)}
                  placeholder="Notes visible to customer..."
                  rows={2}
                />
              </div>
              <div>
                <Label>Internal Notes (admin only)</Label>
                <Textarea
                  value={form.internalNotes}
                  onChange={e => handleChange("internalNotes", e.target.value)}
                  placeholder="Private notes for staff..."
                  rows={2}
                />
              </div>
            </div>
          </div>

          {/* Review + Submit (sticky) */}
          <div className="sticky bottom-0 -mx-6 px-6 pt-3 pb-4 bg-background/95 backdrop-blur border-t border-border space-y-3">
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm space-y-1">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Customer</span>
                <span className="font-medium text-right truncate">
                  {form.firstName || form.lastName ? `${form.firstName} ${form.lastName}`.trim() : "—"}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Service</span>
                <span className="font-medium text-right truncate">
                  {serviceTypes.find(t => t.id === form.serviceType)?.label || "—"}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Date &amp; Time</span>
                <span className="font-medium text-right">
                  {form.scheduledDate ? format(form.scheduledDate, "EEE, MMM d") : "—"}
                  {form.scheduledTime ? ` · ${formatTime12h(form.scheduledTime)}` : ""}
                </span>
              </div>
              <Separator className="my-1" />
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Total</span>
                <span className="font-semibold text-primary">${totalPrice.toFixed(2)}</span>
              </div>
              {requiredIssues.length > 0 && (
                <button
                  type="button"
                  onClick={focusFirstIssue}
                  className="text-xs text-destructive underline underline-offset-2"
                >
                  Missing: {requiredIssues.map(i => i.label).join(", ")}
                </button>
              )}
            </div>
            <Button className="w-full h-12" size="lg" onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating Booking...
              </>
            ) : (
              <>
                <Plus className="mr-2 h-4 w-4" />
                Create Booking {totalPrice > 0 ? `— $${totalPrice.toFixed(2)}` : ""}
              </>
            )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
