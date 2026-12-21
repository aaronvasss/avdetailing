import { Suspense, lazy, useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { useRoleCheck } from "@/hooks/useRoleCheck";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminOverviewTab } from "@/components/admin/AdminOverviewTab";
import { AdminCalendarView } from "@/components/admin/AdminCalendarView";
import { AdminBookingsTab } from "@/components/admin/AdminBookingsTab";
import { AdminAppointmentsTab } from "@/components/admin/AdminAppointmentsTab";
import { AdminClientsTab } from "@/components/admin/AdminClientsTab";
import { AdminMembershipsTab } from "@/components/admin/AdminMembershipsTab";
import { AdminQuotesTab } from "@/components/admin/AdminQuotesTab";
import { AdminNotificationsTab } from "@/components/admin/AdminNotificationsTab";
import { AdminServicesTab } from "@/components/admin/AdminServicesTab";
import { AdminAnalyticsTab } from "@/components/admin/AdminAnalyticsTab";
import { AdminMessagesTab } from "@/components/admin/AdminMessagesTab";
import { AdminRemindersTab } from "@/components/admin/AdminRemindersTab";
import { AdminSmsDebugTab } from "@/components/admin/AdminSmsDebugTab";
import { AdminSettingsTab } from "@/components/admin/AdminSettingsTab";
import { AdminDataAuditTab } from "@/components/admin/AdminDataAuditTab";
import { AdminBookingModal } from "@/components/account/AdminBookingModal";
import { Loader2, ShieldAlert, Calendar, Clock, MapPin, Phone, Mail, Camera, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { PhotoUploader } from "@/components/photos/PhotoUploader";
import { PhotoGallery } from "@/components/photos/PhotoGallery";
import { usePhotoUpload } from "@/hooks/usePhotoUpload";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SEOHead } from "@/components/seo/SEOHead";
import { formatTime12h, parseDateString } from "@/lib/time-format";
import { signInReturnUrl } from "@/lib/auth-return";
import { ADMIN_TABS, DEFAULT_ADMIN_TAB, adminTabFromParam, adminMenuTab, visibleAdminTabs } from "@/lib/admin-tabs";

// Screens moved from the former account-page admin dashboard; loaded only when opened.
const AppointmentsTab = lazy(() => import("@/components/account/AppointmentsTab").then((m) => ({ default: m.AppointmentsTab })));
const AccountAnalyticsTab = lazy(() => import("@/components/account/AccountAnalyticsTab").then((m) => ({ default: m.AccountAnalyticsTab })));
const AdminTeamChatTab = lazy(() => import("@/components/admin/AdminTeamChatTab").then((m) => ({ default: m.AdminTeamChatTab })));
const AdminTeamTrackingTab = lazy(() => import("@/components/admin/AdminTeamTrackingTab").then((m) => ({ default: m.AdminTeamTrackingTab })));
const AdminPayrollTab = lazy(() => import("@/components/admin/AdminPayrollTab").then((m) => ({ default: m.AdminPayrollTab })));
const AdminProfitTab = lazy(() => import("@/components/admin/AdminProfitTab").then((m) => ({ default: m.AdminProfitTab })));
const AdminErrorLogsTab = lazy(() => import("@/components/admin/AdminErrorLogsTab").then((m) => ({ default: m.AdminErrorLogsTab })));

interface BookingDetails {
  id: string;
  scheduled_date: string;
  scheduled_time: string;
  status: string;
  payment_status: string;
  total_price: number;
  vehicle_type: string;
  service_address: string;
  service_city: string;
  guest_name: string | null;
  guest_phone: string | null;
  guest_email?: string | null;
  user_id: string | null;
  services: { name: string } | null;
  profiles: { full_name: string; phone: string; email?: string } | null;
}

export default function AdminPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedBookingId = searchParams.get("booking");
  const { isAdmin, isStaff, isLoading, user, role } = useRoleCheck();
  const [currentTab, setCurrentTabState] = useState(DEFAULT_ADMIN_TAB);
  // Keep the open tab in the address so old links, reloads and Back land on the same screen.
  const setCurrentTab = (tab: string) => {
    setCurrentTabState(tab);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("tab", tab);
      return next;
    }, { replace: true });
  };
  const [newBookingOpen, setNewBookingOpen] = useState(false);
  const [bookingRefreshKey, setBookingRefreshKey] = useState(0);
  const [selectedBooking, setSelectedBooking] = useState<BookingDetails | null>(null);
  const [linkedBookingUnavailable, setLinkedBookingUnavailable] = useState(false);
  const [replyPhone, setReplyPhone] = useState<string | null>(null);
  const [replyMessage, setReplyMessage] = useState("");
  const [sendingSms, setSendingSms] = useState(false);
  const [bookingPhotos, setBookingPhotos] = useState<any[]>([]);
  const { getBookingPhotos, deletePhoto } = usePhotoUpload();

  useEffect(() => {
    if (!isLoading && !user) {
      navigate(signInReturnUrl(location.pathname + location.search + location.hash), { replace: true });
    }
  }, [isLoading, user, navigate, location.pathname, location.search, location.hash]);

  useEffect(() => {
    if (isLoading || !user || !isStaff || !linkedBookingId) return;
    setLinkedBookingUnavailable(false);
    setSelectedBooking(null);
    setBookingPhotos([]);
    setCurrentTabState("appointments");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(linkedBookingId)) {
      setLinkedBookingUnavailable(true);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase.from("bookings").select("*, services(name)").eq("id", linkedBookingId).maybeSingle();
        if (cancelled) return;
        if (error || !data) { setLinkedBookingUnavailable(true); return; }
        setSelectedBooking({ ...data, profiles: null } as BookingDetails);
      } catch {
        if (!cancelled) setLinkedBookingUnavailable(true);
      }
    })();
    return () => { cancelled = true; };
  }, [isLoading, user, isStaff, linkedBookingId]);

  useEffect(() => {
    if (!isLoading) {
      const requested = adminTabFromParam(searchParams.get("tab"), isAdmin);
      if (requested) setCurrentTabState(requested);
    }
    if (!linkedBookingId) setLinkedBookingUnavailable(false);
  }, [searchParams, linkedBookingId, isLoading, isAdmin]);

  const getCustomerName = (booking: BookingDetails) => {
    return booking.guest_name || booking.profiles?.full_name || "Unknown";
  };

  const getCustomerPhone = (booking: BookingDetails) => {
    return booking.profiles?.phone || booking.guest_phone || null;
  };

  const getCustomerEmail = (booking: BookingDetails) => {
    return booking.profiles?.email || booking.guest_email || null;
  };

  const handleViewBooking = async (booking: any) => {
    setSelectedBooking(booking);
    // Load photos for this booking
    const photos = await getBookingPhotos(booking.id);
    setBookingPhotos(photos);
  };

  const handlePhotosChange = async () => {
    if (selectedBooking) {
      const photos = await getBookingPhotos(selectedBooking.id);
      setBookingPhotos(photos);
    }
  };

  const handleDeletePhoto = async (photo: any) => {
    if (!photo.id) return;
    const success = await deletePhoto("booking-photos", photo.storage_path, photo.id);
    if (success) {
      setBookingPhotos((prev) => prev.filter((p) => p.id !== photo.id));
    }
  };

  const handleTextCustomer = (phone: string) => {
    setReplyPhone(phone);
  };

  const sendSms = async () => {
    if (!replyPhone || !replyMessage.trim()) return;
    setSendingSms(true);
    try {
      const { error } = await supabase.functions.invoke("send-sms", {
        body: { to: replyPhone, message: replyMessage },
      });
      if (error) throw error;
      toast.success("SMS sent successfully!");
      setReplyMessage("");
      setReplyPhone(null);
    } catch (err) {
      console.error("Error sending SMS:", err);
      toast.error("Failed to send SMS");
    } finally {
      setSendingSms(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (!isStaff) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="py-12 text-center">
            <ShieldAlert className="h-16 w-16 mx-auto text-destructive mb-4" />
            <h2 className="text-2xl font-bold mb-2">Access Denied</h2>
            <p className="text-muted-foreground mb-6">
              You don't have permission to access the admin dashboard.
            </p>
            <Button onClick={() => navigate("/account")}>
              Go to My Account
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const renderTab = () => {
    switch (currentTab) {
      case "overview":
        return (
          <AdminOverviewTab 
            isAdmin={isAdmin} 
            onViewBooking={handleViewBooking}
            onTextCustomer={handleTextCustomer}
            onNavigateTab={setCurrentTab}
          />
        );
      case "calendar":
        return <AdminCalendarView isAdmin={isAdmin} />;
      case "bookings":
        return <AdminBookingsTab isAdmin={isAdmin} />;
      case "appointments":
        return <AdminAppointmentsTab isAdmin={isAdmin} />;
      case "clients":
        return <AdminClientsTab />;
      case "memberships":
        return isAdmin ? <AdminMembershipsTab /> : null;
      case "quotes":
        return <AdminQuotesTab />;
      case "notifications":
        return <AdminNotificationsTab onNavigateTab={setCurrentTab} />;
      case "services":
        return isAdmin ? <AdminServicesTab /> : null;
      case "analytics":
        return isAdmin ? <AdminAnalyticsTab isAdmin={isAdmin} /> : null;
      case "messages":
        return <AdminMessagesTab />;
      case "reminders":
        return <AdminRemindersTab />;
      case "advanced":
      case "sms-debug":
        return isAdmin ? <AdminSmsDebugTab /> : null;
      case "data-audit":
        return isAdmin ? <AdminDataAuditTab /> : null;
      case "settings":
        return isAdmin ? <AdminSettingsTab /> : null;
      case "booking-calendar":
        return isAdmin ? <AppointmentsTab userId={user?.id} isAdmin onAdminBook={() => setNewBookingOpen(true)} defaultView="calendar" /> : null;
      case "appointment-list":
        return isAdmin ? <AppointmentsTab userId={user?.id} isAdmin onAdminBook={() => setNewBookingOpen(true)} defaultView="list" /> : null;
      case "analytics-summary":
        return isAdmin ? <AccountAnalyticsTab /> : null;
      case "team-chat":
        return isAdmin ? <AdminTeamChatTab /> : null;
      case "payroll":
        return isAdmin ? <AdminPayrollTab /> : null;
      case "team-tracking":
        return isAdmin ? <AdminTeamTrackingTab /> : null;
      case "profit":
        return isAdmin ? <AdminProfitTab onNavigateTab={setCurrentTab} /> : null;
      case "error-logs":
        return isAdmin ? <AdminErrorLogsTab /> : null;
      default:
        return null;
    }
  };

  const inAdvanced = adminMenuTab(currentTab) === "advanced";
  const advancedTab = currentTab === "advanced" ? "sms-debug" : currentTab;
  const activeTab = ADMIN_TABS.find((tab) => tab.id === (inAdvanced ? "advanced" : currentTab));

  return (
    <>
      <SEOHead title="Admin" description="Private page." path="/admin" noIndex />
      <AdminLayout 
        currentTab={currentTab} 
        onTabChange={setCurrentTab}
        isAdmin={isAdmin}
        userName={user?.email}
        headerAction={
          <Button size="sm" onClick={() => setNewBookingOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            <span className="hidden sm:inline">New Booking</span>
            <span className="sm:hidden">New</span>
          </Button>
        }
      >
        <div className="mb-6">
          <h1 className="text-2xl font-bold">{activeTab?.title ?? "Admin Dashboard"}</h1>
          <p className="text-sm text-muted-foreground mt-1">{activeTab?.description}</p>
        </div>
        {linkedBookingUnavailable && <div role="alert" className="mb-6 border border-border rounded-md p-4 space-y-2">
          <p>This appointment is unavailable or could not be loaded. You can find other appointments in the admin list.</p>
          <Button variant="outline" onClick={() => navigate("/admin?tab=appointments", { replace: true })}>Open appointment list</Button>
        </div>}
        <div key={bookingRefreshKey}>
          <Suspense fallback={<div className="flex items-center justify-center py-24 text-muted-foreground"><Loader2 className="h-6 w-6 animate-spin" /></div>}>
            {inAdvanced && isAdmin ? (
              <Tabs value={advancedTab} onValueChange={setCurrentTab}>
                <TabsList aria-label="Advanced tools" className="h-auto flex flex-wrap justify-start">
                  {visibleAdminTabs(isAdmin).filter(tab => tab.parent === "advanced").map(tab => (
                    <TabsTrigger key={tab.id} value={tab.id} className="min-h-11">{tab.label}</TabsTrigger>
                  ))}
                </TabsList>
                <TabsContent value={advancedTab}>{renderTab()}</TabsContent>
              </Tabs>
            ) : renderTab()}
          </Suspense>
        </div>
      </AdminLayout>

      <AdminBookingModal
        open={newBookingOpen}
        onOpenChange={setNewBookingOpen}
        onSuccess={() => setBookingRefreshKey(k => k + 1)}
      />

      {/* Booking Details Dialog */}
      <Dialog open={!!selectedBooking} onOpenChange={() => { setSelectedBooking(null); setBookingPhotos([]); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Booking Details</DialogTitle>
          </DialogHeader>
          {selectedBooking && (
            <div className="space-y-4">
              <div className="grid gap-2">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span>{format(parseDateString(selectedBooking.scheduled_date), "EEEE, MMMM d, yyyy")}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span>{formatTime12h(selectedBooking.scheduled_time)} Central Time</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <a 
                    href={`https://maps.google.com/?q=${encodeURIComponent(`${selectedBooking.service_address}, ${selectedBooking.service_city}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    {selectedBooking.service_address}, {selectedBooking.service_city}
                  </a>
                </div>
                {getCustomerPhone(selectedBooking) && (
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <a href={`tel:${getCustomerPhone(selectedBooking)}`} className="text-primary hover:underline">
                      {getCustomerPhone(selectedBooking)}
                    </a>
                  </div>
                )}
                {getCustomerEmail(selectedBooking) && (
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <a href={`mailto:${getCustomerEmail(selectedBooking)}`} className="text-primary hover:underline">
                      {getCustomerEmail(selectedBooking)}
                    </a>
                  </div>
                )}
              </div>
              <div className="border-t pt-4 space-y-2">
                <div className="flex justify-between">
                  <span>Customer</span>
                  <span className="font-medium">{getCustomerName(selectedBooking)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Service</span>
                  <span className="font-medium">{selectedBooking.services?.name || "Detailing"}</span>
                </div>
                <div className="flex justify-between">
                  <span>Status</span>
                  <span className="font-medium">{selectedBooking.status === "pending" ? "Pending confirmation" : selectedBooking.status}</span>
                </div>
                <div className="flex justify-between">
                  <span>Vehicle</span>
                  <span>{selectedBooking.vehicle_type}</span>
                </div>
                {isAdmin && (
                  <div className="flex justify-between">
                    <span>Total</span>
                    <span className="font-bold">${selectedBooking.total_price?.toFixed(2)}</span>
                  </div>
                )}
              </div>

              {/* Photos Section */}
              {isAdmin && (
                <div className="border-t pt-4">
                  <h4 className="font-medium flex items-center gap-2 mb-3">
                    <Camera className="h-4 w-4" />
                    Photos
                  </h4>
                  <Tabs defaultValue="before" className="w-full">
                    <TabsList className="grid w-full grid-cols-2 mb-3">
                      <TabsTrigger value="before">
                        Before ({bookingPhotos.filter(p => p.photoType === "before").length})
                      </TabsTrigger>
                      <TabsTrigger value="after">
                        After ({bookingPhotos.filter(p => p.photoType === "after").length})
                      </TabsTrigger>
                    </TabsList>
                    <TabsContent value="before" className="space-y-3">
                      <PhotoUploader
                        bucket="booking-photos"
                        bookingId={selectedBooking.id}
                        photoType="before"
                        onUploadComplete={handlePhotosChange}
                        maxFiles={10}
                        compact
                      />
                      {bookingPhotos.filter(p => p.photoType === "before").length > 0 && (
                        <PhotoGallery
                          photos={bookingPhotos.filter(p => p.photoType === "before")}
                          onDelete={handleDeletePhoto}
                          editable
                          showType={false}
                          columns={4}
                        />
                      )}
                    </TabsContent>
                    <TabsContent value="after" className="space-y-3">
                      <PhotoUploader
                        bucket="booking-photos"
                        bookingId={selectedBooking.id}
                        photoType="after"
                        onUploadComplete={handlePhotosChange}
                        maxFiles={10}
                        compact
                      />
                      {bookingPhotos.filter(p => p.photoType === "after").length > 0 && (
                        <PhotoGallery
                          photos={bookingPhotos.filter(p => p.photoType === "after")}
                          onDelete={handleDeletePhoto}
                          editable
                          showType={false}
                          columns={4}
                        />
                      )}
                    </TabsContent>
                  </Tabs>
                </div>
              )}
              <div className="border-t pt-4 flex gap-2">
                {getCustomerPhone(selectedBooking) && (
                  <Button 
                    variant="outline" 
                    className="flex-1"
                    onClick={() => {
                      setReplyPhone(getCustomerPhone(selectedBooking));
                      setSelectedBooking(null);
                    }}
                  >
                    Text Customer
                  </Button>
                )}
                <Button 
                  variant="default" 
                  className="flex-1"
                  onClick={() => setSelectedBooking(null)}
                >
                  Close
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* SMS Reply Dialog */}
      <Dialog open={!!replyPhone} onOpenChange={() => setReplyPhone(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Send SMS to {replyPhone}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <textarea
              value={replyMessage}
              onChange={(e) => setReplyMessage(e.target.value)}
              placeholder="Type your message..."
              className="w-full min-h-[120px] p-3 rounded-md border bg-background resize-none focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                className="flex-1"
                onClick={() => setReplyPhone(null)}
              >
                Cancel
              </Button>
              <Button 
                className="flex-1"
                onClick={sendSms}
                disabled={!replyMessage.trim() || sendingSms}
              >
                {sendingSms ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Send
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
