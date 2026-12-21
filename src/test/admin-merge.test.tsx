import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import AdminPage from "@/pages/AdminPage";
import AccountPage from "@/pages/AccountPage";
import { ADMIN_TABS, LEGACY_ACCOUNT_ADMIN_TABS, adminTabFromParam, adminUrlForAccountSearch, visibleAdminTabs, adminMenuSections } from "@/lib/admin-tabs";

type Auth = { user: null | { id: string; email: string }; role: string; roles: string[]; loading: boolean; isAdmin: boolean; isStaff: boolean; isManager: boolean; isMarketing: boolean };
const signedIn = (role: string): Auth => ({
  user: { id: "mock-user", email: "mock@example.test" }, role, roles: [role], loading: false,
  isAdmin: role === "admin", isStaff: ["admin", "manager", "staff"].includes(role), isManager: ["admin", "manager"].includes(role), isMarketing: false,
});
const mocks = vi.hoisted(() => ({ auth: null as unknown as Auth }));
const { stub } = vi.hoisted(() => ({ stub: (name: string) => () => <div data-testid="screen">{name}</div> }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => mocks.auth }));

vi.mock("@/integrations/supabase/client", () => {
  const chain: any = new Proxy(function () {}, {
    get: (_t, prop) => (prop === "then" ? (resolve: (v: unknown) => void) => resolve({ data: null, error: null }) : chain),
    apply: () => chain,
  });
  return { supabase: { from: () => chain, functions: { invoke: async () => ({ data: null, error: null }) }, auth: { signOut: async () => ({}) } } };
});
vi.mock("@/components/seo/SEOHead", () => ({ SEOHead: () => null }));
vi.mock("@/hooks/usePhotoUpload", () => ({ usePhotoUpload: () => ({ getBookingPhotos: async () => [], deletePhoto: async () => true }) }));
vi.mock("@/components/account/AdminBookingModal", () => ({ AdminBookingModal: () => null }));

vi.mock("@/components/admin/AdminOverviewTab", () => ({ AdminOverviewTab: stub("overview") }));
vi.mock("@/components/admin/AdminCalendarView", () => ({ AdminCalendarView: stub("calendar") }));
vi.mock("@/components/admin/AdminBookingsTab", () => ({ AdminBookingsTab: stub("bookings") }));
vi.mock("@/components/admin/AdminAppointmentsTab", () => ({ AdminAppointmentsTab: stub("appointments") }));
vi.mock("@/components/admin/AdminClientsTab", () => ({ AdminClientsTab: stub("clients") }));
vi.mock("@/components/admin/AdminMembershipsTab", () => ({ AdminMembershipsTab: stub("memberships") }));
vi.mock("@/components/admin/AdminQuotesTab", () => ({ AdminQuotesTab: stub("quotes") }));
vi.mock("@/components/admin/AdminNotificationsTab", () => ({ AdminNotificationsTab: stub("notifications"), getActiveAlertCount: async () => 0 }));
vi.mock("@/components/admin/AdminServicesTab", () => ({ AdminServicesTab: stub("services") }));
vi.mock("@/components/admin/AdminAnalyticsTab", () => ({ AdminAnalyticsTab: stub("analytics") }));
vi.mock("@/components/admin/AdminMessagesTab", () => ({ AdminMessagesTab: stub("messages") }));
vi.mock("@/components/admin/AdminRemindersTab", () => ({ AdminRemindersTab: stub("reminders") }));
vi.mock("@/components/admin/AdminSmsDebugTab", () => ({ AdminSmsDebugTab: stub("sms-debug") }));
vi.mock("@/components/admin/AdminDataAuditTab", () => ({ AdminDataAuditTab: stub("data-audit") }));
vi.mock("@/components/admin/AdminSettingsTab", () => ({ AdminSettingsTab: stub("settings") }));
vi.mock("@/components/account/AppointmentsTab", () => ({
  AppointmentsTab: ({ isAdmin, defaultView }: { isAdmin?: boolean; defaultView?: string }) =>
    <div data-testid="screen">{isAdmin ? (defaultView === "calendar" ? "booking-calendar" : "appointment-list") : "customer-appointments"}</div>,
}));
vi.mock("@/components/account/AccountAnalyticsTab", () => ({ AccountAnalyticsTab: stub("analytics-summary") }));
vi.mock("@/components/admin/AdminTeamChatTab", () => ({ AdminTeamChatTab: stub("team-chat") }));
vi.mock("@/components/admin/AdminPayrollTab", () => ({ AdminPayrollTab: stub("payroll") }));
vi.mock("@/components/admin/AdminTeamTrackingTab", () => ({ AdminTeamTrackingTab: stub("team-tracking") }));
vi.mock("@/components/admin/AdminProfitTab", () => ({ AdminProfitTab: stub("profit") }));
vi.mock("@/components/admin/AdminErrorLogsTab", () => ({ AdminErrorLogsTab: stub("error-logs") }));

function Location() { const l = useLocation(); return <output data-testid="location">{l.pathname + l.search}</output>; }
function renderApp(entry: string) {
  window.history.replaceState(null, "", entry); // AccountPage reads window.location for ?view / ?tab
  render(<MemoryRouter initialEntries={[entry]}><Routes>
    <Route path="/admin" element={<ProtectedRoute requiredRole="admin"><AdminPage /><Location /></ProtectedRoute>} />
    <Route path="/account" element={<ProtectedRoute requiredRole={["customer", "admin"]}><AccountPage /></ProtectedRoute>} />
    <Route path="/unauthorized" element={<div>Denied</div>} />
    <Route path="/auth" element={<div>Sign in</div>} />
  </Routes></MemoryRouter>);
}

beforeEach(() => { cleanup(); localStorage.clear(); mocks.auth = signedIn("admin"); });

const OLD_ADMIN_PAGE_TABS = ["overview", "calendar", "bookings", "appointments", "clients", "memberships", "quotes", "notifications", "services", "analytics", "messages", "reminders", "sms-debug", "data-audit", "settings"];
const OLD_ACCOUNT_DASHBOARD_TABS = ["dashboard", "calendar", "appointments", "customers", "memberships", "analytics", "team-chat", "payroll", "team-tracking", "error-logs", "settings"];

describe("single admin area", () => {
  it("groups every screen in the requested order", () => {
    expect(adminMenuSections(true).map(g => [g.section, g.items.map(t => t.label)])).toEqual([
      ["Today", ["Overview", "Calendar", "Booking Calendar"]],
      ["Jobs", ["Appointments", "Appointment List", "Bookings", "Quotes"]],
      ["Customers", ["Clients", "Memberships", "Messages", "Reminders"]],
      ["Team", ["Team & Payroll", "Team Tracking", "Team Chat"]],
      ["Money", ["Analytics", "Analytics Summary", "Profit"]],
      ["Settings", ["Services", "Notifications", "Business Settings", "Advanced"]],
    ]);
    expect(OLD_ACCOUNT_DASHBOARD_TABS.every((old) => ADMIN_TABS.some((t) => t.id === LEGACY_ACCOUNT_ADMIN_TABS[old]))).toBe(true);
    expect(new Set(ADMIN_TABS.map((t) => t.id)).size).toBe(ADMIN_TABS.length);
  });

  it.each(OLD_ADMIN_PAGE_TABS)("opens the existing /admin tab %s", async (tab) => {
    renderApp(`/admin?tab=${tab}`);
    await waitFor(() => expect(screen.getByTestId("screen")).toHaveTextContent(new RegExp(`^${tab}$`)));
  });

  it.each(OLD_ACCOUNT_DASHBOARD_TABS)("sends the old account admin link ?tab=%s to its screen in /admin", async (old) => {
    const target = LEGACY_ACCOUNT_ADMIN_TABS[old];
    renderApp(`/account?tab=${old}`);
    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent(`/admin?tab=${target}`));
    await waitFor(() => expect(screen.getByTestId("screen")).toHaveTextContent(new RegExp(`^${target}$`)));
  });

  it("lists Payroll and Team Tracking in the menu for an admin", async () => {
    renderApp("/admin");
    expect(await screen.findByRole("button", { name: "Team & Payroll" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Team Tracking" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Advanced" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Error Logs" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Team Chat" })).toBeInTheDocument();
  });

  it("lands an admin opening the account page on /admin", async () => {
    renderApp("/account");
    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent(/^\/admin$/));
    expect(screen.getByTestId("screen")).toHaveTextContent("overview");
  });

  it("still shows an admin their own customer view on request", async () => {
    renderApp("/account?view=client");
    await waitFor(() => expect(screen.getByTestId("screen")).toHaveTextContent("customer-appointments"));
    expect(screen.queryByTestId("location")).not.toBeInTheDocument();
  });

  it("does not redirect a customer away from the account page", async () => {
    mocks.auth = signedIn("customer");
    renderApp("/account?tab=payroll");
    await waitFor(() => expect(screen.getByTestId("screen")).toHaveTextContent("customer-appointments"));
  });
});

describe("admin area access", () => {
  it.each(["customer", "staff", "manager"])("keeps a signed-in %s out of /admin", async (role) => {
    mocks.auth = signedIn(role);
    renderApp("/admin?tab=payroll");
    await waitFor(() => expect(screen.getByText("Denied")).toBeInTheDocument());
    expect(screen.queryByTestId("screen")).not.toBeInTheDocument();
  });

  it("opens Profit for an admin and lists it under Money", async () => {
    renderApp("/admin?tab=profit");
    await waitFor(() => expect(screen.getByTestId("screen")).toHaveTextContent(/^profit$/));
    expect(screen.getByRole("button", { name: "Profit" })).toBeInTheDocument();
  });

  it.each(["customer", "staff", "manager"])("never shows the Profit tab to a signed-in %s", async (role) => {
    mocks.auth = signedIn(role);
    renderApp("/admin?tab=profit");
    await waitFor(() => expect(screen.getByText("Denied")).toBeInTheDocument());
    expect(screen.queryByTestId("screen")).not.toBeInTheDocument();
    expect(visibleAdminTabs(false).some((t) => t.id === "profit")).toBe(false);
  });

  it("sends a signed-out visitor to sign in", async () => {
    mocks.auth = { ...signedIn("customer"), user: null };
    renderApp("/admin");
    await waitFor(() => expect(screen.getByText("Sign in")).toBeInTheDocument());
  });

  it("keeps admin-only screens admin-only and staff screens as they were", () => {
    const staff = visibleAdminTabs(false).map((t) => t.id);
    expect(staff.sort()).toEqual(["overview", "calendar", "bookings", "appointments", "clients", "quotes", "notifications", "messages", "reminders"].sort());
    expect(adminMenuSections(false).map(g => g.section)).toEqual(["Today", "Jobs", "Customers", "Settings"]);
    for (const tab of ["payroll", "team-tracking", "team-chat", "error-logs", "settings", "memberships", "profit"]) {
      expect(adminTabFromParam(tab, false)).toBeNull();
      expect(adminTabFromParam(tab, true)).toBe(tab);
    }
    expect(adminTabFromParam("nope", true)).toBeNull();
    expect(adminUrlForAccountSearch("?tab=vehicles")).toBe("/admin");
  });
});


describe("grouped navigation", () => {
  it("opens Advanced and switches between all three unchanged tools", async () => {
    renderApp("/admin?tab=advanced");
    await waitFor(() => expect(screen.getByTestId("screen")).toHaveTextContent("sms-debug"));
    for (const [label, id] of [["Data Audit", "data-audit"], ["Error Logs", "error-logs"], ["SMS Debug", "sms-debug"]]) {
      fireEvent.mouseDown(screen.getByRole("tab", { name: label }), { button: 0, ctrlKey: false });
      await waitFor(() => expect(screen.getByTestId("screen")).toHaveTextContent(id));
      expect(screen.getByTestId("location")).toHaveTextContent(`/admin?tab=${id}`);
    }
  });
  it("remembers collapsed sections while the current section stays open", async () => {
    renderApp("/admin?tab=overview");
    fireEvent.click(screen.getByRole("button", { name: "Team" }));
    expect(screen.getByRole("button", { name: "Team" })).toHaveAttribute("aria-expanded", "false");
    expect(JSON.parse(localStorage.getItem("av-admin-menu-sections")!)).toEqual({ Team: true });
    cleanup();
    renderApp("/admin?tab=payroll");
    expect(screen.getByRole("button", { name: "Team" })).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("button", { name: "Team" }));
    expect(screen.getByRole("button", { name: "Team" })).toHaveAttribute("aria-expanded", "true");
  });
  it("closes the mobile drawer after selecting a screen", async () => {
    renderApp("/admin");
    fireEvent.click(screen.getByRole("button", { name: "Open admin menu" }));
    const dialog = screen.getByRole("dialog", { name: "Admin menu" });
    const { within } = await import("@testing-library/react");
    fireEvent.click(within(dialog).getByRole("button", { name: "Clients" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Admin menu" })).not.toBeInTheDocument());
    expect(screen.getByTestId("screen")).toHaveTextContent("clients");
  });
});
