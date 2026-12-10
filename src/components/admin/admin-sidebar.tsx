"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { fullLogout } from "@/lib/auth/client-logout";
import {
  LayoutDashboard,
  Package,
  Users,
  ClipboardList,
  FileText,
  Settings,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Truck,
  ShoppingCart,
  PackageCheck,
  UserSearch,
  Kanban,
  UserCog,
  Banknote,
  Bike,
  Undo2,
  Gift,
  FolderTree,
  UserCheck,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/admin/dashboard" },
  { icon: Package, label: "Products", href: "/admin/products" },
  { icon: FolderTree, label: "Categories", href: "/admin/categories" },
  { icon: Bike, label: "Vehicles", href: "/admin/vehicles" },
  { icon: Users, label: "Dealers", href: "/admin/dealers" },
  { icon: ClipboardList, label: "Orders", href: "/admin/orders" },
  { icon: FileText, label: "Invoices", href: "/admin/invoices" },
  { icon: Banknote, label: "Payments", href: "/admin/payments" },
  { icon: Undo2, label: "Refunds", href: "/admin/refunds" },
  { icon: Gift, label: "GST Schemes", href: "/admin/schemes" },
  { icon: Truck, label: "Vendors", href: "/admin/vendors" },
  { icon: UserCheck, label: "Vendor applications", href: "/admin/vendors/applications" },
];
const procurementItems = [
  { icon: ClipboardList, label: "Requests", href: "/admin/procurement/requests" },
  { icon: ShoppingCart, label: "Purchase Orders", href: "/admin/procurement/purchase-orders" },
  { icon: PackageCheck, label: "GRN", href: "/admin/procurement/grn" },
];
const crmItems = [
  { icon: UserSearch, label: "Leads", href: "/admin/crm/leads" },
  { icon: Kanban, label: "Pipeline", href: "/admin/crm/pipeline" },
];
const superAdminItems = [
  { icon: ShieldCheck, label: "Admins", href: "/admin/admins" },
  { icon: Settings, label: "Settings", href: "/admin/settings" },
];

const ICON_MAP: Record<string, any> = {
  "/admin/dashboard": LayoutDashboard,
  "/admin/dealers": Users,
  "/admin/orders": ClipboardList,
  "/admin/crm/leads": UserSearch,
  "/admin/crm/pipeline": Kanban,
  "/admin/products": Package,
  "/admin/vehicles": Bike,
  "/admin/procurement/grn": PackageCheck,
  "/admin/invoices": FileText,
  "/admin/payments": Banknote,
  "/admin/refunds": Undo2,
};

const STAFF_NAV: Record<string, { label: string; href: string }[]> = {
  SALES: [
    { label: "Dashboard", href: "/admin/dashboard" },
    { label: "Dealers", href: "/admin/dealers" },
    { label: "Orders", href: "/admin/orders" },
    { label: "Leads", href: "/admin/crm/leads" },
    { label: "Pipeline", href: "/admin/crm/pipeline" },
  ],
  MARKETING: [
    { label: "Dashboard", href: "/admin/dashboard" },
    { label: "Products", href: "/admin/products" },
    { label: "Leads", href: "/admin/crm/leads" },
    { label: "Pipeline", href: "/admin/crm/pipeline" },
  ],
  PRODUCTION: [
    { label: "Dashboard", href: "/admin/dashboard" },
    { label: "Orders", href: "/admin/orders" },
    { label: "Products", href: "/admin/products" },
    { label: "GRN", href: "/admin/procurement/grn" },
  ],
  ACCOUNTS: [
    { label: "Dashboard", href: "/admin/dashboard" },
    { label: "Orders", href: "/admin/orders" },
    { label: "Invoices", href: "/admin/invoices" },
    { label: "Payments", href: "/admin/payments" },
    { label: "Refunds", href: "/admin/refunds" },
  ],
};

const DEPT_COLORS: Record<string, string> = {
  SALES: "text-blue-400",
  MARKETING: "text-purple-400",
  PRODUCTION: "text-orange-400",
  ACCOUNTS: "text-green-400",
};
const DEPT_BG: Record<string, string> = {
  SALES: "bg-blue-500/10",
  MARKETING: "bg-purple-500/10",
  PRODUCTION: "bg-orange-500/10",
  ACCOUNTS: "bg-green-500/10",
};

interface Props {
  user: {
    name?: string | null;
    email?: string | null;
    role: string;
    isSuperAdmin?: boolean;
    department?: string | null;
  };
}

function NavSectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-3 pt-5 pb-2">
      <div className="h-px flex-1 bg-[var(--border-color)]" />
      <span className="text-[var(--text-muted)] text-12 font-semibold whitespace-nowrap">{children}</span>
      <div className="h-px flex-1 bg-[var(--border-color)]" />
    </div>
  );
}

export function AdminSidebar({ user }: Props) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    await fullLogout("/");
  };
  const isStaff = user.role === "STAFF";
  const staffNav = isStaff ? (STAFF_NAV[user.department || ""] ?? []) : [];

  const navLink = (href: string, label: string, Icon: any) => {
    // The most specific matching item wins, so /admin/vendors/applications doesn't also light up "Vendors".
    const longerMatch = navItems.some((n) => n.href.length > href.length && n.href.startsWith(href) && pathname.startsWith(n.href));
    const isActive = pathname === href || (href !== "/admin/dashboard" && pathname.startsWith(href) && !longerMatch);
    return (
      <Link
        key={href}
        href={href}
        onClick={() => setMobileOpen(false)}
        className={cn(
          "flex items-center gap-3 px-3 py-2.5 rounded-lg text-14 font-medium transition-colors duration-[var(--dur-2)]",
          isActive
            ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
            : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]"
        )}
      >
        <Icon
          size={17}
          className={cn(
            "flex-shrink-0 transition-colors",
            isActive ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
          )}
        />
        <span>{label}</span>
        </Link>
    );
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="p-5 border-b border-[var(--border-color)]">
        <Link href="/" className="flex flex-col items-center gap-2.5 text-center">
          <Image src="/motoxplus/logo.png" alt="MOTOXPLUS" width={60} height={60} className="object-contain" />
          <div>
            <div className="text-[var(--text-primary)] font-black text-sm leading-tight">
              MOTOX<span className="text-[var(--accent)]">PLUS</span>
            </div>
            <div className="text-[var(--text-muted)] text-12 leading-tight">India Private Limited</div>
            <div className="text-[var(--accent-text)] text-12 mt-1 font-semibold">
              {isStaff ? `${user.department} Portal` : user.isSuperAdmin ? "Super Admin" : "Admin Panel"}
            </div>
          </div>
        </Link>
      </div>

      {/* User badge */}
      <div className="px-4 pt-4 pb-2">
        <div className="glass border border-[var(--border-color)] rounded-xl p-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] flex items-center justify-center flex-shrink-0">
              <span className="text-[var(--accent-text)] font-semibold text-xs">
                {(user.name || "A").charAt(0).toUpperCase()}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[var(--text-primary)] font-semibold text-xs truncate">{user.name}</div>
              <div className="text-[var(--text-muted)] text-12 truncate">{user.email}</div>
            </div>
          </div>
          <div className="mt-2 flex">
            {isStaff ? (
              <span className={`text-12 font-bold px-2 py-0.5 rounded-full ${DEPT_COLORS[user.department || "SALES"]} ${DEPT_BG[user.department || "SALES"]}`}>
                {user.department}
              </span>
            ) : (
              <span className={`text-12 uppercase font-bold px-2 py-0.5 rounded-full ${user.isSuperAdmin ? "text-red-400 bg-red-500/10" : "text-blue-400 bg-blue-500/10"}`}>
                {user.isSuperAdmin ? "Super Admin" : "Admin"}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 overflow-y-auto min-h-0 py-2">
        {isStaff ? (
          staffNav.map((item) => {
            const Icon = ICON_MAP[item.href] || LayoutDashboard;
            return navLink(item.href, item.label, Icon);
          })
        ) : (
          <>
            {navItems.map((item) => navLink(item.href, item.label, item.icon))}

            <NavSectionLabel>Procurement</NavSectionLabel>
            {procurementItems.map((item) => navLink(item.href, item.label, item.icon))}

            <NavSectionLabel>CRM</NavSectionLabel>
            {crmItems.map((item) => navLink(item.href, item.label, item.icon))}

            <NavSectionLabel>Team</NavSectionLabel>
            {navLink("/admin/staff", "Staff Accounts", UserCog)}

            {user.isSuperAdmin && (
              <>
                <NavSectionLabel>Super Admin</NavSectionLabel>
                {superAdminItems.map((item) => navLink(item.href, item.label, item.icon))}
              </>
            )}
          </>
        )}
      </nav>

      {/* Logout */}
      <div className="p-3 border-t border-[var(--border-color)]">
        <button
          onClick={handleSignOut}
          disabled={signingOut}
          className="flex items-center gap-3 w-full px-3 py-2.5 text-[var(--text-muted)] hover:text-red-500 hover:bg-red-900/10 rounded-xl text-sm font-medium transition-all disabled:opacity-60"
        >
          {signingOut ? <Spinner size={17} className="text-red-500" /> : <LogOut size={17} />}
          {signingOut ? "Signing out..." : "Sign Out"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="admin-sidebar print:hidden">
      <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-64 bg-[var(--bg-secondary)] border-r border-[var(--border-subtle)] flex-col z-40">
        <SidebarContent />
      </aside>

      <button
        onClick={() => setMobileOpen(true)}
        className="md:hidden fixed top-4 left-4 z-50 glass border border-[var(--border-color)] p-2 rounded-xl"
      >
        <Menu size={20} className="text-[var(--text-primary)]" />
      </button>

      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 bg-[var(--bg-secondary)] border-r border-[var(--border-subtle)] flex flex-col z-10 animate-slide-in-left">
            <button onClick={() => setMobileOpen(false)} className="absolute top-4 right-4 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1">
              <X size={20} />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}
    </div>
  );
}
