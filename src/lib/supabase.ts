import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 
  (typeof import.meta !== 'undefined' && import.meta?.env?.VITE_SUPABASE_URL) ||
  process?.env?.VITE_SUPABASE_URL ||
  'https://fqdrgsbljplhfgjzvaoq.supabase.co';

const supabaseAnonKey = 
  (typeof import.meta !== 'undefined' && import.meta?.env?.VITE_SUPABASE_ANON_KEY) ||
  process?.env?.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZxZHJnc2JsanBsaGZnanp2YW9xIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MTg4MDQzNiwiZXhwIjoyMDk3NDU2NDM2fQ.QhX0v4Qc7AO2IzNwarBcbW3HjFELrL45ldB2WcFaK_Q';

if (!supabaseUrl) {
  throw new Error('Missing environment variable: VITE_SUPABASE_URL. Please check your .env file.')
}

if (!supabaseAnonKey) {
  throw new Error('Missing environment variable: VITE_SUPABASE_ANON_KEY. Please check your .env file.')
}

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey
)

/**
 * Fetch all rows from a paginated Supabase query, bypassing PostgREST's default 1,000-row cap.
 * Callers must pass a deterministic `.order(...)` on the query so pages do not drift.
 */
export async function fetchAllRows<T = any>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>,
  pageSize = 1000
): Promise<T[]> {
  const all: T[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
    from += data.length;
  }

  return all;
}

/**
 * Filter out visits belonging to soft-deleted customers while keeping walk-in visits.
 */
export function filterActiveVisits<T extends { customer?: any }>(visits: T[]): T[] {
  return visits.filter((v) => {
    if (!v.customer) return true;
    return Array.isArray(v.customer)
      ? v.customer.every((c) => !c?.is_deleted)
      : !v.customer.is_deleted;
  });
}

/**
 * Canonical visit revenue resolver with fallback to totals and line items when grand_total is 0/null.
 */
export function getVisitRevenue(v: any): number {
  const gt = Number(v.grand_total);
  if (!isNaN(gt) && gt > 0) return gt;

  const st = Number(v.service_total || 0);
  const pt = Number(v.product_total || 0);
  const disc = Number(v.discount_amount || 0);
  const calculated = Math.max(0, st + pt - disc);
  if (calculated > 0) return calculated;

  const svcsTotal = Array.isArray(v.visit_services)
    ? v.visit_services.reduce((s: number, item: any) => s + Number(item.price || 0), 0)
    : 0;
  const prodsTotal = Array.isArray(v.visit_products)
    ? v.visit_products.reduce((s: number, item: any) => s + Number(item.price || 0) * Number(item.quantity ?? 1), 0)
    : 0;
  if (svcsTotal + prodsTotal > 0) {
    return Math.max(0, svcsTotal + prodsTotal - disc);
  }

  return !isNaN(gt) ? Math.max(0, gt) : 0;
}