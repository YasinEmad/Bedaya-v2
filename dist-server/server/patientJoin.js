/**
 * Resolve a patient's display name from the "patients" tables.
 *
 * Note: your embedded DB sometimes stores `patientName` inside visits/lab/dispensing
 * records as a snapshot. For reliability, we "join" from the patient itself.
 */
export function resolvePatientName(db, patientIdOrCode) {
    const key = String(patientIdOrCode);
    const adult = db.adultPatients.find((p) => String(p._id) === key ||
        String(p.patientCode) === key);
    const adultName = adult && typeof adult.patientName === 'string' ? adult.patientName : '';
    if (adultName.trim())
        return adultName;
    const pediatric = db.pediatricPatients.find((p) => String(p._id) === key ||
        String(p.patientCode) === key);
    const pedName = pediatric && typeof pediatric.patientName === 'string' ? pediatric.patientName : '';
    if (pedName.trim())
        return pedName;
    return '';
}
/**
 * Attaches `patientName` to each item by resolving it from `getPatientIdOrCode`.
 * The returned array contains shallow copies of the original items.
 */
export function attachResolvedPatientName(db, items, getPatientIdOrCode) {
    return items.map((item) => ({
        ...item,
        patientName: resolvePatientName(db, getPatientIdOrCode(item)),
    }));
}
