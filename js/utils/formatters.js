// ============================================================================
// js/utils/formatters.js
// Formateo de monedas, fechas, horas y cálculo de disponibilidad de horarios
// ============================================================================

const CURRENCY_SYMBOLS = {
    USD: '$',
    EUR: '€',
    VES: 'Bs.',
    COP: '$',
    MXN: '$',
    ARS: '$',
    CLP: '$',
    PEN: 'S/',
};

export function formatMoney(amount, currency = 'USD') {
    const num = Number(amount) || 0;
    const sym = CURRENCY_SYMBOLS[currency] || '$';
    return `${sym}${num.toLocaleString('es-ES', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

export function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function formatDateES(dateStr) {
    if (!dateStr) return '—';
    const [y, m, d] = String(dateStr).slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return dateStr;
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('es-ES', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

export function formatTime12h(timeStr) {
    if (!timeStr) return '—';
    const [hh, mm] = String(timeStr).split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return timeStr;
    const period = hh >= 12 ? 'PM' : 'AM';
    const h12 = hh % 12 === 0 ? 12 : hh % 12;
    return `${h12}:${String(mm).padStart(2, '0')} ${period}`;
}

export function timeToMinutes(timeStr) {
    const [h, m] = String(timeStr || '00:00').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
}

export function minutesToHHMM(totalMinutes) {
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Genera bloques disponibles para el calendario público de /book/[slug]
 * evitando solapamientos con citas existentes y horas pasadas del día actual.
 */
export function computeAvailableSlots({
    dateStr,
    durationMinutes,
    schedule,
    busySlots = [],
    workers = [],
    selectedWorkerId = null,
    stepMinutes = 30,
}) {
    if (!dateStr || !schedule) return [];
    const [y, m, d] = dateStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const dow = String(dateObj.getDay());
    const dayCfg = schedule[dow];

    if (!dayCfg || !dayCfg.active) return [];

    const openMin = timeToMinutes(dayCfg.open || '09:00');
    const closeMin = timeToMinutes(dayCfg.close || '18:00');
    const dur = Math.max(15, Number(durationMinutes) || 30);

    const todayISO = getTodayISO();
    const now = new Date();
    const currentMinToday = now.getHours() * 60 + now.getMinutes() + 15;

    const slotsForDate = busySlots.filter((b) => b.appointment_date === dateStr);
    const results = [];

    for (let start = openMin; start + dur <= closeMin; start += stepMinutes) {
        if (dateStr === todayISO && start < currentMinToday) continue;
        const end = start + dur;

        let isFree = false;
        if (selectedWorkerId) {
            isFree = !slotsForDate.some((b) => {
                if (b.worker_id !== selectedWorkerId) return false;
                const bStart = timeToMinutes(b.start_time);
                const bEnd = timeToMinutes(b.end_time);
                return start < bEnd && end > bStart;
            });
        } else if (workers.length > 0) {
            // Al menos un trabajador disponible en ese intervalo
            isFree = workers.some((w) => {
                return !slotsForDate.some((b) => {
                    if (b.worker_id !== w.id) return false;
                    const bStart = timeToMinutes(b.start_time);
                    const bEnd = timeToMinutes(b.end_time);
                    return start < bEnd && end > bStart;
                });
            });
        } else {
            // Negocio sin trabajadores específicos configurados: solo validar límite general
            isFree = !slotsForDate.some((b) => {
                const bStart = timeToMinutes(b.start_time);
                const bEnd = timeToMinutes(b.end_time);
                return start < bEnd && end > bStart;
            });
        }

        if (isFree) {
            results.push({
                hhmm: minutesToHHMM(start),
                label: formatTime12h(minutesToHHMM(start)),
            });
        }
    }

    return results;
}

export const DAY_NAMES_ES = [
    { key: '1', label: 'Lunes' },
    { key: '2', label: 'Martes' },
    { key: '3', label: 'Miércoles' },
    { key: '4', label: 'Jueves' },
    { key: '5', label: 'Viernes' },
    { key: '6', label: 'Sábado' },
    { key: '0', label: 'Domingo' },
];
