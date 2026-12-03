// Real database store backed by Firestore Cloud Database.
import { MODULES } from './modules';
import {
  getAdminToken,
  invalidateAdminToken,
  revokeUserAccess,
  unrevokeUserAccess,
  cleanupRevokedAuthAndStaffServer,
} from '@/lib/firebase/server-admin';
import { deleteFirebaseAuthUser } from '@/lib/firebase/admin-sdk';
import { FIREBASE_API_KEY, FIREBASE_PROJECT_ID } from '@/lib/firebase/env';

const PROJECT_ID = FIREBASE_PROJECT_ID;
const API_KEY = FIREBASE_API_KEY;

async function getAdminHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...extra };
  try {
    const token = await getAdminToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  } catch {
    // If admin token cannot be acquired, proceed with extra headers
  }
  return headers;
}

function getEndpoint(col: string, docId?: string) {
  const base = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${col}`;
  const suffix = docId ? `/${docId}` : '';
  const keyParam = API_KEY ? `?key=${API_KEY}` : '';
  return `${base}${suffix}${keyParam}`;
}

function decodeFirestoreValue(v: any): any {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return parseInt(v.integerValue, 10);
  if ('doubleValue' in v) return parseFloat(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeFirestoreValue);
  if ('mapValue' in v) {
    const out: Record<string, any> = {};
    for (const [k, val] of Object.entries(v.mapValue.fields || {})) {
      out[k] = decodeFirestoreValue(val);
    }
    return out;
  }
  return null;
}

function decodeDoc(doc: any): Record<string, any> {
  const id = doc.name.split('/').pop();
  const data: Record<string, any> = { id };
  for (const [k, v] of Object.entries(doc.fields || {})) {
    data[k] = decodeFirestoreValue(v);
  }
  return data;
}

function encodeFirestoreValue(val: any): any {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) return { arrayValue: { values: val.map(encodeFirestoreValue) } };
  if (typeof val === 'object') {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      fields[k] = encodeFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function resolveVehicleSeats(v: Record<string, any>): number {
  const combined = `${v.name || ''} ${v.model || ''} ${v.type || ''}`.toLowerCase();

  // Check if vehicle is explicitly a large commercial van / bus / traveller / winger
  const isLargeCommercial =
    combined.includes('winger') ||
    combined.includes('traveller') ||
    combined.includes('tempo') ||
    combined.includes('urbania') ||
    combined.includes('bus') ||
    combined.includes('coach') ||
    combined.includes('volvo');

  if (v.seats != null && v.seats !== '') {
    const s = Number(v.seats);
    // If it's a known large commercial vehicle, a seat count of 5 or less is a bad placeholder
    if (!isNaN(s) && s > 0 && (!isLargeCommercial || s > 5)) {
      return s;
    }
  }

  const notes = String(v.notes || v.note || '');
  if (notes.includes('Seats') || notes.includes('seats')) {
    const match = notes.match(/(\d+)\s*seats?/i);
    if (match) {
      const s = parseInt(match[1], 10);
      if (!isNaN(s) && s > 0 && (!isLargeCommercial || s > 5)) {
        return s;
      }
    }
  }

  // Model & Type based auto-detection (checks name, model, and type)
  if (combined.includes('volvo') || combined.includes('coach') || (combined.includes('bus') && !combined.includes('mini'))) return 45;
  if (combined.includes('mini bus')) return 21;
  if (combined.includes('traveller') && !combined.includes('tempo')) return 26;
  if (combined.includes('urbania')) return 17;
  if (combined.includes('winger')) return 12; // Tata Winger is standard 12 seats
  if (combined.includes('tempo')) return 12;
  if (combined.includes('innova') || combined.includes('crysta') || combined.includes('hycross') || combined.includes('ertiga') || combined.includes('bolero') || combined.includes('scorpio') || combined.includes('suv')) return 7;
  if (combined.includes('sedan') || combined.includes('etios') || combined.includes('swift') || combined.includes('baleno') || combined.includes('dzire') || combined.includes('car')) return 4;
  if (combined.includes('van')) return 12;

  // Fallback to explicit numeric seats if available
  if (v.seats != null && v.seats !== '') {
    const s = Number(v.seats);
    if (!isNaN(s) && s > 0) return s;
  }

  return 12;
}

function normalize(slug: string, d: Record<string, any>): Record<string, any> {
  if (slug === 'users') {
    const rawEmail = String(d.email || d.userEmail || d.mail || '').trim();
    const cleanUser = String(d.userId || d.displayName || d.name || d.username || d.id || '')
      .trim()
      .replace(/@gmail\.com$/i, '')
      .replace(/@.*$/, '')
      .toLowerCase();
    const fallbackEmail = cleanUser && !cleanUser.startsWith('usr_') ? `${cleanUser}@gmail.com` : '';
    const email = rawEmail || fallbackEmail;

    return {
      id: d.id,
      name: d.displayName || d.userId || d.name || 'Staff User',
      phone: d.phone || '',
      email,
      role: d.role ? (d.role.charAt(0).toUpperCase() + d.role.slice(1)) : 'Staff',
      status: d.isActive === false ? 'Blocked' : 'Active',
      isConfirmed: Boolean(d.isConfirmed),
    };
  }

  if (slug === 'trips') {
    return {
      id: d.id,
      customer: d.customerName || d.customer || 'Customer',
      vehicle: d.vehicleName || d.vehicle || d.vehicleId || '–',
      from: d.from || '',
      to: d.to || '',
      startDate: d.tripDate || d.startDate || (typeof d.createdAt === 'string' ? d.createdAt.slice(0, 10) : ''),
      endDate: d.endDate || '',
      amount: Number(d.totalFare || d.amount || d.baseFare || 0),
      status: d.status ? (d.status.charAt(0).toUpperCase() + d.status.slice(1).replace('_', ' ')) : 'Scheduled',
      note: d.notes || d.note || '',
      customerName: d.customerName || d.customer || '',
      customerPhone: d.customerPhone || '',
      driverName: d.driverName || d.driver || '',
      driverPhone: d.driverPhone || '',
      receiptNumber: d.receiptNumber || d.tripNumber || '',
      vehicleName: d.vehicleName || '',
      vehicleId: d.vehicleId || '',
      pickupTime: d.pickupTime || d.reportingTime || d.time || '',
      isConfirmed: Boolean(d.isConfirmed),
      raw: d,
    };
  }

  if (slug === 'vehicles') {
    return {
      id: d.id,
      number: d.registrationNumber || d.number || '',
      type: d.type || 'Car',
      model: d.name || d.model || '',
      seats: resolveVehicleSeats(d),
      driver: d.driverName || d.driver || '',
      status: d.status === 'active' ? 'Available' : d.status === 'service_due' ? 'Maintenance' : (d.status || 'Available'),
      insuranceExpiry: d.insuranceExpiry || '',
      serviceDue: d.serviceDue || '',
    };
  }

  if (slug === 'payments') {
    let customer = String(d.customerName || d.customer || '').trim();
    if (!customer || customer.toLowerCase().startsWith('trip ')) {
      customer = 'Customer';
    }

    return {
      id: d.id,
      customer,
      tripId: d.tripId || '',
      tripRef: d.tripRef || (d.tripId ? `Trip #${d.tripId}` : ''),
      amount: Number(d.amount || 0),
      date: d.paymentDate || d.date || (typeof d.createdAt === 'string' ? d.createdAt.slice(0, 10) : ''),
      method: d.paymentMode ? d.paymentMode.toUpperCase() : (d.method || 'Cash'),
      status: d.status || (d.paymentStage === 'advance' ? 'Advance' : d.paymentStage === 'balance' ? 'Balance' : d.type === 'customer_received' ? 'Paid' : 'Pending'),
      paymentStage: d.paymentStage || '',
      note: d.notes || d.note || '',
      isConfirmed: Boolean(d.isConfirmed),
    };
  }

  if (slug === 'expenses') {
    return {
      id: d.id,
      category: d.category ? (d.category.charAt(0).toUpperCase() + d.category.slice(1)) : 'Other',
      vehicle: d.vehicleName || d.vehicle || '',
      tripId: d.tripId || '',
      tripNumber: d.tripNumber || '',
      amount: Number(d.amount || 0),
      date: d.expenseDate || d.date || (typeof d.createdAt === 'string' ? d.createdAt.slice(0, 10) : ''),
      note: d.description || d.notes || d.note || '',
      isConfirmed: Boolean(d.isConfirmed),
    };
  }

  if (slug === 'reminders') {
    return {
      id: d.id,
      title: d.title || '',
      type: d.category ? (d.category.charAt(0).toUpperCase() + d.category.slice(1)) : (d.type || 'General'),
      dueDate: d.dueDate || d.date || '',
      status: d.status === 'completed' ? 'Done' : (d.status ? (d.status.charAt(0).toUpperCase() + d.status.slice(1)) : 'Pending'),
      note: d.notes || d.note || '',
    };
  }

  if (slug === 'cashbook') {
    return {
      id: d.id,
      date: d.date || (typeof d.createdAt === 'string' ? d.createdAt.slice(0, 10) : ''),
      type: d.type || (d.cashIn ? 'In' : 'Out'),
      description: d.description || '',
      amount: Number(d.amount || d.cashIn || d.cashOut || 0),
      mode: d.mode || d.paymentMode || 'Cash',
    };
  }

  return d;
}

// High-performance Stale-While-Revalidate memory cache for instantaneous admin navigation
const rowsCache = new Map<string, { time: number; data: Record<string, unknown>[] }>();

export function invalidateAdminStoreCache(slug?: string): void {
  if (slug) {
    rowsCache.delete(slug);
  } else {
    rowsCache.clear();
  }
}
const FRESH_CACHE_TTL_MS = 60_000; // 1 minute fresh cache
const STALE_CACHE_TTL_MS = 600_000; // 10 minutes stale-while-revalidate

async function fetchCollectionRes(slug: string): Promise<Response> {
  const url = getEndpoint(slug) + (API_KEY ? '&pageSize=200' : '?pageSize=200');
  const attempt = async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const headers = await getAdminHeaders();
    return fetch(url, {
      cache: 'no-store',
      headers,
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));
  };

  let res = await attempt();
  if (res.status === 401 || res.status === 403) {
    invalidateAdminToken();
    res = await attempt();
  }
  return res;
}

async function backgroundRevalidateRows(slug: string): Promise<void> {
  try {
    const res = await fetchCollectionRes(slug);
    if (!res.ok) return;
    const json = await res.json();
    const docs = (json.documents || [])
      .map(decodeDoc)
      .filter((d: any) => !d.isDeleted);
    const normalized = docs.map((d: Record<string, any>) => normalize(slug, d));
    rowsCache.set(slug, { time: Date.now(), data: normalized });
  } catch {
    // Ignore background revalidation errors
  }
}

export async function listRows(slug: string, bypassCache = false): Promise<Record<string, unknown>[]> {
  if (slug === 'users') {
    cleanupRevokedAuthAndStaffServer(false).catch(() => {});
  }

  const cached = rowsCache.get(slug);
  const now = Date.now();

  if (!bypassCache) {
    // 1. Instant cache hit: returns in 0ms
    if (cached && now - cached.time < FRESH_CACHE_TTL_MS) {
      return cached.data;
    }

    // 2. Stale-While-Revalidate: return cached data in 0ms and refresh in background
    if (cached && now - cached.time < STALE_CACHE_TTL_MS) {
      backgroundRevalidateRows(slug).catch(() => {});
      return cached.data;
    }
  }

  // 3. Cold start or forced fresh fetch: authenticated fetch with 8000ms timeout & 401 retry
  try {
    const res = await fetchCollectionRes(slug);

    if (!res.ok) {
      if (bypassCache) {
        throw new Error(`Firestore REST fetch failed for ${slug}: HTTP ${res.status}`);
      }
      return cached?.data || [];
    }
    const json = await res.json();
    const docs = (json.documents || [])
      .map(decodeDoc)
      .filter((d: any) => !d.isDeleted);
    const normalized = docs.map((d: Record<string, any>) => normalize(slug, d));
    rowsCache.set(slug, { time: Date.now(), data: normalized });
    return normalized;
  } catch (err) {
    if (bypassCache) {
      throw err;
    }
    // If timed out, kick off background fetch and return cached or empty
    backgroundRevalidateRows(slug).catch(() => {});
    return cached?.data || [];
  }
}

export function clean(slug: string, body: Record<string, unknown>): Record<string, unknown> {
  const mod = MODULES[slug];
  if (!mod) throw new Error(`Unknown module: ${slug}`);
  const out: Record<string, unknown> = {};

  for (const f of mod.fields) {
    let v = body[f.key];
    if (f.type === 'number' || f.type === 'money') {
      const parsed = Number(v);
      v = (v === '' || v == null || Number.isNaN(parsed)) ? 0 : parsed;
    } else {
      v = (v ?? '').toString().trim();
    }
    if (f.required && (v === '' || Number.isNaN(v))) {
      throw new Error(`${f.label} is required`);
    }
    out[f.key] = v;
  }
  return out;
}

export async function createRow(slug: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const cleaned = clean(slug, body);
  const now = new Date().toISOString();
  const payload: Record<string, any> = { ...cleaned, createdAt: now, updatedAt: now };

  // Sync dual keys for compatibility between user app & admin table
  if (slug === 'trips') {
    payload.customerName = (cleaned as Record<string, any>).customer || (cleaned as Record<string, any>).customerName || '';
    payload.totalFare = cleaned.amount;
    payload.tripDate = cleaned.startDate;
    payload.vehicleName = cleaned.vehicle;
  } else if (slug === 'vehicles') {
    payload.registrationNumber = cleaned.number;
    payload.name = cleaned.model;
  } else if (slug === 'payments') {
    payload.paymentDate = cleaned.date;
    payload.paymentMode = String(cleaned.method || 'cash').toLowerCase();
    payload.type = 'customer_received';
    if (cleaned.paymentStage) payload.paymentStage = cleaned.paymentStage;
  } else if (slug === 'expenses') {
    payload.expenseDate = cleaned.date;
    payload.description = cleaned.note;
    payload.category = String(cleaned.category || 'other').toLowerCase();
  } else if (slug === 'users') {
    payload.displayName = cleaned.name;
    payload.userId = String(cleaned.name || '').trim().toUpperCase();
    const cleanId = String(cleaned.name || '').trim().replace(/@gmail\.com$/i, '').replace(/@.*$/, '').toLowerCase();
    payload.email = String(cleaned.email || (cleanId ? `${cleanId}@gmail.com` : '')).trim().toLowerCase();
    payload.role = String(cleaned.role || 'staff').toLowerCase();
    payload.isActive = cleaned.status !== 'Blocked';
    payload.isDeleted = false;
  }

  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(payload)) {
    fields[k] = encodeFirestoreValue(v);
  }

  const res = await fetch(getEndpoint(slug), {
    method: 'POST',
    headers: await getAdminHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ fields }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create ${slug} record: ${errText}`);
  }

  const doc = await res.json();
  if (slug === 'users') {
    if (payload.isActive) {
      await unrevokeUserAccess({ email: payload.email });
    } else {
      await revokeUserAccess({ email: payload.email });
    }
  }
  rowsCache.delete(slug);
  if (slug === 'payments' || slug === 'expenses') {
    rowsCache.delete('cashbook');
  }
  return normalize(slug, decodeDoc(doc));
}

export async function updateRow(slug: string, id: string, body: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const cleaned = clean(slug, body);
  const now = new Date().toISOString();
  const payload: Record<string, any> = { ...cleaned, updatedAt: now };

  if (slug === 'trips') {
    payload.customerName = (cleaned as Record<string, any>).customer || (cleaned as Record<string, any>).customerName || '';
    payload.totalFare = cleaned.amount;
    payload.tripDate = cleaned.startDate;
    payload.vehicleName = cleaned.vehicle;
  } else if (slug === 'vehicles') {
    payload.registrationNumber = cleaned.number;
    payload.name = cleaned.model;
  } else if (slug === 'payments') {
    payload.paymentDate = cleaned.date;
    payload.paymentMode = String(cleaned.method || 'cash').toLowerCase();
  } else if (slug === 'expenses') {
    payload.expenseDate = cleaned.date;
    payload.description = cleaned.note;
  } else if (slug === 'users') {
    payload.displayName = cleaned.name;
    const cleanId = String(cleaned.name || '').trim().replace(/@gmail\.com$/i, '').replace(/@.*$/, '').toLowerCase();
    payload.email = String(cleaned.email || (cleanId ? `${cleanId}@gmail.com` : '')).trim().toLowerCase();
    payload.role = String(cleaned.role || 'staff').toLowerCase();
    payload.isActive = cleaned.status !== 'Blocked';
    if (payload.isActive) {
      payload.isDeleted = false;
    }
  }

  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(payload)) {
    fields[k] = encodeFirestoreValue(v);
  }

  const res = await fetch(getEndpoint(slug, id), {
    method: 'PATCH',
    headers: await getAdminHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ fields }),
  });

  if (!res.ok) {
    return null;
  }

  if (slug === 'users') {
    if (payload.isActive) {
      await unrevokeUserAccess({ uid: id, email: payload.email });
    } else {
      await revokeUserAccess({ uid: id, email: payload.email });
    }
  }

  rowsCache.delete(slug);
  if (slug === 'payments' || slug === 'expenses') {
    rowsCache.delete('cashbook');
  }

  const doc = await res.json();
  return normalize(slug, decodeDoc(doc));
}

export async function deleteRow(
  slug: string,
  id: string,
  metadata?: Record<string, any>
): Promise<boolean> {
  try {
    const adminHeaders = await getAdminHeaders();
    const adminJsonHeaders = await getAdminHeaders({ 'Content-Type': 'application/json' });

    if (slug === 'cashbook') {
      if (id.startsWith('p-')) {
        return await deleteRow('payments', id.slice(2));
      }
      if (id.startsWith('e-')) {
        return await deleteRow('expenses', id.slice(2));
      }
    }

    let existingUserDocData: Record<string, any> = {};
    if (slug === 'users') {
      try {
        const userGetRes = await fetch(getEndpoint('users', id), { cache: 'no-store', headers: adminHeaders });
        if (userGetRes.ok) {
          existingUserDocData = decodeDoc(await userGetRes.json());
        }
      } catch {}
      if (Object.keys(existingUserDocData).length === 0) {
        try {
          const staffGetRes = await fetch(getEndpoint('staff', id), { cache: 'no-store', headers: adminHeaders });
          if (staffGetRes.ok) {
            existingUserDocData = decodeDoc(await staffGetRes.json());
          }
        } catch {}
      }
    }

    if (slug === 'trips') {
      try {
        const urlPay = getEndpoint('payments') + (API_KEY ? '&pageSize=300' : '?pageSize=300');
        const urlExp = getEndpoint('expenses') + (API_KEY ? '&pageSize=300' : '?pageSize=300');
        const [payRes, expRes] = await Promise.all([
          fetch(urlPay, { cache: 'no-store', headers: adminHeaders }).then((r) => (r.ok ? r.json() : null)),
          fetch(urlExp, { cache: 'no-store', headers: adminHeaders }).then((r) => (r.ok ? r.json() : null)),
        ]);

        if (payRes && payRes.documents) {
          for (const d of payRes.documents) {
            const dec = decodeDoc(d);
            if (
              dec.tripId === id ||
              dec.tripNumber === id ||
              dec.tripRef === id ||
              (typeof dec.tripRef === 'string' && dec.tripRef.includes(id))
            ) {
              await fetch(getEndpoint('payments', dec.id), { method: 'DELETE', headers: adminHeaders }).catch(() => {});
            }
          }
        }

        if (expRes && expRes.documents) {
          for (const d of expRes.documents) {
            const dec = decodeDoc(d);
            if (dec.tripId === id || dec.tripNumber === id) {
              await fetch(getEndpoint('expenses', dec.id), { method: 'DELETE', headers: adminHeaders }).catch(() => {});
            }
          }
        }
      } catch (cascadeErr) {
        console.warn('[AdminStore] Cascade delete linked records error:', cascadeErr);
      }
    }

    if (slug === 'payments') {
      try {
        const payRes = await fetch(getEndpoint('payments', id), { cache: 'no-store', headers: adminHeaders });
        if (payRes.ok) {
          const payDoc = decodeDoc(await payRes.json());
          const targetTripId = payDoc.tripId || payDoc.tripNumber;
          if (targetTripId && targetTripId !== 'general') {
            const tripsRes = await fetch(getEndpoint('trips') + (API_KEY ? '&pageSize=300' : '?pageSize=300'), { cache: 'no-store', headers: adminHeaders });
            const allPayRes = await fetch(getEndpoint('payments') + (API_KEY ? '&pageSize=300' : '?pageSize=300'), { cache: 'no-store', headers: adminHeaders });
            if (tripsRes.ok && allPayRes.ok) {
              const tripsData = await tripsRes.json();
              const allPayData = await allPayRes.json();
              const tripDocs = (tripsData.documents || []).map(decodeDoc);
              const allPayments = (allPayData.documents || []).map(decodeDoc).filter((p: any) => p.id !== id);

              const targetTrip = tripDocs.find((t: any) =>
                t.id === targetTripId ||
                t.tripNumber === targetTripId ||
                t.receiptNumber === targetTripId ||
                (t.receiptNumber && String(targetTripId).replace(/^#/, '') === String(t.receiptNumber).replace(/^#/, ''))
              );

              if (targetTrip) {
                const isLinked = (p: any) => {
                  return (
                    p.tripId === targetTrip.id ||
                    p.tripId === targetTrip.tripNumber ||
                    p.tripId === targetTrip.receiptNumber ||
                    (targetTrip.receiptNumber && String(p.tripId).replace(/^#/, '') === String(targetTrip.receiptNumber).replace(/^#/, ''))
                  );
                };

                const activeCustPayments = allPayments.filter((p: any) => p.type === 'customer_received' && isLinked(p));
                const activeDriverPayments = allPayments.filter((p: any) => p.type === 'driver_payment' && isLinked(p));
                const custPaidSum = activeCustPayments.reduce((s: number, p: any) => s + (Number(p.amount) || 0), 0);
                const driverPaidSum = activeDriverPayments.reduce((s: number, p: any) => s + (Number(p.amount) || 0), 0);

                const advancePayments = activeCustPayments.filter(
                  (p: any) => p.paymentStage === 'advance' || (p.notes && /advance/i.test(p.notes))
                );
                const advanceFromPayments = advancePayments.reduce((s: number, p: any) => s + (Number(p.amount) || 0), 0);

                const hasCustPayments = activeCustPayments.length > 0;
                const trueCustPaid = hasCustPayments ? custPaidSum : 0;
                const trueAdv = hasCustPayments ? advanceFromPayments : 0;

                const totalFare = Number(targetTrip.totalFare ?? (Number(targetTrip.baseFare || 0) + Number(targetTrip.extraKmCharge || 0))) || 0;
                const agreedPay = Number(targetTrip.driverAgreedPay) || 0;
                const trueCustBal = Math.max(0, totalFare - trueCustPaid);
                const trueDriverBal = Math.max(0, agreedPay - driverPaidSum);

                const patchUrl = `${getEndpoint('trips', targetTrip.id)}${API_KEY ? '&' : '?'}updateMask.fieldPaths=customerPaid&updateMask.fieldPaths=customerBalance&updateMask.fieldPaths=driverPaid&updateMask.fieldPaths=driverBalance&updateMask.fieldPaths=advanceReceived&updateMask.fieldPaths=updatedAt`;
                await fetch(patchUrl, {
                  method: 'PATCH',
                  headers: adminJsonHeaders,
                  body: JSON.stringify({
                    fields: {
                      customerPaid: encodeFirestoreValue(trueCustPaid),
                      customerBalance: encodeFirestoreValue(trueCustBal),
                      driverPaid: encodeFirestoreValue(driverPaidSum),
                      driverBalance: encodeFirestoreValue(trueDriverBal),
                      advanceReceived: encodeFirestoreValue(trueAdv),
                      updatedAt: encodeFirestoreValue(new Date().toISOString()),
                    },
                  }),
                }).catch(() => {});
                rowsCache.delete('trips');
              }
            }
          }
        }
      } catch (payReconcileErr) {
        console.warn('[AdminStore] Cascade delete linked payment error:', payReconcileErr);
      }
    }

    const now = new Date().toISOString();
    let res: Response;

    if (slug === 'users') {
      // Permanently remove deleted user documents from Cloud Firestore `users` and `staff` collections
      // (a full Trash backup + revoked_users guard is still saved below).
      res = await fetch(getEndpoint('users', id), {
        method: 'DELETE',
        headers: adminHeaders,
      });

      const targetEmail = String(
        existingUserDocData.email || metadata?.email || ''
      )
        .trim()
        .toLowerCase();
      const targetAuthEmail = String(existingUserDocData.authEmail || '')
        .trim()
        .toLowerCase();

      await revokeUserAccess({ uid: id, email: targetEmail });
      if (targetAuthEmail && targetAuthEmail !== targetEmail) {
        await revokeUserAccess({ uid: id, email: targetAuthEmail });
      }
      await deleteFirebaseAuthUser({ uid: id, email: targetAuthEmail || targetEmail }).catch((err) => {
        console.warn('[AdminStore] Firebase Auth deletion warning:', err);
      });

      try {
        // Delete corresponding staff record directly from Cloud Firestore
        await fetch(getEndpoint('staff', id), {
          method: 'DELETE',
          headers: adminHeaders,
        }).catch(() => {});

        // Delete any other users/staff documents sharing the exact same email
        if (targetEmail) {
          const [allUsersRes, allStaffRes] = await Promise.all([
            fetch(getEndpoint('users') + (API_KEY ? '&pageSize=300' : '?pageSize=300'), {
              cache: 'no-store',
              headers: adminHeaders,
            }).catch(() => null),
            fetch(getEndpoint('staff') + (API_KEY ? '&pageSize=300' : '?pageSize=300'), {
              cache: 'no-store',
              headers: adminHeaders,
            }).catch(() => null),
          ]);

          if (allUsersRes && allUsersRes.ok) {
            const allUsersJson = await allUsersRes.json();
            const allUsersDocs = (allUsersJson.documents || []).map(decodeDoc);
            for (const u of allUsersDocs) {
              const uEmail = String(u.email || '').trim().toLowerCase();
              const uAuthEmail = String(u.authEmail || '').trim().toLowerCase();
              if (u.id && u.id !== id && (uEmail === targetEmail || (targetEmail && uAuthEmail === targetEmail))) {
                await fetch(getEndpoint('users', u.id), {
                  method: 'DELETE',
                  headers: adminHeaders,
                }).catch(() => {});
                await revokeUserAccess({ uid: u.id, email: uEmail });
              }
            }
          }

          if (allStaffRes && allStaffRes.ok) {
            const allStaffJson = await allStaffRes.json();
            const allStaffDocs = (allStaffJson.documents || []).map(decodeDoc);
            for (const s of allStaffDocs) {
              const sEmail = String(s.email || '').trim().toLowerCase();
              if (s.id && (s.id === id || sEmail === targetEmail)) {
                await fetch(getEndpoint('staff', s.id), {
                  method: 'DELETE',
                  headers: adminHeaders,
                }).catch(() => {});
                await revokeUserAccess({ uid: s.id, email: sEmail || targetEmail });
              }
            }
          }
        }
      } catch (userCascadeErr) {
        console.warn('[AdminStore] User deletion cascade warning:', userCascadeErr);
      }
    } else {
      const patchMask = 'updateMask.fieldPaths=isDeleted&updateMask.fieldPaths=deletedAt&updateMask.fieldPaths=updatedAt';
      const patchUrl = getEndpoint(slug, id) + (API_KEY ? '&' : '?') + patchMask;

      const patchFields: Record<string, any> = {
        isDeleted: encodeFirestoreValue(true),
        deletedAt: encodeFirestoreValue(now),
        updatedAt: encodeFirestoreValue(now),
      };

      res = await fetch(patchUrl, {
        method: 'PATCH',
        headers: adminJsonHeaders,
        body: JSON.stringify({ fields: patchFields }),
      });
    }

    // Also record in trash collection
    try {
      let existingDocData: Record<string, any> =
        slug === 'users' && Object.keys(existingUserDocData).length > 0
          ? { ...existingUserDocData }
          : {};
      if (Object.keys(existingDocData).length === 0) {
        try {
          const getRes = await fetch(getEndpoint(slug, id), { cache: 'no-store', headers: adminHeaders });
          if (getRes.ok) {
            existingDocData = decodeDoc(await getRes.json());
          }
        } catch {}
      }
      if (slug === 'users' && metadata?.email && !existingDocData.email) {
        existingDocData.email = String(metadata.email).trim().toLowerCase();
      }
      if (slug === 'users' && metadata?.name && !existingDocData.displayName) {
        existingDocData.displayName = metadata.name;
      }

      const trashId = `${slug}_${id}`;
      const recordName = existingDocData.category
        ? `${String(existingDocData.category).toUpperCase()}: ${existingDocData.description || existingDocData.note || ''} (₹${existingDocData.amount || 0})`
        : existingDocData.customer ||
          existingDocData.customerName ||
          existingDocData.displayName ||
          existingDocData.name ||
          existingDocData.email ||
          `${slug.toUpperCase()} #${id}`;

      const updateMaskParams = [
        'updateMask.fieldPaths=id',
        'updateMask.fieldPaths=originalId',
        'updateMask.fieldPaths=originalCollection',
        'updateMask.fieldPaths=recordName',
        'updateMask.fieldPaths=recordType',
        'updateMask.fieldPaths=isDeleted',
        'updateMask.fieldPaths=deletedAt',
        'updateMask.fieldPaths=restored',
        'updateMask.fieldPaths=updatedAt',
        'updateMask.fieldPaths=data',
      ].join('&');

      const trashUrl = `${getEndpoint('trash', trashId)}${API_KEY ? '&' : '?'}${updateMaskParams}`;
      await fetch(trashUrl, {
        method: 'PATCH',
        headers: adminJsonHeaders,
        body: JSON.stringify({
          fields: {
            id: encodeFirestoreValue(trashId),
            originalId: encodeFirestoreValue(id),
            originalCollection: encodeFirestoreValue(slug),
            recordName: encodeFirestoreValue(recordName),
            recordType: encodeFirestoreValue(slug),
            isDeleted: encodeFirestoreValue(true),
            deletedAt: encodeFirestoreValue(now),
            restored: encodeFirestoreValue(false),
            updatedAt: encodeFirestoreValue(now),
            data: encodeFirestoreValue({ ...existingDocData, isDeleted: true, deletedAt: now }),
          },
        }),
      });

      // Also record in audit_logs collection
      const auditId = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const auditMask = [
        'updateMask.fieldPaths=id',
        'updateMask.fieldPaths=action',
        'updateMask.fieldPaths=collectionName',
        'updateMask.fieldPaths=recordId',
        'updateMask.fieldPaths=userId',
        'updateMask.fieldPaths=userEmail',
        'updateMask.fieldPaths=userRole',
        'updateMask.fieldPaths=timestamp',
        'updateMask.fieldPaths=details',
      ].join('&');
      const auditUrl = `${getEndpoint('audit_logs', auditId)}${API_KEY ? '&' : '?'}${auditMask}`;
      await fetch(auditUrl, {
        method: 'PATCH',
        headers: adminJsonHeaders,
        body: JSON.stringify({
          fields: {
            id: encodeFirestoreValue(auditId),
            action: encodeFirestoreValue('SOFT_DELETE'),
            collectionName: encodeFirestoreValue(slug),
            recordId: encodeFirestoreValue(id),
            userId: encodeFirestoreValue('admin'),
            userEmail: encodeFirestoreValue('admin@gmail.com'),
            userRole: encodeFirestoreValue('admin'),
            timestamp: encodeFirestoreValue(now),
            details: encodeFirestoreValue(`Deleted ${recordName} from ${slug}.`),
          },
        }),
      }).catch(() => {});
    } catch (trashErr) {
      console.warn('[AdminStore] Record in trash collection error:', trashErr);
    }

    rowsCache.delete(slug);
    if (slug === 'trips') {
      rowsCache.delete('payments');
      rowsCache.delete('expenses');
      rowsCache.delete('cashbook');
    }
    if (slug === 'payments' || slug === 'expenses') {
      rowsCache.delete('trips');
      rowsCache.delete('cashbook');
    }
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}

