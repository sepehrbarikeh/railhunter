"use client";
import { Modal, notify } from "@/shared/ui";
import { targets } from "@/features/targets/api";
import { useStations } from "@/features/stations/hooks";
import { useSavedPassengers, refreshSavedPassengers } from "@/features/passengers/hooks";
import { useCompanies } from "@/features/companies/hooks";
import { refreshTargets } from "@/features/targets/hooks";
import { defaultTarget, targetFields, toCreatePayload, toFormValues, toPayload, validateTarget } from "@/features/targets/form";
import type { Target } from "@/features/targets/types";

export type TargetModalState = { t?: Target; seed?: Target };

/** Create / edit / re-create dialog, shared by the targets page and the dashboard. */
export function TargetFormModal({ state: modal, onClose }: { state: TargetModalState; onClose: () => void }) {
  const { data: cos = [] } = useCompanies();
  const sts = useStations();
  const { data: saved = [] } = useSavedPassengers();
  return (
    <Modal title={modal.t ? "ویرایش تارگت" : modal.seed ? "ساخت دوبارهٔ تارگت" : "تارگت جدید"} fields={targetFields(cos, sts, !modal.t, !modal.t || modal.t.Status === "SCHEDULED", saved)} validate={validateTarget}
        initial={modal.t ? toFormValues(modal.t) : modal.seed ? { ...defaultTarget(), ...seedValues(modal.seed) } : defaultTarget()}
        onSubmit={async (v) => {
          await (modal.t ? targets.update(modal.t.ID, toPayload(v)) : targets.create(toCreatePayload(v)));
          await refreshTargets();
          void refreshSavedPassengers();
          notify.success(modal.t ? "تارگت بروزرسانی شد" : v.start_date ? "تارگت ساخته شد؛ در زمان تعیین‌شده شروع می‌شود ⏰" : "تارگت ساخته شد؛ شکار شروع شد 🎯");
        }}
        onClose={onClose} />
  );
}

/** Reuse a past target's route/filters; dates stay at the new defaults and passengers are entered fresh. */
const seedValues = (t: Target) => { const { origin_name, destination_name, passenger_type, max_price, charter_coupe, company_ids, wagon_types } = toFormValues(t); return { origin_name, destination_name, passenger_type, max_price, charter_coupe, company_ids, wagon_types }; };
