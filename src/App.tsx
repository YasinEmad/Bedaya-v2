import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Sidebar } from "./components/Sidebar";
import { CLINIC_IDS } from "./constants/clinics";
import type { AuthUser } from "./lib/types/domain";
import { useAuthSession } from "./lib/auth";

const Dashboard = lazy(() =>
  import("./components/Dashboard").then((m) => ({ default: m.Dashboard })),
);
const AdultsModule = lazy(() =>
  import("./components/PatientsModule").then((m) => ({ default: m.AdultsModule })),
);
const PediatricsModule = lazy(() =>
  import("./components/PediatricsModule").then((m) => ({ default: m.PediatricsModule })),
);
const ClinicsModule = lazy(() =>
  import("./components/ClinicsModule").then((m) => ({ default: m.ClinicsModule })),
);
const LabsModule = lazy(() =>
  import("./components/LabsModule").then((m) => ({ default: m.LabsModule })),
);
const PharmacyModule = lazy(() =>
  import("./components/PharmacyModule").then((m) => ({ default: m.PharmacyModule })),
);
const LogsModule = lazy(() =>
  import("./components/LogsModule").then((m) => ({ default: m.LogsModule })),
);
const UsersModule = lazy(() =>
  import("./components/UsersModule").then((m) => ({ default: m.UsersModule })),
);
const ReportModule = lazy(() =>
  import("./components/ReportModule").then((m) => ({ default: m.ReportModule })),
);
const TelemetryModule = lazy(() =>
  import("./components/TelemetryModule").then((m) => ({ default: m.TelemetryModule })),
);

function NoClinicAccess() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[40vh] gap-2 text-center p-6">
      <p className="text-lg font-medium text-slate-800">No access to this clinic</p>
      <p className="text-sm text-slate-500">Ask an administrator to assign this clinic to your account.</p>
    </div>
  );
}

function canAccessClinicsHub(user: AuthUser | null) {
  if (!user) return false;
  if (user.isAdmin) return true;
  return user.clinicRoles.length > 0;
}

function ModuleFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-slate-500">
      Loading module...
    </div>
  );
}

const routeToModuleMap: Record<string, string> = {
  "/": "dashboard",
  "/dashboard": "dashboard",
  "/adults": "adults",
  "/pediatrics": "pediatrics",
  "/clinics": "clinics",
  "/labs": "labs-overall-status",
  "/labs/overall-status": "labs-overall-status",
  "/labs/blood": "labs-blood",
  "/labs/urine": "labs-urine",
  "/labs/stool": "labs-stool",
  "/labs/cr-urea": "labs-cr_urea",
  "/pharmacy": "pharmacy",
  "/pharmacy/inventory": "pharmacy-inventory",
  "/pharmacy/dispensing": "pharmacy-dispensing",
  "/pharmacy/unlisted-medicines": "pharmacy-requests",
  "/admin/logs": "logs",
  "/admin/users": "users",
  "/admin/telemetry": "telemetry",
  "/report": "report",
};

const moduleToRouteMap: Record<string, string> = {
  dashboard: "/dashboard",
  adults: "/adults",
  pediatrics: "/pediatrics",
  clinics: "/clinics",
  "labs-overall-status": "/labs/overall-status",
  "labs-blood": "/labs/blood",
  "labs-urine": "/labs/urine",
  "labs-stool": "/labs/stool",
  "labs-cr_urea": "/labs/cr-urea",
  labs: "/labs/overall-status",
  pharmacy: "/pharmacy",
  "pharmacy-inventory": "/pharmacy/inventory",
  "pharmacy-dispensing": "/pharmacy/dispensing",
  "pharmacy-requests": "/pharmacy/unlisted-medicines",
  admin: "/admin/logs",
  logs: "/admin/logs",
  users: "/admin/users",
  telemetry: "/admin/telemetry",
  report: "/report",
};

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [activeModule, setActiveModule] = useState("dashboard");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const { user } = useAuthSession();

  const activeModuleFromPath = useMemo(() => {
    const pathname = location.pathname;
    if (pathname.startsWith("/clinics/")) {
      const clinicId = pathname.slice("/clinics/".length);
      if (CLINIC_IDS.includes(clinicId)) {
        return clinicId;
      }
      return null;
    }
    return routeToModuleMap[pathname] || null;
  }, [location.pathname]);

  useEffect(() => {
    if (!activeModuleFromPath) {
      navigate("/dashboard", { replace: true });
      return;
    }
    setActiveModule(activeModuleFromPath);
  }, [activeModuleFromPath, navigate]);

  const handleModuleChange = useCallback(
    (module: string) => {
      if (CLINIC_IDS.includes(module)) {
        navigate(`/clinics/${module}`);
        return;
      }
      navigate(moduleToRouteMap[module] || "/dashboard");
    },
    [navigate]
  );

  const canAccessClinic = (clinicId: string) => {
    if (!user) return false;
    if (user.isAdmin) return true;
    return user.clinicRoles.includes(clinicId);
  };

  const renderModule = () => {
    if (CLINIC_IDS.includes(activeModule)) {
      if (!canAccessClinic(activeModule)) return <NoClinicAccess />;
      return <ClinicsModule activeClinic={activeModule} />;
    }
    if (activeModule.startsWith("labs")) {
      return <LabsModule activeLabSection={activeModule} />;
    }
    switch (activeModule) {
      case "dashboard":
        return <Dashboard />;
      case "adults":
        return <AdultsModule />;
      case "pediatrics":
        return <PediatricsModule />;

      case "clinics":
        if (!canAccessClinicsHub(user)) return <NoClinicAccess />;
        return <ClinicsModule activeClinic={"clinics"} />;
      case "pharmacy":
      case "pharmacy-inventory":
      case "pharmacy-dispensing":
      case "pharmacy-requests":
        return <PharmacyModule activePharmacySection={activeModule} />;
      case "logs":
        return <LogsModule />;
      case "users":
        if (!user?.isAdmin) {
          return (
            <div className="flex flex-col items-center justify-center min-h-[40vh] gap-2 text-center p-6 text-slate-600">
              You do not have permission to manage users.
            </div>
          );
        }
        return <UsersModule />;
      case "telemetry":
        if (!user?.isAdmin) {
          return (
            <div className="flex flex-col items-center justify-center min-h-[40vh] gap-2 text-center p-6 text-slate-600">
              You do not have permission to view telemetry.
            </div>
          );
        }
        return <TelemetryModule />;
      case "report":
        return <ReportModule />;
      default:
        return <Dashboard />;
    }
  };

  const isReportView = activeModule === "report";

  if (isReportView) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-background">
        {user?.isGuest && (
          <div
            className="shrink-0 px-3 py-2 text-sm text-amber-900 bg-amber-50 border-b border-amber-200"
            role="status"
          >
            View only — guest accounts cannot add or change data.
          </div>
        )}
        <main className="min-h-screen overflow-auto p-4">
          <Suspense fallback={<ModuleFallback />}>{renderModule()}</Suspense>
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-slate-50">
      <Sidebar
        activeModule={activeModule}
        setActiveModule={handleModuleChange}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        {user?.isGuest && (
          <div
            className="shrink-0 px-3 py-2 text-sm text-amber-900 bg-amber-50 border-b border-amber-200"
            role="status"
          >
            View only — guest accounts cannot add or change data.
          </div>
        )}
        <main className="flex-1 overflow-auto p-3">
          <Suspense fallback={<ModuleFallback />}>{renderModule()}</Suspense>
        </main>
      </div>
    </div>
  );
}