import { ReactNode, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import {
  LayoutDashboard,
  Calendar,
  CalendarDays,
  Clock,
  MessageSquare,
  Bell,
  TestTube,
  Users,
  BarChart3,
  Menu,
  ChevronDown,
  LogOut,
  Car,
  Shield,
  ShieldCheck,
  Settings,
  ClipboardCheck,
  ListChecks,
  Wallet,
  Navigation,
  Bug,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { getActiveAlertCount } from "./AdminNotificationsTab";
import { ADMIN_CUSTOMER_VIEW_URL, adminMenuSections, adminMenuTab } from "@/lib/admin-tabs";

interface AdminLayoutProps {
  children: ReactNode;
  currentTab: string;
  onTabChange: (tab: string) => void;
  isAdmin: boolean;
  userName?: string;
  headerAction?: ReactNode;
}

const navIcons: Record<string, React.ReactNode> = {
  overview: <LayoutDashboard className="h-4 w-4" />,
  calendar: <CalendarDays className="h-4 w-4" />,
  bookings: <Calendar className="h-4 w-4" />,
  appointments: <Clock className="h-4 w-4" />,
  clients: <Users className="h-4 w-4" />,
  memberships: <Users className="h-4 w-4" />,
  quotes: <MessageSquare className="h-4 w-4" />,
  notifications: <Bell className="h-4 w-4" />,
  services: <Car className="h-4 w-4" />,
  analytics: <BarChart3 className="h-4 w-4" />,
  messages: <MessageSquare className="h-4 w-4" />,
  reminders: <Bell className="h-4 w-4" />,
  "sms-debug": <TestTube className="h-4 w-4" />,
  "data-audit": <ClipboardCheck className="h-4 w-4" />,
  advanced: <Shield className="h-4 w-4" />,
  settings: <Settings className="h-4 w-4" />,
  "booking-calendar": <CalendarDays className="h-4 w-4" />,
  "appointment-list": <ListChecks className="h-4 w-4" />,
  "analytics-summary": <BarChart3 className="h-4 w-4" />,
  "team-chat": <MessageSquare className="h-4 w-4" />,
  payroll: <Wallet className="h-4 w-4" />,
  "team-tracking": <Navigation className="h-4 w-4" />,
  "error-logs": <Bug className="h-4 w-4" />,
};

export function AdminLayout({ 
  children, 
  currentTab, 
  onTabChange, 
  isAdmin,
  userName,
  headerAction
}: AdminLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [closedSections, setClosedSections] = useState<Record<string, boolean>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("av-admin-menu-sections") || "{}");
      return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
    }
    catch { return {}; }
  });
  const activeMenuTab = adminMenuTab(currentTab);
  const groups = adminMenuSections(isAdmin);
  const activeSection = groups.find(group => group.items.some(item => item.id === activeMenuTab))?.section;
  const toggleSection = (section: string) => {
    if (section === activeSection) return;
    setClosedSections(prev => {
      const next = { ...prev, [section]: !prev[section] };
      try { localStorage.setItem("av-admin-menu-sections", JSON.stringify(next)); } catch { /* Storage may be unavailable. */ }
      return next;
    });
  };
  const [quotesAttentionCount, setQuotesAttentionCount] = useState(0);
  const [alertCount, setAlertCount] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      const c = await getActiveAlertCount();
      if (!cancelled) setAlertCount(c);
    };
    refresh();
    const interval = setInterval(refresh, 5 * 60 * 1000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [currentTab]);

  useEffect(() => {
    let cancelled = false;
    const fetchAttention = async () => {
      const { data } = await supabase
        .from("quotes")
        .select("id, status, created_at, expires_at")
        .in("status", ["pending", "quoted"]);
      if (cancelled || !data) return;
      const now = Date.now();
      const followups = JSON.parse(localStorage.getItem("quote_followups") || "{}");
      const count = data.filter((q: any) => {
        const ageDays = (now - new Date(q.created_at).getTime()) / 86400000;
        const expiresInDays = q.expires_at
          ? (new Date(q.expires_at).getTime() - now) / 86400000
          : null;
        const noFollowup = !followups[q.id];
        const stalePending = q.status === "pending" && ageDays >= 3 && noFollowup;
        const expiringSoon = expiresInDays !== null && expiresInDays <= 2 && expiresInDays >= 0;
        return stalePending || expiringSoon;
      }).length;
      setQuotesAttentionCount(count);
    };
    fetchAttention();
    const interval = setInterval(fetchAttention, 60_000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [currentTab]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    toast.success("Logged out successfully");
    navigate("/");
  };


  const renderMenu = (menuId: string) => (
          <nav className="flex flex-col gap-1 p-4">
            {groups.map(group => {
              const open = group.section === activeSection || !closedSections[group.section];
              return <section key={group.section}>
                <h2><button type="button" aria-expanded={open} aria-controls={`${menuId}-${group.section}`}
                  onClick={() => toggleSection(group.section)}
                  className="flex min-h-11 w-full items-center justify-between px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {group.section}<ChevronDown className={cn("h-3 w-3 transition-transform", !open && "-rotate-90")} />
                </button></h2>
                <div id={`${menuId}-${group.section}`} hidden={!open} className={cn("flex-col gap-1", open ? "flex" : "hidden")}>
            {group.items.map((item) => (
              <button
                key={item.id}
                aria-current={activeMenuTab === item.id ? "page" : undefined}
                onClick={() => {
                  onTabChange(item.id);
                  setSidebarOpen(false);
                }}
                className={cn(
                  "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  activeMenuTab === item.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {navIcons[item.id]}
                <span className="flex-1 text-left">{item.label}</span>
                {item.id === "quotes" && quotesAttentionCount > 0 && (
                  <Badge variant="destructive" className="h-5 min-w-[20px] px-1.5 text-[10px]">
                    {quotesAttentionCount}
                  </Badge>
                )}
                {item.id === "notifications" && alertCount > 0 && (
                  <Badge variant="destructive" className="h-5 min-w-[20px] px-1.5 text-[10px]">
                    {alertCount}
                  </Badge>
                )}
              </button>
            ))}
                </div>
              </section>;
            })}

            <div className="mt-6 mb-4 px-3">
              <h2 className="text-xs font-semibold uppercase text-muted-foreground tracking-wider">
                Quick Links
              </h2>
            </div>
            <Link
              to={isAdmin ? ADMIN_CUSTOMER_VIEW_URL : "/account"}
              className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              onClick={() => setSidebarOpen(false)}
            >
              <Users className="h-4 w-4" />
              My Account
            </Link>
            <Link
              to="/"
              className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              onClick={() => setSidebarOpen(false)}
            >
              <Car className="h-4 w-4" />
              View Website
            </Link>
          </nav>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Top Header */}
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="flex h-16 items-center justify-between px-4 md:px-6">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden min-h-11 min-w-11"
              aria-label="Open admin menu"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <Link to="/" className="flex items-center gap-2">
              <Car className="h-6 w-6 text-primary" />
              <span className="font-bold text-lg hidden sm:inline">AV Detailing</span>
            </Link>
            <Badge variant="outline" className="gap-1 hidden sm:flex">
              {isAdmin ? (
                <>
                  <ShieldCheck className="h-3 w-3 text-primary" />
                  Admin
                </>
              ) : (
                <>
                  <Shield className="h-3 w-3" />
                  Staff
                </>
              )}
            </Badge>
          </div>

          <div className="flex items-center gap-4">
            {headerAction}
            <span className="text-sm text-muted-foreground hidden md:inline">
              {userName}
            </span>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside className="hidden md:block w-64 shrink-0 border-r bg-card">
          <div className="sticky top-16 max-h-[calc(100dvh-4rem)] overflow-y-auto">{renderMenu("desktop")}</div>
        </aside>
        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetContent side="left" className="w-72 max-w-[90vw] overflow-y-auto p-0 pt-12">
            <SheetTitle className="sr-only">Admin menu</SheetTitle>
            <SheetDescription className="sr-only">Choose an admin screen.</SheetDescription>
            {renderMenu("mobile")}
          </SheetContent>
        </Sheet>

        {/* Main Content */}
        <main className="min-w-0 flex-1 p-4 md:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
