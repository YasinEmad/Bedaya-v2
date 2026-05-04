import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
    useAdultPatientsQuery,
    useClinicStatisticsQuery,
    useLabStatisticsQuery,
    useMedicinesQuery,
    usePediatricPatientsQuery,
} from "../lib/queries";
import {
    Activity,
    Baby,
    ChevronDown,
    ClipboardList,
    PanelLeftClose,
    PanelLeftOpen,
    LayoutDashboard,
    LogOut,
    Pill,
    TestTube,
    Users,
    Building2,
} from "lucide-react";
import BedayaLogo from '../assets/bedaya logo colored.png';
import { ThemeToggle } from "./ThemeToggle";
import { useAuthSession } from "../lib/auth";
interface SidebarProps {
    activeModule: string;
    setActiveModule: (module: string) => void;
    isCollapsed?: boolean;
    onToggleCollapse?: () => void;
}

function badgeStr(n: number | null | undefined, loading: boolean) {
    if (loading) return "…";
    if (n === null || n === undefined) return "0";
    return String(n);
}

const ALL_CLINICS = [
    { id: "internal-medicine", name: "Internal Medicine" },
    { id: "orthopedics", name: "Orthopedics" },
    { id: "ophthalmology", name: "Ophthalmology" },
    { id: "obstetrics-gynecology", name: "Obs & Gynecology" },
    { id: "dermatology", name: "Dermatology" },
    { id: "dental", name: "Dental" },
    { id: "cardiology", name: "Cardiology" },
    { id: "surgery", name: "Surgery" },
    { id: "ent", name: "ENT" },
    { id: "pediatrics-clinic", name: "Pediatrics" },
];

export function Sidebar({
    activeModule,
    setActiveModule,
    isCollapsed = false,
    onToggleCollapse,
}: SidebarProps) {
    const navigate = useNavigate();
    const { user, logout } = useAuthSession();

    const adultPatientsQuery = useAdultPatientsQuery({ page: 1, limit: 1 });
    const pediatricPatientsQuery = usePediatricPatientsQuery({ page: 1, limit: 1 });
    const clinicStatsQuery = useClinicStatisticsQuery();
    const labStatsQuery = useLabStatisticsQuery();
    const medicinesQuery = useMedicinesQuery();

    const adultTotal = adultPatientsQuery.data?.pagination.total;
    const pedTotal = pediatricPatientsQuery.data?.pagination.total;
    const clinicTotal = clinicStatsQuery.data?.data.totalVisits;
    const labTotal = labStatsQuery.data?.data.totalTests;
    const medicines = medicinesQuery.data?.data ?? [];
    const medCount = medicines.length;
    const pendingMedicineCount = medicines.filter((m) => String(m.barcode || "").startsWith("PENDING-")).length;
    const listedMedicineCount = Math.max(0, medCount - pendingMedicineCount);
    const patientsLoading = adultPatientsQuery.isLoading || pediatricPatientsQuery.isLoading;
    const clinicsLoading = clinicStatsQuery.isLoading;
    const labsLoading = labStatsQuery.isLoading;
    const pharmacyLoading = medicinesQuery.isLoading;

    const [isClinicsOpen, setIsClinicsOpen] = useState(false);
    const [isLabsOpen, setIsLabsOpen] = useState(false);
    const [isPharmacyOpen, setIsPharmacyOpen] = useState(false);
    const [isAdminOpen, setIsAdminOpen] = useState(false);

    const visibleClinics = useMemo(() => {
        if (!user) return ALL_CLINICS;
        if (user.isAdmin) return ALL_CLINICS;
        return ALL_CLINICS.filter((c) => user.clinicRoles.includes(c.id));
    }, [user]);

    const menuItems = useMemo(() => {
        const adminSubItems = [
            ...(user?.isAdmin ? [{ id: "users" as const, name: "Users" }] : []),
            { id: "logs" as const, name: "Logs" },
            ...(user?.isAdmin ? [{ id: "telemetry" as const, name: "Telemetry" }] : []),
        ];

        const core: Array<{
            id: string;
            label: string;
            icon: typeof LayoutDashboard;
            badge: string | null;
            badgeTone?: "default" | "alert";
            tag?: string | null;
            tagTone?: "default" | "alert";
            subItems?: { id: string; name: string; badge?: string | null; badgeTone?: "default" | "alert" }[];
        }> = [
            {
                id: "dashboard",
                label: "Dashboard",
                icon: LayoutDashboard,
                badge: null as string | null,
            },
            {
                id: "report",
                label: "Report",
                icon: ClipboardList,
                badge: null as string | null,
            },
            {
                id: "adults",
                label: "Adults",
                icon: Users,
                badge: badgeStr(adultTotal, patientsLoading),
            },
            {
                id: "pediatrics",
                label: "Pediatrics",
                icon: Baby,
                badge: badgeStr(pedTotal, patientsLoading),
            },
        ];

        if (user && !user.isAdmin && visibleClinics.length === 0) {
            /* skip clinics block */
        } else {
            core.push({
                id: "clinics",
                label: "Clinics",
                icon: Building2,
                badge: badgeStr(clinicTotal, clinicsLoading),
                subItems: visibleClinics,
            });
        }

        core.push(
            {
                id: "labs",
                label: "Labs",
                icon: TestTube,
                badge: badgeStr(labTotal, labsLoading),
                subItems: [
                    { id: "labs-overall-status", name: "In/Out" },
                    { id: "labs-blood", name: "Blood" },
                    { id: "labs-urine", name: "Urine" },
                    { id: "labs-stool", name: "Stool" },
                    { id: "labs-cr_urea", name: "Cr/Urea" },
                ],
            },
            {
                id: "pharmacy",
                label: "Pharmacy",
                icon: Pill,
                badge: pendingMedicineCount > 0 ? String(pendingMedicineCount) : badgeStr(medCount, pharmacyLoading),
                badgeTone: pendingMedicineCount > 0 ? "alert" : "default",
                subItems: [
                    {
                        id: "pharmacy-inventory",
                        name: "Inventory Control",
                        badge: badgeStr(listedMedicineCount, pharmacyLoading),
                    },
                    {
                        id: "pharmacy-dispensing",
                        name: "Dispensing Operations",
                    },
                    {
                        id: "pharmacy-requests",
                        name: "Unlisted Medicines",
                        badge: badgeStr(pendingMedicineCount, pharmacyLoading),
                        badgeTone: pendingMedicineCount > 0 ? "alert" : "default",
                    },
                ],
            },
            {
                id: "admin",
                label: "Admin",
                icon: Activity,
                badge: null as string | null,
                subItems: adminSubItems,
            },
        );

        return core;
    }, [
        user,
        visibleClinics,
        adultTotal,
        pedTotal,
        clinicTotal,
        labTotal,
        medCount,
        pendingMedicineCount,
        listedMedicineCount,
        patientsLoading,
        clinicsLoading,
        labsLoading,
        pharmacyLoading,
    ]);

    const initials = useMemo(() => {
        const n = user?.displayName?.trim() || "?";
        const parts = n.split(/\s+/).filter(Boolean);
        if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
        return n.slice(0, 2).toUpperCase();
    }, [user?.displayName]);

    const handleLogout = () => {
        void logout().then(() => navigate("/login", { replace: true }));
    };

    return (
        <div
            className={`bg-background border-r border-border p-4 flex flex-col h-screen transition-[width] duration-300 ease-in-out ${isCollapsed ? "w-20" : "w-64"
                }`}
        >
            {/* Header */}
            <div className="mb-6 px-1">
                <div className={`flex items-center ${isCollapsed ? "justify-center" : "justify-between"} gap-2`}>
                    <div className={`flex items-center gap-3 overflow-hidden ${isCollapsed ? "justify-center w-full" : ""}`}>
                        <div className="p-2 bg-green-50 dark:bg-emerald-500/15 rounded-lg shrink-0">
                            <img src={BedayaLogo} alt="Bedaya Caravan Logo" className="w-6 h-6 object-contain" />
                        </div>
                        <div
                            className={`transition-all duration-200 ${isCollapsed ? "max-w-0 opacity-0 pointer-events-none" : "max-w-[220px] opacity-100"
                                }`}
                        >
                            <h1 className="text-base font-bold text-foreground leading-tight whitespace-nowrap">Bedaya Caravan</h1>
                            <p className="text-xs text-muted-foreground font-medium whitespace-nowrap">Medical System</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onToggleCollapse}
                        className={`h-8 w-8 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors shrink-0 ${isCollapsed ? "bg-white dark:bg-slate-900 shadow-sm" : ""
                            }`}
                        aria-label={isCollapsed ? "Open sidebar" : "Close sidebar"}
                        title={isCollapsed ? "Open sidebar" : "Close sidebar"}
                    >
                        {isCollapsed ? (
                            <PanelLeftOpen className="w-4 h-4 mx-auto" />
                        ) : (
                            <PanelLeftClose className="w-4 h-4 mx-auto" />
                        )}
                    </button>
                </div>
            </div>

            {/* Navigation */}
            <nav className="flex-1 space-y-1 overflow-y-auto">
                {menuItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeModule === item.id;

                    if (item.subItems) {
                        const isSubItemActive = item.subItems.some(subItem => activeModule.startsWith(subItem.id));
                        const isParentOpen =
                            item.id === "clinics"
                                ? isClinicsOpen
                                : item.id === "labs"
                                  ? isLabsOpen
                                  : item.id === "pharmacy"
                                    ? isPharmacyOpen
                                    : isAdminOpen;
                        const showSubMenu = isParentOpen && !isCollapsed;
                        const setIsOpen =
                            item.id === "clinics" ? setIsClinicsOpen :
                                (item.id === "labs" ? setIsLabsOpen : item.id === "pharmacy" ? setIsPharmacyOpen : setIsAdminOpen);

                        return (
                            <div key={item.id} className="mb-1">
                                <button
                                    onClick={() => {
                                        if (isCollapsed) {
                                            setActiveModule(item.id);
                                            return;
                                        }
                                        setIsOpen((prev) => !prev);
                                        setActiveModule(item.id);
                                    }}
                                    className={`w-full flex items-center ${isCollapsed ? "justify-center" : "justify-between"} px-3 py-2.5 rounded-lg transition-all duration-200 text-sm font-medium ${isActive || isSubItemActive
                                        ? "bg-primary text-primary-foreground shadow-sm shadow-green-200"
                                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
                                        }`}
                                    title={isCollapsed ? item.label : undefined}
                                >
                                    <div className="flex items-center gap-3">
                                        <Icon className={`w-4 h-4 ${isActive || isSubItemActive ? "text-white" : "text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-slate-100"}`} />
                                        {!isCollapsed && <span>{item.label}</span>}
                                    </div>
                                    <div className={`flex items-center gap-2 ${isCollapsed ? "hidden" : ""}`}>
                                        {item.tag && (
                                            <span
                                                className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                                                    item.tagTone === "alert"
                                                        ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                                                        : "bg-green-100 text-green-700"
                                                }`}
                                            >
                                                {item.tag}
                                            </span>
                                        )}
                                        {item.badge && !showSubMenu && (
                                            <span
                                                className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                                                    item.badgeTone === "alert"
                                                        ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                                                        : "bg-green-100 text-green-700"
                                                }`}
                                            >
                                                {item.badge}
                                            </span>
                                        )}
                                        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${showSubMenu ? "rotate-180" : ""} opacity-50`} />
                                    </div>
                                </button>
                                
                                <div
                                    className={`overflow-hidden transition-all duration-300 ease-in-out ${showSubMenu ? 'max-h-[500px] opacity-100 mt-1' : 'max-h-0 opacity-0'}`}
                                >
                                    <div className="pl-1 space-y-0.5 border-l-2 border-slate-100 dark:border-slate-700 ml-4 my-1">
                                        {item.subItems.map((subItem) => (
                                            <button
                                                key={subItem.id}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setActiveModule(subItem.id);
                                                }}
                                                className={`w-full text-left pl-3 pr-2 py-2 text-xs font-medium rounded-r-md transition-colors block border-l-2 -ml-[2px] ${activeModule === subItem.id
                                                    ? "border-green-500 text-green-700 dark:text-green-300 bg-green-50/60 dark:bg-emerald-500/15"
                                                    : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
                                                    }`}
                                            >
                                                <span>{subItem.name}</span>
                                                {subItem.badge ? (
                                                    <span
                                                        className={`ml-2 inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                                            subItem.badgeTone === "alert"
                                                                ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                                                                : "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                                                        }`}
                                                    >
                                                        {subItem.badge}
                                                    </span>
                                                ) : null}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        );
                    }

                    return (
                        <button
                            key={item.id}
                            onClick={() => setActiveModule(item.id)}
                            className={`w-full flex items-center ${isCollapsed ? "justify-center" : "justify-between"} px-3 py-2.5 rounded-lg transition-all duration-200 text-sm font-medium mb-1 ${isActive
                                ? "bg-primary text-primary-foreground shadow-sm shadow-green-200"
                                : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
                                }`}
                            title={isCollapsed ? item.label : undefined}
                        >
                            <div className="flex items-center gap-3">
                                <Icon className={`w-4 h-4 ${isActive ? "text-white" : "text-slate-500 dark:text-slate-400"}`} />
                                {!isCollapsed && <span>{item.label}</span>}
                            </div>
                            {item.badge && !isCollapsed && (
                                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${isActive 
                                    ? "bg-white/20 text-white" 
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`}>
                                    {item.badge}
                                </span>
                            )}
                        </button>
                    );
                })}
            </nav>

            {/* Footer Profile/User */}
            <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-700 space-y-2">
                <div className={isCollapsed ? "flex justify-center" : ""}>
                    <ThemeToggle compact={isCollapsed} className={!isCollapsed ? "w-full justify-start" : ""} />
                </div>
                {!isCollapsed && (
                    <div className="flex items-center gap-3 px-2 py-2 rounded-lg">
                        <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-xs font-bold text-slate-600 dark:text-slate-200 shrink-0">
                            {initials}
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                                {user?.displayName ?? "User"}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {user?.isGuest
                                    ? "Guest (view only)"
                                    : user?.isAdmin
                                        ? "Administrator"
                                        : "Doctor"}
                            </p>
                        </div>
                    </div>
                )}
                <button
                    type="button"
                    onClick={handleLogout}
                    className={`w-full flex items-center ${isCollapsed ? "justify-center" : "gap-2"} px-3 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors`}
                    title={isCollapsed ? "Log out" : undefined}
                >
                    <LogOut className="w-4 h-4" />
                    {!isCollapsed && "Log out"}
                </button>
            </div>
        </div>
    );
}
