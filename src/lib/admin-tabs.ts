/** Single registry of /admin tabs. Menu order = array order. `adminOnly` tabs are hidden
 *  from and never rendered for non-admin staff. */
export const ADMIN_SECTIONS = ["Today", "Jobs", "Customers", "Team", "Money", "Settings"] as const;
export type AdminSection = typeof ADMIN_SECTIONS[number];

export interface AdminTab {
  id: string;
  label: string;
  title: string;
  description: string;
  section: AdminSection;
  parent?: "advanced";
  adminOnly?: boolean;
}

export const ADMIN_TABS: AdminTab[] = [
  { id: "overview", label: "Overview", title: "Dashboard Overview", description: "Quick overview of today's schedule and key metrics", section: "Today" },
  { id: "calendar", label: "Calendar", title: "Calendar View", description: "Visual calendar with week and day views", section: "Today" },
  { id: "booking-calendar", label: "Booking Calendar", title: "Booking Calendar", description: "Month and week calendar with full booking details, tips and resend options", adminOnly: true, section: "Today" },
  { id: "appointments", label: "Appointments", title: "Appointments", description: "View all appointments with calendar export options", section: "Jobs" },
  { id: "appointment-list", label: "Appointment List", title: "Appointment List", description: "Upcoming and past appointments with full booking details", adminOnly: true, section: "Jobs" },
  { id: "bookings", label: "Bookings", title: "Manage Bookings", description: "View and manage all customer bookings", section: "Jobs" },
  { id: "quotes", label: "Quotes", title: "Quote Requests", description: "Boat, RV, and Aircraft quote requests with manual pricing", section: "Jobs" },
  { id: "clients", label: "Clients", title: "Client CRM", description: "Full client CRM with contact info, vehicles, booking history, and notes", section: "Customers" },
  { id: "memberships", label: "Memberships", title: "Membership Management", description: "Manage subscriptions, pause/cancel memberships, view renewals", adminOnly: true, section: "Customers" },
  { id: "messages", label: "Messages", title: "Customer Messages", description: "View and respond to customer SMS messages", section: "Customers" },
  { id: "reminders", label: "Reminders", title: "Appointment Reminders", description: "Send appointment reminders to customers", section: "Customers" },
  { id: "payroll", label: "Team & Payroll", title: "Team & Payroll", description: "Worker hours, pay rates and payroll", adminOnly: true, section: "Team" },
  { id: "team-tracking", label: "Team Tracking", title: "Team Tracking", description: "See where your team is working", adminOnly: true, section: "Team" },
  { id: "team-chat", label: "Team Chat", title: "Team Chat", description: "Message your team", adminOnly: true, section: "Team" },
  { id: "analytics", label: "Analytics", title: "Revenue Analytics", description: "Revenue trends, service popularity, and performance metrics", adminOnly: true, section: "Money" },
  { id: "analytics-summary", label: "Analytics Summary", title: "Analytics Summary", description: "The analytics view from the former account dashboard", adminOnly: true, section: "Money" },
  { id: "profit", label: "Profit", title: "Profit", description: "Scheduled revenue, job costs and profit, with what is still missing or estimated", adminOnly: true, section: "Money" },
  { id: "services", label: "Services", title: "Service & Pricing Control", description: "Edit service prices, durations, and enable/disable services", adminOnly: true, section: "Settings" },
  { id: "notifications", label: "Notifications", title: "Notifications Center", description: "Smart alerts for jobs, payments, quotes, and revenue", section: "Settings" },
  { id: "settings", label: "Business Settings", title: "Business Settings", description: "Manage phone numbers, emails, and business configuration", adminOnly: true, section: "Settings" },
  { id: "advanced", label: "Advanced", title: "Advanced", description: "Diagnostic and audit tools", adminOnly: true, section: "Settings" },
  { id: "sms-debug", label: "SMS Debug", title: "SMS Debug Tools", description: "Test and debug SMS functionality", adminOnly: true, section: "Settings", parent: "advanced" },
  { id: "data-audit", label: "Data Audit", title: "Data Audit", description: "Cross-check contacts against client records for missing addresses or phone numbers", adminOnly: true, section: "Settings", parent: "advanced" },
  { id: "error-logs", label: "Error Logs", title: "Error Logs", description: "Errors recorded by the app", adminOnly: true, section: "Settings", parent: "advanced" },
];

export const DEFAULT_ADMIN_TAB = "overview";

/** Old /account?tab=… admin dashboard sections → the /admin tab that now holds them. */
export const LEGACY_ACCOUNT_ADMIN_TABS: Record<string, string> = {
  dashboard: "overview",
  calendar: "booking-calendar",
  appointments: "appointment-list",
  customers: "clients",
  memberships: "memberships",
  analytics: "analytics-summary",
  "team-chat": "team-chat",
  payroll: "payroll",
  "team-tracking": "team-tracking",
  "error-logs": "error-logs",
  settings: "settings",
};

export function visibleAdminTabs(isAdmin: boolean): AdminTab[] {
  return ADMIN_TABS.filter((tab) => !tab.adminOnly || isAdmin);
}

/** The tab a `?tab=` value may open for this viewer, or null when unknown or not permitted. */
export function adminTabFromParam(param: string | null | undefined, isAdmin: boolean): string | null {
  if (!param) return null;
  return visibleAdminTabs(isAdmin).some((tab) => tab.id === param) ? param : null;
}

/** Where an admin opening the account page is sent. `search` is the account page's query string. */
export function adminUrlForAccountSearch(search: string): string {
  const legacy = new URLSearchParams(search).get("tab");
  const tab = legacy ? LEGACY_ACCOUNT_ADMIN_TABS[legacy] : undefined;
  return tab ? `/admin?tab=${tab}` : "/admin";
}

/** The customer view of the account page for someone who is also an admin. */
export const ADMIN_CUSTOMER_VIEW_URL = "/account?view=client";

/** Menu groups exclude Advanced children but retain their original permissions and URLs. */
export function adminMenuSections(isAdmin: boolean) {
  const tabs = visibleAdminTabs(isAdmin).filter(tab => !tab.parent);
  return ADMIN_SECTIONS.map(section => ({ section, items: tabs.filter(tab => tab.section === section) }))
    .filter(group => group.items.length > 0);
}

export function adminMenuTab(tabId: string): string {
  return ADMIN_TABS.find(tab => tab.id === tabId)?.parent ?? tabId;
}
