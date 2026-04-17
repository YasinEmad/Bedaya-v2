import React from "react";
import { InventoryControl } from "./InventoryControl";
import { DispensingControl } from "./DispensingControl";
import { PharmacyRequestsControl } from "./PharmacyRequestsControl";

export function PharmacyModule({ activePharmacySection }: { activePharmacySection?: string }) {
  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Pharmacy Control</h1>
          <p className="text-slate-500 mt-1">Manage medication inventory and dispensing operations</p>
        </div>
      </div>

      <div className="p-1">
        {activePharmacySection === "pharmacy-inventory" && <InventoryControl />}
        {activePharmacySection === "pharmacy-dispensing" && <DispensingControl />}
        {activePharmacySection === "pharmacy-requests" && <PharmacyRequestsControl />}
        {!activePharmacySection ||
        (activePharmacySection !== "pharmacy-inventory" &&
          activePharmacySection !== "pharmacy-dispensing" &&
          activePharmacySection !== "pharmacy-requests") ? (
          <InventoryControl />
        ) : null}
      </div>
    </div>
  );
}