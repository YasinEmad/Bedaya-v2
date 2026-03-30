import React, { lazy, Suspense, useState } from "react";
import { Sidebar } from "./components/Sidebar";
import { useAppSelector } from "./store/hooks";
import { CLINIC_IDS } from "./constants/clinics";
import type { AuthUser } from "./store/slices/authSlice";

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

export default function App() {
  const [activeModule, setActiveModule] = useState("dashboard");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const user = useAppSelector((s) => s.auth.user);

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
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="flex h-screen bg-slate-50">
      <Sidebar
        activeModule={activeModule}
        setActiveModule={setActiveModule}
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