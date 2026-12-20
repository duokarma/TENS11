import React, { useState, useEffect, useMemo } from 'react';
import { customerService } from '../lib/customerService';
import type { Customer, CustomerNote } from '../types';
import { 
  Search, Plus, User, Scissors, Receipt, Package,
  Trash2, Edit2, X, Users, UserPlus, IndianRupee, TrendingUp, Calendar as CalendarIcon,
  ChevronLeft, ChevronRight, ChevronDown, Download, FileSpreadsheet, FileText, Printer,
  MessageCircle, Star, ClipboardList, Tag, Filter, SortDesc,
  NotebookPen, Save, PlusCircle, Sparkles, Eye, EyeOff, Database
} from 'lucide-react';
import { generateInvoicePDF, generateProductInvoicePDF } from '../lib/pdfGenerator';
import { generateAllInvoicesCombinedPDF, processInvoices, calculateReportSummary } from '../lib/gstReportService';
import { calculateGST } from '../lib/taxCalculator';
import { format, isThisMonth, isToday, isYesterday, isThisWeek } from 'date-fns';
import toast from 'react-hot-toast';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { supabase, fetchAllRows } from '../lib/supabase';
import { serviceService } from '../lib/serviceService';
import type { SalonService } from '../lib/serviceService';
import Select, { components } from 'react-select';
import { computeChurnStatus, getChurnBadgeStyle, getServiceRecommendations } from '../lib/aiInsights';

const CustomSelectInput = (props: any) => (
  <components.Input
    {...props}
    autoComplete="off"
    autoCorrect="off"
    spellCheck={false}
  />
);

const selectStyles = {
  control: (base: any, state: any) => ({
    ...base,
    background: 'rgba(0, 0, 0, 0.4)',
    borderColor: state.isFocused ? 'rgba(212, 175, 55, 0.45)' : 'rgba(255, 255, 255, 0.12)',
    borderRadius: '0.75rem',
    minHeight: '44px',
    padding: '2px 4px',
    boxShadow: state.isFocused ? '0 0 0 1px rgba(212, 175, 55, 0.25)' : 'none',
    '&:hover': {
      borderColor: state.isFocused ? 'rgba(212, 175, 55, 0.6)' : 'rgba(255, 255, 255, 0.25)'
    }
  }),
  valueContainer: (base: any) => ({
    ...base,
    padding: '2px 8px'
  }),
  menu: (base: any) => ({
    ...base,
    background: '#141414',
    border: '1px solid rgba(212, 175, 55, 0.3)',
    borderRadius: '0.75rem',
    overflow: 'hidden',
    boxShadow: '0 24px 48px -8px rgba(0, 0, 0, 0.95), 0 0 0 1px rgba(255, 255, 255, 0.1)',
    zIndex: 99999
  }),
  menuPortal: (base: any) => ({
    ...base,
    zIndex: 99999
  }),
  menuList: (base: any) => ({
    ...base,
    padding: '6px',
    maxHeight: '420px',
    '&::-webkit-scrollbar': {
      width: '6px'
    },
    '&::-webkit-scrollbar-track': {
      background: 'rgba(0, 0, 0, 0.25)',
      borderRadius: '4px'
    },
    '&::-webkit-scrollbar-thumb': {
      background: 'rgba(212, 175, 55, 0.35)',
      borderRadius: '4px'
    },
    '&::-webkit-scrollbar-thumb:hover': {
      background: 'rgba(212, 175, 55, 0.6)'
    }
  }),
  option: (base: any, state: any) => ({
    ...base,
    borderRadius: '0.5rem',
    margin: '1px 0',
    backgroundColor: state.isSelected
      ? 'rgba(212, 175, 55, 0.25)'
      : state.isFocused
        ? 'rgba(255, 255, 255, 0.08)'
        : 'transparent',
    color: state.isDisabled ? 'rgba(255, 255, 255, 0.35)' : '#fff',
    cursor: state.isDisabled ? 'not-allowed' : 'pointer',
    padding: '6px 10px',
    '&:active': {
      backgroundColor: state.isDisabled ? 'transparent' : 'rgba(255, 255, 255, 0.14)'
    }
  }),
  singleValue: (base: any) => ({
    ...base,
    color: '#fff',
    maxWidth: 'calc(100% - 8px)'
  }),
  input: (base: any) => ({
    ...base,
    color: '#fff',
    margin: 0,
    padding: 0
  }),
  placeholder: (base: any) => ({
    ...base,
    color: 'rgba(255, 255, 255, 0.35)',
    fontSize: '0.875rem'
  }),
  noOptionsMessage: (base: any) => ({
    ...base,
    color: 'rgba(255, 255, 255, 0.4)',
    fontSize: '0.875rem',
    padding: '12px'
  }),
  groupHeading: (base: any) => ({
    ...base,
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: '0.75rem',
    letterSpacing: '0.1em',
    textTransform: 'uppercase'
  })
};

const customProductFilter = (candidate: any, input: string) => {
  if (!input) return true;
  const q = input.toLowerCase().trim();
  const name = (candidate.data.name || candidate.data.label || '').toLowerCase();
  const price = candidate.data.price !== undefined ? candidate.data.price.toString() : '';
  const barcode = (candidate.data.barcode || '').toLowerCase();
  const category = (candidate.data.category || '').toLowerCase();
  return name.includes(q) || price.includes(q) || barcode.includes(q) || category.includes(q);
};

const formatProductOptionLabel = (option: any, { context }: { context: 'menu' | 'value' }) => {
  if (context === 'value') {
    return (
      <div className="flex items-center justify-between gap-2 w-full text-sm font-medium text-white min-w-0">
        <span className="truncate">{option.name || option.label}</span>
        <span className="text-[var(--gold)] font-semibold shrink-0">₹{(option.price ?? 0).toLocaleString()}</span>
      </div>
    );
  }
  const isOutOfStock = option.stock <= 0;
  const isLowStock = option.stock > 0 && option.stock <= 5;
  return (
    <div className="flex items-center justify-between gap-2.5 py-0.5 w-full min-w-0">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <span className="text-sm font-medium text-white truncate">{option.name || option.label}</span>
        {isOutOfStock ? (
          <span className="text-[11px] text-amber-300 font-medium shrink-0 flex items-center gap-1 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
            0 in stock (Available)
          </span>
        ) : isLowStock ? (
          <span className="text-[11px] text-amber-400 font-medium shrink-0 flex items-center gap-1 bg-amber-500/10 px-1.5 py-0.5 rounded">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
            {option.stock} in stock
          </span>
        ) : (
          <span className="text-[11px] text-emerald-400/90 font-medium shrink-0 flex items-center gap-1 bg-emerald-500/10 px-1.5 py-0.5 rounded">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            {option.stock} in stock
          </span>
        )}
      </div>
      <span className="text-xs font-semibold text-[var(--gold)] shrink-0 px-2 py-0.5 rounded bg-[var(--gold)]/10 border border-[var(--gold)]/20 whitespace-nowrap">
        ₹{(option.price ?? 0).toLocaleString()}
      </span>
    </div>
  );
};


const customerSchema = z.object({
  name: z.string().min(2, "Name is required"),
  phone: z.string().min(10, "Valid phone number is required"),
  dobDay: z.string().optional(),
  dobMonth: z.string().optional(),
  dobYear: z.string().optional(),
  payment_due: z.string().optional(),
  notes: z.string().optional()
});
type CustomerFormData = z.infer<typeof customerSchema>;

// ── HealthCustomerCard ─────────────────────────────────────────────────────
interface HealthCustomerCardProps {
  customer: Customer;
  status: 'Active' | 'AtRisk' | 'Churned';
  allVisits: any[];
  onRecordVisit: (c: Customer) => void;
  onViewHistory: (id: number) => void;
}

function HealthCustomerCard({ customer, status, allVisits, onRecordVisit, onViewHistory }: HealthCustomerCardProps) {
  const { daysSince } = computeChurnStatus(customer.id, allVisits);
  const visitCount = allVisits.filter(v => v.customer_id === customer.id).length;
  const initials = customer.name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase();

  const dotColor = status === 'Active' ? '#34d399' : status === 'AtRisk' ? '#fbbf24' : '#f87171';
  const accentBorder = status === 'Active'
    ? 'border-l-emerald-400/40'
    : status === 'AtRisk'
    ? 'border-l-amber-400/40'
    : 'border-l-rose-400/40';
  const avatarBg = status === 'Active'
    ? 'bg-emerald-400/10 border-emerald-400/20 text-emerald-300'
    : status === 'AtRisk'
    ? 'bg-amber-400/10 border-amber-400/20 text-amber-300'
    : 'bg-rose-400/10 border-rose-400/20 text-rose-300';

  return (
    <div className={`flex items-center gap-3 px-4 py-3 border-b border-white/5 border-l-2 ${accentBorder} hover:bg-white/[0.03] transition-colors group`}>
      {/* Avatar */}
      <div className={`h-9 w-9 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${avatarBg}`}>
        {initials}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-white truncate">{customer.name}</div>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-[11px] text-white/40 truncate">{customer.phone}</span>
          {daysSince !== null && (
            <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ background: `${dotColor}18`, color: dotColor }}>
              {daysSince === 0 ? 'Today' : `${daysSince}d ago`}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          {visitCount > 0 && (
            <span className="text-[10px] text-white/30">{visitCount} visit{visitCount !== 1 ? 's' : ''}</span>
          )}
          {(customer.payment_due || 0) > 0 && (
            <span className="text-[10px] text-rose-400">⚠️ Due ₹{customer.payment_due!.toLocaleString()}</span>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
        <button
          onClick={() => onRecordVisit(customer)}
          title="Record Visit"
          className="p-1.5 rounded-lg hover:bg-emerald-400/10 text-emerald-400 transition-colors"
        >
          <ClipboardList className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => onViewHistory(customer.id)}
          title="View History"
          className="p-1.5 rounded-lg hover:bg-white/10 text-white/60 transition-colors"
        >
          <CalendarIcon className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export default function Customers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterTime, setFilterTime] = useState<'all' | 'today' | 'week' | 'month' | 'monthYear'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'spend' | 'alphabet'>('recent');
  const [showPaymentDue, setShowPaymentDue] = useState(false);
  const [churnFilter, setChurnFilter] = useState<'all' | 'Active' | 'AtRisk' | 'Churned'>('all');
  const [showRevenue, setShowRevenue] = useState(false);
  const [showCustomerHealth, setShowCustomerHealth] = useState(false);
  const [allVisitsForChurn, setAllVisitsForChurn] = useState<any[]>([]);
  const [allCustomersForHealth, setAllCustomersForHealth] = useState<Customer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 10;
  const [isExporting, setIsExporting] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [invoiceMonth, setInvoiceMonth] = useState<string>('all'); // 'all' | 'YYYY-MM'
  const [filterMonthYear, setFilterMonthYear] = useState<string>('all'); // 'all' | 'YYYY-MM'
  
  const [services, setServices] = useState<SalonService[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [stats, setStats] = useState({ totalCustomers: 0, newThisMonth: 0, totalRevenue: 0, avgSpend: 0 });

  const groupedServices = useMemo(() => services.reduce((acc, service) => {
    const category = service.category || 'Other';
    if (!acc[category]) acc[category] = [];
    acc[category].push(service);
    return acc;
  }, {} as Record<string, typeof services>), [services]);

  const serviceOptions = useMemo(() => {
    return Object.entries(groupedServices).map(([category, items]) => ({
      label: category,
      options: items.map(s => ({
        value: s.id.toString(),
        label: `${s.service_name} - ₹${s.price}`
      }))
    }));
  }, [groupedServices]);

  const productOptions = useMemo(() => {
    return products.map(p => {
      const stock = Number(p.current_stock ?? p.currentStock ?? 0);
      const price = Number(p.selling_price ?? p.sellingPrice ?? 0);
      return {
        value: p.id.toString(),
        label: `${p.name} - ₹${price}`,
        name: p.name,
        price: price,
        stock: stock,
        barcode: p.barcode || '',
        category: p.category || ''
      };
    });
  }, [products]);


  // Discount & Payment state for Add Customer modal
  const [addFinalAmount, setAddFinalAmount] = useState<string>('');
  const [addPaymentMethod, setAddPaymentMethod] = useState<string>('Cash');
  // Discount & Payment state for Record Visit modal
  const [visitFinalAmount, setVisitFinalAmount] = useState<string>('');
  const [visitPaymentMethod, setVisitPaymentMethod] = useState<string>('Cash');

  const [error, setError] = useState<string | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  // Silent migration to merge both Khyati records into one customer
  useEffect(() => {
    const mergeKhyati = async () => {
      if (localStorage.getItem('khyati_merged_v6')) return;
      try {
        // Find both Khyati customer records by phone number
        const { data: khyatiRecords } = await supabase
          .from('customers')
          .select('*')
          .eq('phone', '7990348733')
          .order('created_at', { ascending: true });
        
        if (!khyatiRecords || khyatiRecords.length < 2) {
          // Only one record or none — nothing to merge
          localStorage.setItem('khyati_merged_v6', 'true');
          return;
        }

        // The OLDER record (July 3rd) and the NEWER record (July 9th)
        const oldRecord = khyatiRecords[0]; // id: 38 (July 3rd)
        const newRecord = khyatiRecords[1]; // id: 74 (July 9th)

        // 1. Move ALL visits from old customer to new customer
        await supabase
          .from('customer_visits')
          .update({ customer_id: newRecord.id })
          .eq('customer_id', oldRecord.id);

        // 2. Now find ALL visits for the merged customer
        const { data: allVisits } = await supabase
          .from('customer_visits')
          .select('*')
          .eq('customer_id', newRecord.id)
          .eq('is_deleted', false);

        // 3. Fix any visits that got recorded today but should be July 3rd
        //    The original July 3rd visit was ₹3,400 — find it by amount
        if (allVisits) {
          // Check for visits dated today that are ₹3,400 (these were our broken restores)
          const today = new Date().toISOString().split('T')[0]; // '2026-07-10'
          const brokenVisits = allVisits.filter(v => {
            const vDate = v.visit_date.split('T')[0];
            return vDate === today && Number(v.grand_total) === 3400;
          });

          if (brokenVisits.length > 0) {
            // Keep only one of these and fix its date to July 3rd
            const keepVisit = brokenVisits[0];
            await supabase.from('customer_visits').update({
              visit_date: '2026-07-03T12:00:00Z'
            }).eq('id', keepVisit.id);

            // Delete any extra duplicate ₹3,400 visits from today
            for (let i = 1; i < brokenVisits.length; i++) {
              await supabase.from('customer_visits').update({
                is_deleted: true
              }).eq('id', brokenVisits[i].id);
            }
          } else {
            // No broken visits today — check if there's already a July 3rd visit
            const jul3Visits = allVisits.filter(v => v.visit_date.split('T')[0] === '2026-07-03');
            if (jul3Visits.length === 0) {
              // The original July 3rd visit is completely gone — recreate it
              await supabase.from('customer_visits').insert({
                customer_id: newRecord.id,
                visit_date: '2026-07-03T12:00:00Z',
                service_total: 0,
                product_total: 3400,
                original_total: 3400,
                discount_amount: 0,
                grand_total: 3400,
                payment_method: 'Cash'
              });
            }
          }
        }

        // 4. Recalculate total amount_paid from all active visits
        const { data: finalVisits } = await supabase
          .from('customer_visits')
          .select('grand_total')
          .eq('customer_id', newRecord.id)
          .eq('is_deleted', false);
        
        const totalPaid = (finalVisits || []).reduce((sum, v) => sum + Number(v.grand_total || 0), 0);

        // 5. Update the surviving customer with correct total and merge any data
        const mergedServices = Array.from(new Set([
          ...(oldRecord.services_taken || []),
          ...(newRecord.services_taken || [])
        ]));
        const mergedProducts = Array.from(new Set([
          ...(oldRecord.products_bought || []),
          ...(newRecord.products_bought || [])
        ]));
        const mergedStaff = Array.from(new Set([
          ...(oldRecord.staff_served || []),
          ...(newRecord.staff_served || [])
        ]));

        await supabase.from('customers').update({
          amount_paid: totalPaid,
          services_taken: mergedServices,
          products_bought: mergedProducts,
          staff_served: mergedStaff,
          is_deleted: false
        }).eq('id', newRecord.id);

        // 6. Soft-delete the old duplicate customer record
        await supabase.from('customers').update({
          is_deleted: true
        }).eq('id', oldRecord.id);

        localStorage.setItem('khyati_merged_v6', 'true');
        loadData();
        console.log('Khyati records merged successfully');
      } catch(e) {
        console.error("Migration error:", e);
      }
    };
    mergeKhyati();
  }, []);
  
  // Modals state
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [customerToEdit, setCustomerToEdit] = useState<Customer | null>(null);
  const [customerServices, setCustomerServices] = useState<{serviceId: string, customPrice?: number, isEditingPrice?: boolean}[]>([]);
  const [customerProducts, setCustomerProducts] = useState<{productId: string, quantity: number}[]>([]);
  const [customerStaffId, setCustomerStaffId] = useState<string>('');
  const [customerStaffIds, setCustomerStaffIds] = useState<string[]>([]);
  
  const [selectedCustomerForHistory, setSelectedCustomerForHistory] = useState<number | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<any[]>([]);
  const [selectedCustomerRewards, setSelectedCustomerRewards] = useState<{points: number, membership_tier: string} | null>(null);

  // Notes state
  const [customerNotes, setCustomerNotes] = useState<CustomerNote[]>([]);
  const [isLoadingNotes, setIsLoadingNotes] = useState(false);
  const [showAddNote, setShowAddNote] = useState(false);
  const [newNoteText, setNewNoteText] = useState('');
  const [newNoteDate, setNewNoteDate] = useState(new Date().toISOString().split('T')[0]);
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editNoteText, setEditNoteText] = useState('');
  const [editNoteDate, setEditNoteDate] = useState('');

  // Record Visit modal state
  const [isRecordVisitOpen, setIsRecordVisitOpen] = useState(false);
  const [visitCustomer, setVisitCustomer] = useState<Customer | null>(null);
  const [visitServices, setVisitServices] = useState<{serviceId: string, customPrice?: number, isEditingPrice?: boolean}[]>([]);
  const [visitProducts, setVisitProducts] = useState<{productId: string, quantity: number}[]>([]);
  const [visitStaffId, setVisitStaffId] = useState<string>('');
  const [visitStaffIds, setVisitStaffIds] = useState<string[]>([]);
  const [isSubmittingVisit, setIsSubmittingVisit] = useState(false);
  const [visitToEdit, setVisitToEdit] = useState<any | null>(null);

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<CustomerFormData>({
    resolver: zodResolver(customerSchema)
  });

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [custData, srvData, stfRes, prodRes, statsData, allVisitsData, allCustsData] = await Promise.all([
        customerService.getCustomers({ page, limit, search: debouncedSearch }),
        serviceService.getServices(),
        supabase.from('staff').select('*').eq('is_deleted', false),
        supabase.from('products').select('*').eq('is_deleted', false),
        customerService.getCustomerStats(),
        fetchAllRows((from, to) =>
          supabase
            .from('customer_visits')
            .select('customer_id, grand_total, visit_date, visit_services(service_name)')
            .eq('is_deleted', false)
            .order('visit_date', { ascending: false })
            .order('id', { ascending: false })
            .range(from, to)
        ),
        fetchAllRows((from, to) =>
          supabase
            .from('customers')
            .select('id, name, phone, amount_paid, payment_due, notes, dob, created_at')
            .eq('is_deleted', false)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .range(from, to)
        )
      ]);
      setCustomers(custData.data);
      setTotalCount(custData.count);
      setStats(statsData);
      setServices(srvData);
      if (stfRes.data) setStaff(stfRes.data);
      if (prodRes.data) setProducts(prodRes.data);
      setAllVisitsForChurn(allVisitsData);
      const mapped = allCustsData.map((c: any) => ({
        ...c,
        amountPaid: c.amount_paid,
        createdAt: c.created_at,
      })) as Customer[];
      setAllCustomersForHealth(mapped);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load data');
      toast.error('Failed to load data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const channel = supabase
      .channel('customers-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_visits' }, loadData)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [page, debouncedSearch]);

  useEffect(() => {
    const fetchHistory = async () => {
      if (selectedCustomerForHistory) {
        setIsLoadingNotes(true);
        const [{ data: historyData }, { data: rewardsData }, notes] = await Promise.all([
          supabase
            .from('customer_visits')
            .select('*, visit_services(*), visit_products(*)')
            .eq('customer_id', selectedCustomerForHistory)
            .eq('is_deleted', false)
            .order('visit_date', { ascending: false }),
          supabase
            .from('customer_rewards')
            .select('*')
            .eq('customer_id', selectedCustomerForHistory)
            .maybeSingle(),
          customerService.getCustomerNotes(selectedCustomerForHistory).catch(() => [] as CustomerNote[])
        ]);
        setSelectedHistory(historyData || []);
        setSelectedCustomerRewards(rewardsData || { points: 0, membership_tier: 'Standard' });
        setCustomerNotes(notes);
        setIsLoadingNotes(false);
      }
    };
    fetchHistory();
  }, [selectedCustomerForHistory]);

  const handleAddNote = async () => {
    if (!newNoteText.trim() || !selectedCustomerForHistory) return;
    setIsSavingNote(true);
    try {
      const added = await customerService.addCustomerNote(selectedCustomerForHistory, newNoteText, newNoteDate);
      setCustomerNotes(prev => [added, ...prev].sort((a, b) => b.note_date.localeCompare(a.note_date)));
      setNewNoteText('');
      setNewNoteDate(new Date().toISOString().split('T')[0]);
      setShowAddNote(false);
      toast.success('Note added!');
    } catch (err: any) {
      toast.error(err.message || 'Failed to add note');
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleUpdateNote = async (noteId: number) => {
    if (!editNoteText.trim()) return;
    setIsSavingNote(true);
    try {
      const updated = await customerService.updateCustomerNote(noteId, editNoteText, editNoteDate);
      setCustomerNotes(prev =>
        prev.map(n => n.id === noteId ? updated : n).sort((a, b) => b.note_date.localeCompare(a.note_date))
      );
      setEditingNoteId(null);
      toast.success('Note updated!');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update note');
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: number) => {
    if (!window.confirm('Delete this note permanently?')) return;
    try {
      await customerService.deleteCustomerNote(noteId);
      setCustomerNotes(prev => prev.filter(n => n.id !== noteId));
      toast.success('Note deleted.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete note');
    }
  };

  const handleDeleteVisit = async (visitId: string) => {
    if (!window.confirm("Are you sure you want to completely delete this visit? This will reverse revenue, restock products, and remove staff commissions. This action cannot be undone.")) {
      return;
    }
    try {
      // 1. Fetch visit details
      const { data: visit, error: vErr } = await supabase.from('customer_visits').select('*').eq('id', visitId).single();
      if (vErr || !visit) throw new Error("Could not find visit");

      // 2. Subtract from customer amount_paid
      const { data: cust } = await supabase.from('customers').select('amount_paid').eq('id', visit.customer_id).single();
      if (cust) {
        const newTotal = Math.max(0, Number(cust.amount_paid) - Number(visit.grand_total));
        await supabase.from('customers').update({ amount_paid: newTotal }).eq('id', visit.customer_id);
      }

      // 3. Restock products
      const { data: vpData } = await supabase.from('visit_products').select('product_id, quantity').eq('visit_id', visitId);
      if (vpData) {
        for (const vp of vpData) {
          const { data: p } = await supabase.from('products').select('*').eq('id', vp.product_id).single();
          if (p) {
            const currentStock = Number(p.current_stock ?? 0);
            const currentSold = Number(p.sold_quantity ?? 0);
            const currentConsumed = Number(p.salon_consumption ?? 0);
            const currentPurchased = Number(p.purchased_quantity ?? 0);

            const restoredStock = currentStock + Number(vp.quantity);
            const restoredSold = Math.max(0, currentSold - Number(vp.quantity));
            const restoredPurchased = Math.max(currentPurchased, restoredStock + restoredSold + currentConsumed);

            await supabase.from('products').update({
              current_stock: restoredStock,
              sold_quantity: restoredSold,
              purchased_quantity: restoredPurchased
            }).eq('id', vp.product_id);
          }
        }
      }

      // 4. Delete visit relationships
      await supabase.from('visit_services').delete().eq('visit_id', visitId);
      await supabase.from('visit_products').delete().eq('visit_id', visitId);
      await supabase.from('staff_commissions').delete().eq('visit_id', visitId);

      // 5. Reset appointment if exists
      await supabase.from('appointments').update({ status: 'scheduled', converted_visit_id: null }).eq('converted_visit_id', visitId);

      // 6. Delete visit (mark as deleted)
      await supabase.from('customer_visits').update({ is_deleted: true }).eq('id', visitId);

      // Update local state
      setSelectedHistory(prev => prev.filter(v => v.id !== visitId));
      loadData(); // Refresh customers list for amount_paid updates
      toast.success("Visit completely reversed and deleted.");

    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to delete visit");
    }
  };

  const handleEditVisit = async (visitId: string, currentDate: string, currentTotal: number, customerId: string) => {
    const rawDate = currentDate.split('T')[0];
    const newDateStr = window.prompt("Enter new date for this visit (YYYY-MM-DD):", rawDate);
    if (!newDateStr) return;
    
    // Basic date validation
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDateStr)) {
      toast.error("Invalid date format. Please use YYYY-MM-DD.");
      return;
    }

    const newTotalStr = window.prompt("Enter new Grand Total (₹):", String(currentTotal));
    if (!newTotalStr) return;
    const newTotal = Number(newTotalStr);
    if (isNaN(newTotal) || newTotal < 0) {
      toast.error("Invalid amount.");
      return;
    }

    // Set time to noon UTC to avoid timezone shifting issues
    const newDate = `${newDateStr}T12:00:00Z`;

    try {
      // If total changed, update customer amount_paid
      const difference = newTotal - currentTotal;
      if (difference !== 0) {
        const { data: cust } = await supabase.from('customers').select('amount_paid').eq('id', customerId).single();
        if (cust) {
           await supabase.from('customers').update({ amount_paid: Number(cust.amount_paid || 0) + difference }).eq('id', customerId);
        }
      }

      await supabase.from('customer_visits').update({ visit_date: newDate, grand_total: newTotal }).eq('id', visitId);
      
      setSelectedHistory(prev => prev.map(v => v.id === visitId ? { ...v, visit_date: newDate, grand_total: newTotal } : v));
      toast.success("Visit updated!");
      loadData(); // refresh customers list if amount_paid changed
    } catch (err: any) {
      toast.error(err.message || "Failed to update visit");
    }
  };

  const openAddModal = () => {
    setCustomerToEdit(null);
    setCustomerServices([{ serviceId: '' }]);
    setCustomerProducts([]);
    setCustomerStaffId('');
    setCustomerStaffIds([]);
    setAddFinalAmount('');
    setAddPaymentMethod('Cash');
    reset({ name: '', phone: '', dobDay: '', dobMonth: '', dobYear: '', payment_due: '', notes: '' });
    setIsCustomerModalOpen(true);
  };

  const openEditModal = (customer: Customer) => {
    setCustomerToEdit(customer);
    let dDay = '', dMonth = '', dYear = '';
    if (customer.dob) {
      const [y, m, d] = customer.dob.split('-');
      dDay = d.substring(0, 2);
      dMonth = m;
      dYear = y !== '1900' ? y : '';
    }

    // Match existing services by name
    const matchedServices = customer.services_taken 
      ? customer.services_taken.map(name => {
          const s = services.find(x => x.service_name === name);
          return s ? { serviceId: s.id } : null;
        }).filter(Boolean) as {serviceId: string}[]
      : [];
    setCustomerServices(matchedServices);

    const matchedProducts = customer.products_bought
      ? customer.products_bought.map(name => {
          const p = products.find(x => x.name === name);
          return p ? { productId: p.id, quantity: 1 } : null;
        }).filter(Boolean) as {productId: string, quantity: number}[]
      : [];
    setCustomerProducts(matchedProducts);

    const matchedStaff = customer.staff_served && customer.staff_served.length > 0
      ? staff.find(s => s.name === customer.staff_served?.[0] || (s as any).staff_name === customer.staff_served?.[0])
      : null;
    setCustomerStaffId(matchedStaff ? matchedStaff.id.toString() : '');
    setCustomerStaffIds(matchedStaff ? [matchedStaff.id.toString()] : []);

    reset({
      name: customer.name,
      phone: customer.phone,
      dobDay: dDay,
      dobMonth: dMonth,
      dobYear: dYear,
      payment_due: customer.payment_due ? customer.payment_due.toString() : '',
      notes: customer.notes || ''
    });
    setIsCustomerModalOpen(true);
  };

  const onSubmitCustomer = async (data: CustomerFormData) => {
    try {
      const yearToUse = data.dobYear || '1900';
      const parsedDob = (data.dobMonth && data.dobDay) 
        ? `${yearToUse}-${data.dobMonth}-${data.dobDay}` 
        : null;

      if (!customerToEdit) {
        // Check for existing customer to prevent duplicates
        let existingCusts: any[] = [];
        if (data.phone?.trim()) {
           const { data: pData } = await supabase.from('customers').select('id, name').eq('phone', data.phone.trim()).eq('is_deleted', false);
           existingCusts = pData || [];
        }
        if (existingCusts.length === 0 && data.name?.trim()) {
           const { data: nData } = await supabase.from('customers').select('id, name').ilike('name', data.name.trim()).eq('is_deleted', false);
           existingCusts = nData || [];
        }

        if (existingCusts.length > 0) {
          if (!window.confirm(`⚠️ Customer "${existingCusts[0].name}" already exists in the system!\n\nIf this is the same person, please click CANCEL and use the "Record Visit" button on their existing profile.\n\nAre you absolutely sure you want to create a duplicate profile?`)) {
            return;
          }
        }

        if (customerServices.some(s => s.serviceId) && !customerStaffId && customerStaffIds.length === 0) {
          toast.error("Please select a staff member for the service.");
          return;
        }
      }

      let serviceTotal = 0;
      const parsedServices = customerServices.map(cs => {
        const s = services.find(x => x.id.toString() === cs.serviceId.toString());
        if (s) {
          const activePrice = cs.customPrice !== undefined && (cs.customPrice as any) !== '' ? Number(cs.customPrice) : Number(s.price);
          serviceTotal += activePrice;
          return s.service_name;
        }
        return '';
      }).filter(Boolean);

      let productTotal = 0;
      const parsedProducts = customerProducts.map(cp => {
        const p = products.find(x => x.id.toString() === cp.productId.toString());
        if (p) {
          productTotal += Number(p.selling_price || p.sellingPrice || 0) * cp.quantity;
          return p.name;
        }
        return '';
      }).filter(Boolean);

      const originalTotal = serviceTotal + productTotal;
      const finalAmt = addFinalAmount !== '' ? Number(addFinalAmount) : originalTotal;
      const discountAmt = Math.max(0, originalTotal - finalAmt);
      const grandTotal = finalAmt;

      const parsedData: any = {
        name: data.name,
        phone: data.phone,
        dob: parsedDob,
        services_taken: parsedServices,
        products_bought: parsedProducts,
        payment_due: data.payment_due ? Number(data.payment_due) : 0,
        notes: data.notes || null
      };
      
      if (!customerToEdit) {
        parsedData.amountPaid = grandTotal;
      }
      
      if (customerStaffIds.length > 0) {
        parsedData.staff_served = customerStaffIds.map(id => staff.find(s => s.id.toString() === id.toString())?.name || '').filter(Boolean);
      } else if (customerStaffId) {
        parsedData.staff_served = [staff.find(s => s.id.toString() === customerStaffId.toString())?.name || ''];
      }

      if (customerToEdit) {
        await customerService.updateCustomer(customerToEdit.id, parsedData);
        toast.success('Customer updated successfully');
      } else {
        const newCust = await customerService.addCustomer(parsedData);
        
        // --- Create Visit & Commission automatically ---
        const { data: visitData, error: visitErr } = await supabase.from('customer_visits').insert([{
          customer_id: newCust.id,
          service_total: serviceTotal,
          product_total: productTotal,
          original_total: originalTotal,
          discount_amount: discountAmt,
          grand_total: grandTotal,
          staff_id: customerStaffIds.length > 0 ? customerStaffIds[0] : (customerStaffId || null),
          staff_ids: customerStaffIds.length > 0 ? customerStaffIds : (customerStaffId ? [customerStaffId] : []),
          payment_method: addPaymentMethod
        }]).select().single();

        if (visitErr) throw visitErr;

        const vServicesData = customerServices.map(cs => {
          const s = services.find(x => x.id.toString() === cs.serviceId.toString())!;
          return { service_id: s.id, service_name: s.service_name, price: cs.customPrice !== undefined ? Number(cs.customPrice) : Number(s.price) };
        });

        if (vServicesData.length > 0) {
          await supabase.from('visit_services').insert(
            vServicesData.map(vs => ({ visit_id: visitData.id, ...vs }))
          );
        }

        const vProductsData = customerProducts.map(cp => {
          const p = products.find(x => x.id.toString() === cp.productId.toString())!;
          return { product_id: p.id, product_name: p.name, quantity: cp.quantity, price: Number(p.selling_price || p.sellingPrice || 0) * cp.quantity };
        });

        if (vProductsData.length > 0) {
          await supabase.from('visit_products').insert(
            vProductsData.map(vp => ({ visit_id: visitData.id, ...vp }))
          );
          for (const vp of vProductsData) {
            const { data: dbProd } = await supabase.from('products').select('*').eq('id', vp.product_id).single();
            const p = dbProd || products.find(x => x.id.toString() === vp.product_id.toString());
            if (p) {
              const currentStock = Number(p.current_stock ?? p.currentStock ?? 0);
              const currentSold = Number(p.sold_quantity ?? p.soldQuantity ?? 0);
              const currentConsumed = Number(p.salon_consumption ?? p.salonConsumption ?? 0);
              const currentPurchased = Number(p.purchased_quantity ?? p.purchasedQuantity ?? 0);

              const newStock = Math.max(0, currentStock - vp.quantity);
              const newSold = currentSold + vp.quantity;
              const newPurchased = Math.max(currentPurchased, newStock + newSold + currentConsumed);

              await supabase.from('products').update({
                current_stock: newStock,
                sold_quantity: newSold,
                purchased_quantity: newPurchased
              }).eq('id', p.id);
            }
          }
        }

        const effectiveStaffIds = customerStaffIds.length > 0 ? customerStaffIds : (customerStaffId ? [customerStaffId] : []);
        if (effectiveStaffIds.length > 0 && serviceTotal > 0) {
          const amountPerStaff = serviceTotal / effectiveStaffIds.length;
          const commissionInserts = effectiveStaffIds.map(staffId => {
            const sm = staff.find(s => s.id.toString() === staffId.toString());
            const cRate = sm ? Number(sm.commission_rate || 10) : 10;
            return {
              staff_id: staffId,
              visit_id: visitData.id,
              service_amount: amountPerStaff,
              commission_amount: amountPerStaff * (cRate / 100)
            };
          });
          await supabase.from('staff_commissions').insert(commissionInserts);
        }

        toast.success('Customer added and visit recorded successfully!');
      }
      setIsCustomerModalOpen(false);
      loadData();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save customer');
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this customer? This action cannot be undone.')) return;
    try {
      await customerService.deleteCustomer(id);
      toast.success('Customer deleted successfully');
      loadData();
    } catch (err: any) {
      toast.error('Failed to delete customer');
    }
  };

  const openRecordVisit = (customer: Customer) => {
    setVisitCustomer(customer);
    setVisitToEdit(null);
    setVisitServices([{ serviceId: '' }]);
    setVisitProducts([]);
    setVisitStaffId('');
    setVisitStaffIds([]);
    setVisitFinalAmount('');
    setVisitPaymentMethod('Cash');
    setIsRecordVisitOpen(true);
  };

  const openEditFullVisit = (visit: any) => {
    setVisitCustomer(selectedCustomer || null);
    setVisitToEdit(visit);
    
    const vServices = (visit.visit_services || []).map((vs: any) => ({
      serviceId: services.find((s: any) => s.service_name === vs.service_name)?.id?.toString() || '',
      customPrice: vs.price
    })).filter((vs: any) => vs.serviceId);
    setVisitServices(vServices.length > 0 ? vServices : [{ serviceId: '' }]);
    
    const vProducts = (visit.visit_products || []).map((vp: any) => ({
      productId: products.find((p: any) => p.name === vp.product_name)?.id?.toString() || '',
      quantity: vp.quantity || 1
    })).filter((vp: any) => vp.productId);
    setVisitProducts(vProducts);
    
    setVisitStaffId(visit.staff_id?.toString() || '');
    setVisitStaffIds(visit.staff_ids || (visit.staff_id ? [visit.staff_id.toString()] : []));
    setVisitFinalAmount(visit.grand_total?.toString() || '');
    setVisitPaymentMethod(visit.payment_method || 'Cash');
    
    setIsRecordVisitOpen(true);
  };

  const handleRecordVisit = async () => {
    if (!visitCustomer) return;
    const filledServices = visitServices.filter(vs => vs.serviceId);
    const filledProducts = visitProducts.filter(vp => vp.productId);
    if (filledServices.length === 0 && filledProducts.length === 0) {
      toast.error('Please select at least one service or product.');
      return;
    }
    if (visitStaffIds.length === 0) {
      toast.error('Please select a staff member');
      return;
    }
    setIsSubmittingVisit(true);
    try {
      let serviceTotal = 0;
      const parsedServiceNames = filledServices.map(vs => {
        const s = services.find(x => x.id.toString() === vs.serviceId.toString());
        if (s) { 
          const activePrice = vs.customPrice !== undefined && (vs.customPrice as any) !== '' ? Number(vs.customPrice) : Number(s.price);
          serviceTotal += activePrice; 
          return s.service_name; 
        }
        return '';
      }).filter(Boolean);

      let productTotal = 0;
      const parsedProductNames = filledProducts.map(vp => {
        const p = products.find(x => x.id.toString() === vp.productId.toString());
        if (p) { productTotal += Number(p.selling_price || 0) * vp.quantity; return p.name; }
        return '';
      }).filter(Boolean);

      const originalTotal = serviceTotal + productTotal;
      const finalAmt = visitFinalAmount !== '' ? Number(visitFinalAmount) : originalTotal;
      const discountAmt = Math.max(0, originalTotal - finalAmt);
      const grandTotal = finalAmt;

      let currentVisitId = '';

      if (visitToEdit) {
        currentVisitId = visitToEdit.id;
        // Revert old product stock
        const { data: oldVp } = await supabase.from('visit_products').select('product_id, quantity').eq('visit_id', currentVisitId);
        if (oldVp) {
          for (const vp of oldVp) {
            const { data: p } = await supabase.from('products').select('*').eq('id', vp.product_id).single();
            if (p) {
              const currentStock = Number(p.current_stock ?? 0);
              const currentSold = Number(p.sold_quantity ?? 0);
              const currentConsumed = Number(p.salon_consumption ?? 0);
              const currentPurchased = Number(p.purchased_quantity ?? 0);

              const restoredStock = currentStock + Number(vp.quantity);
              const restoredSold = Math.max(0, currentSold - Number(vp.quantity));
              const restoredPurchased = Math.max(currentPurchased, restoredStock + restoredSold + currentConsumed);

              await supabase.from('products').update({
                current_stock: restoredStock,
                sold_quantity: restoredSold,
                purchased_quantity: restoredPurchased
              }).eq('id', vp.product_id);
            }
          }
        }
        
        // Delete old relations
        await supabase.from('visit_services').delete().eq('visit_id', currentVisitId);
        await supabase.from('visit_products').delete().eq('visit_id', currentVisitId);
        await supabase.from('staff_commissions').delete().eq('visit_id', currentVisitId);
        
        // Update visit record
        const { error: visitErr } = await supabase.from('customer_visits').update({
          service_total: serviceTotal,
          product_total: productTotal,
          original_total: originalTotal,
          discount_amount: discountAmt,
          grand_total: grandTotal,
          staff_id: visitStaffIds.length > 0 ? visitStaffIds[0] : null,
          staff_ids: visitStaffIds,
          payment_method: visitPaymentMethod
        }).eq('id', currentVisitId);
        if (visitErr) throw visitErr;
        
      } else {
        // 1. Insert the visit
        const { data: visitData, error: visitErr } = await supabase
          .from('customer_visits')
          .insert([{
            customer_id: visitCustomer.id,
            visit_date: new Date().toISOString(),
            service_total: serviceTotal,
            product_total: productTotal,
            original_total: originalTotal,
            discount_amount: discountAmt,
            grand_total: grandTotal,
            staff_id: visitStaffIds.length > 0 ? visitStaffIds[0] : null,
            staff_ids: visitStaffIds,
            payment_method: visitPaymentMethod
          }])
          .select()
          .single();
        if (visitErr) throw visitErr;
        currentVisitId = visitData.id;
      }

      // 2. Insert visit_services
      const vServicesData = filledServices.map(vs => {
        const s = services.find(x => x.id.toString() === vs.serviceId.toString())!;
        return { visit_id: currentVisitId, service_id: s.id, service_name: s.service_name, price: vs.customPrice !== undefined ? Number(vs.customPrice) : Number(s.price) };
      });
      if (vServicesData.length > 0) {
        const { error: vsErr } = await supabase.from('visit_services').insert(vServicesData);
        if (vsErr) throw vsErr;
      }

      // 3. Insert visit_products & update stock
      if (filledProducts.length > 0) {
        const vProductsData = filledProducts.map(vp => {
          const p = products.find(x => x.id.toString() === vp.productId.toString())!;
          return { visit_id: currentVisitId, product_id: p.id, product_name: p.name, quantity: vp.quantity, price: Number(p.selling_price || p.sellingPrice || 0) * vp.quantity };
        });
        const { error: vpErr } = await supabase.from('visit_products').insert(vProductsData);
        if (vpErr) throw vpErr;

        for (const vp of vProductsData) {
          const { data: p } = await supabase.from('products').select('*').eq('id', vp.product_id).single();
          if (p) {
            const currentStock = Number(p.current_stock ?? 0);
            const currentSold = Number(p.sold_quantity ?? 0);
            const currentConsumed = Number(p.salon_consumption ?? 0);
            const currentPurchased = Number(p.purchased_quantity ?? 0);

            const newStock = Math.max(0, currentStock - vp.quantity);
            const newSold = currentSold + vp.quantity;
            const newPurchased = Math.max(currentPurchased, newStock + newSold + currentConsumed);

            await supabase.from('products').update({
              current_stock: newStock,
              sold_quantity: newSold,
              purchased_quantity: newPurchased
            }).eq('id', p.id);
          }
        }
      }

      // 4. Insert commission
      if (visitStaffIds.length > 0 && serviceTotal > 0) {
        const amountPerStaff = serviceTotal / visitStaffIds.length;
        const commissionInserts = visitStaffIds.map(staffId => {
          const sm = staff.find(s => s.id.toString() === staffId.toString());
          const cRate = sm ? Number(sm.commission_rate || 10) : 10;
          return {
            staff_id: staffId,
            visit_id: currentVisitId,
            service_amount: amountPerStaff,
            commission_amount: amountPerStaff * (cRate / 100)
          };
        });
        await supabase.from('staff_commissions').insert(commissionInserts);
      }

      // 5. Update customer aggregate: amount_paid, services_taken, staff_served, products_bought
      const difference = visitToEdit ? (grandTotal - Number(visitToEdit.grand_total)) : grandTotal;
      const updatedAmountPaid = Number(visitCustomer.amountPaid || 0) + difference;
      const existingServices = visitCustomer.services_taken || [];
      const newServicesList = Array.from(new Set([...existingServices, ...parsedServiceNames]));
      const existingProducts = visitCustomer.products_bought || [];
      const newProductsList = Array.from(new Set([...existingProducts, ...parsedProductNames]));
      const existingStaff = visitCustomer.staff_served || [];
      const newStaffNames = visitStaffIds.map(id => staff.find(s => s.id.toString() === id.toString())?.name || '').filter(Boolean);
      const newStaffList = Array.from(new Set([...existingStaff, ...newStaffNames]));

      await supabase.from('customers').update({
        amount_paid: updatedAmountPaid,
        services_taken: newServicesList,
        products_bought: newProductsList,
        staff_served: newStaffList,
        updated_at: new Date().toISOString()
      }).eq('id', visitCustomer.id);

      // Force history refresh if modal is open
      if (selectedCustomerForHistory) {
        const [{ data: historyData }] = await Promise.all([
          supabase.from('customer_visits').select('*, visit_services(*), visit_products(*)').eq('customer_id', selectedCustomerForHistory).eq('is_deleted', false).order('visit_date', { ascending: false })
        ]);
        setSelectedHistory(historyData || []);
      }

      toast.success(`Visit ${visitToEdit ? 'updated' : 'recorded'} for ${visitCustomer.name}! ₹${grandTotal.toLocaleString()}`);
      setIsRecordVisitOpen(false);
      loadData();
    } catch (err: any) {
      toast.error(err.message || 'Failed to record visit');
    } finally {
      setIsSubmittingVisit(false);
    }
  };

  // Derived Data (no longer filtered locally)
  // Fall back to allCustomersForHealth so health-card history buttons work
  // even when the customer is not on the current paginated page
  const selectedCustomer =
    customers.find(c => c.id === selectedCustomerForHistory) ||
    allCustomersForHealth.find(c => c.id === selectedCustomerForHistory);

  // The 'amount_paid' field on customer table aggregates this on save.
  // If amountPaid is not set or 0, fallback to calculating directly from visits loaded in memory
  const getCustomerTotalSpend = (customer: Customer) => {
    if (customer.amountPaid && Number(customer.amountPaid) > 0) {
      return Number(customer.amountPaid);
    }
    const custVisits = allVisitsForChurn.filter(v => String(v.customer_id) === String(customer.id));
    if (custVisits.length > 0) {
      return custVisits.reduce((sum, v) => sum + Number(v.grand_total || 0), 0);
    }
    return 0;
  };
  
  // Similarly, visit count isn't readily available without an RPC. 
  // For now we omit or leave as 'History' button. Let's omit the generic visit count in list for performance.

  const processedCustomers = useMemo(() => {
    // If a client-side filter is applied (churn, time, payment due, or sorting by spend), 
    // use the full list of customers (allCustomersForHealth) instead of the paginated 
    // page of 10, otherwise the filter will just return 0 items.
    const sourceList = (churnFilter !== 'all' || filterTime !== 'all' || showPaymentDue || sortBy === 'spend') 
      ? allCustomersForHealth 
      : customers;
      
    let result = [...sourceList];
    
    if (showPaymentDue) {
      result = result.filter(c => c.payment_due && c.payment_due > 0);
    }
    
    if (filterTime !== 'all') {
      result = result.filter(c => {
        if (!c.createdAt) return false;
        const date = new Date(c.createdAt);
        if (filterTime === 'today') return isToday(date);
        if (filterTime === 'week') return isThisWeek(date, { weekStartsOn: 1 });
        if (filterTime === 'month') return isThisMonth(date);
        if (filterTime === 'monthYear' && filterMonthYear !== 'all') {
          const [y, m] = filterMonthYear.split('-').map(Number);
          return date.getFullYear() === y && date.getMonth() + 1 === m;
        }
        return true;
      });
    }

    // Churn filter
    if (churnFilter !== 'all') {
      result = result.filter(c => {
        const { status } = computeChurnStatus(c.id, allVisitsForChurn);
        return status === churnFilter;
      });
    }
    
    result.sort((a, b) => {
      if (sortBy === 'spend') {
        return getCustomerTotalSpend(b) - getCustomerTotalSpend(a);
      } else if (sortBy === 'alphabet') {
        return a.name.localeCompare(b.name);
      } else {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      }
    });
    
    return result;
  }, [customers, filterTime, filterMonthYear, sortBy, showPaymentDue, churnFilter, allCustomersForHealth, allVisitsForChurn]);

  const groupedCustomers = useMemo((): Record<string, any[]> => {
    // Deduplicate by customer ID (since customer_timeline view might return multiple events per customer)
    const uniqueCustomersMap = new Map();
    for (const c of processedCustomers) {
      if (!uniqueCustomersMap.has(c.id)) {
        uniqueCustomersMap.set(c.id, c);
      }
    }
    const uniqueProcessedCustomers = Array.from(uniqueCustomersMap.values());

    if (sortBy === 'spend') {
      return { 'Sorted by Spend': uniqueProcessedCustomers };
    }
    if (sortBy === 'alphabet') {
      uniqueProcessedCustomers.sort((a, b) => a.name.localeCompare(b.name));
      return uniqueProcessedCustomers.reduce((acc, c) => {
        const letter = c.name.charAt(0).toUpperCase();
        if (!acc[letter]) acc[letter] = [];
        acc[letter].push(c);
        return acc;
      }, {} as Record<string, Customer[]>);
    }
    
    return uniqueProcessedCustomers.reduce((acc, c) => {
      if (!c.createdAt) {
        if (!acc['Unknown Date']) acc['Unknown Date'] = [];
        acc['Unknown Date'].push(c);
        return acc;
      }
      const date = new Date(c.createdAt);
      let groupKey = format(date, 'MMMM yyyy');
      if (isToday(date)) groupKey = `Today (${format(date, 'EEEE')})`;
      else if (isYesterday(date)) groupKey = `Yesterday (${format(date, 'EEEE')})`;
      else if (isThisWeek(date, { weekStartsOn: 1 })) groupKey = `This Week (${format(date, 'EEEE, dd MMM')})`;
      else groupKey = format(date, 'EEEE, dd MMM yyyy');
      
      if (!acc[groupKey]) acc[groupKey] = [];
      acc[groupKey].push(c);
      return acc;
    }, {} as Record<string, Customer[]>);
  }, [processedCustomers, sortBy]);

  // ── Customer Health Section data ──────────────────────────────────────────
  const healthGroups = useMemo(() => {
    const active: Customer[] = [];
    const atRisk: Customer[] = [];
    const churned: Customer[] = [];
    for (const c of allCustomersForHealth) {
      const { status } = computeChurnStatus(c.id, allVisitsForChurn);
      if (status === 'Active') active.push(c);
      else if (status === 'AtRisk') atRisk.push(c);
      else if (status === 'Churned') churned.push(c);
    }
    return { active, atRisk, churned };
  }, [allCustomersForHealth, allVisitsForChurn]);


  // ── Helper: generate month options from Jan 2026 → 18 months ahead ─────────
  const getMonthOptions = () => {
    const options: { value: string; label: string }[] = [{ value: 'all', label: 'All Time' }];
    const start = new Date(2026, 0, 1); // Jan 2026
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth() + 18, 1); // 18 months ahead
    let cur = new Date(start);
    while (cur <= end) {
      options.push({
        value: format(cur, 'yyyy-MM'),
        label: format(cur, 'MMMM yyyy'),
      });
      cur.setMonth(cur.getMonth() + 1);
    }
    return options;
  };

  // ── Shared data fetcher for both export formats ──────────────────────────
  const fetchExportData = async () => {
    let query = supabase
      .from('customer_visits')
      .select(`
        id,
        visit_date,
        grand_total,
        service_total,
        product_total,
        payment_method,
        customer:customer_id (name, phone),
        visit_services(service_name, price),
        visit_products(product_name, quantity, price)
      `)
      .eq('is_deleted', false)
      .order('visit_date', { ascending: true });

    if (invoiceMonth !== 'all') {
      const [y, m] = invoiceMonth.split('-').map(Number);
      query = query
        .gte('visit_date', new Date(y, m - 1, 1).toISOString())
        .lt('visit_date', new Date(y, m, 1).toISOString());
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  };

  const getExportFileSuffix = () =>
    invoiceMonth !== 'all'
      ? format(new Date(invoiceMonth + '-01'), 'MMMM_yyyy')
      : format(new Date(), 'yyyy-MM-dd');

  // ── Export as Excel (.xlsx) ───────────────────────────────────────────────
  const handleExportExcel = async () => {
    setIsExporting(true);
    setShowExportMenu(false);
    try {
      const data = await fetchExportData();
      if (data.length === 0) { toast.error('No invoices found for the selected period'); return; }

      // Build flat rows — one row per visit, no merging
      const rows = data.map((visit: any) => {
        const grandTotal = Number(visit.grand_total || 0);
        const { cgst, sgst } = calculateGST(grandTotal);
        return {
          'Customer Name':  visit.customer?.name  || 'Unknown',
          'Phone':          visit.customer?.phone  || '-',
          'Date':           visit.visit_date ? format(new Date(visit.visit_date), 'dd MMM yyyy') : '-',
          'Services':       visit.visit_services?.map((s: any) => s.service_name).join(' | ') || '-',
          'Products':       visit.visit_products?.map((p: any) => `${p.product_name} (x${p.quantity || 1})`).join(' | ') || '-',
          'Service Total':  Number(visit.service_total || 0),
          'Product Total':  Number(visit.product_total || 0),
          'Grand Total':    grandTotal,
          'CGST':           cgst,
          'SGST':           sgst,
          'Payment Method': visit.payment_method || '-',
        };
      });

      // Summary row
      const sumTotal = rows.reduce((s, r) => s + r['Grand Total'], 0);
      const sumCgst  = rows.reduce((s, r) => s + r['CGST'], 0);
      const sumSgst  = rows.reduce((s, r) => s + r['SGST'], 0);
      rows.push({
        'Customer Name':  'SUMMARY TOTALS',
        'Phone':          '',
        'Date':           '',
        'Services':       '',
        'Products':       '',
        'Service Total':  0,
        'Product Total':  0,
        'Grand Total':    sumTotal,
        'CGST':           sumCgst,
        'SGST':           sumSgst,
        'Payment Method': '',
      });

      // @ts-ignore
      const { utils, writeFile } = await import('xlsx');
      const ws = utils.json_to_sheet(rows);
      const wb = utils.book_new();
      utils.book_append_sheet(wb, ws, 'Invoices');
      writeFile(wb, `Invoices_${getExportFileSuffix()}.xlsx`);
      toast.success('Excel exported successfully!');
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Excel export failed');
    } finally {
      setIsExporting(false);
    }
  };

  // ── Export Combined Invoices PDF (Every Invoice Page-Wise + Summary) ──────
  const handleExportCombinedPDF = async () => {
    setIsExporting(true);
    setShowExportMenu(false);
    const toastId = toast.loading('Generating complete combined sales invoices PDF...');
    try {
      const data = await fetchExportData();
      if (data.length === 0) {
        toast.error('No invoices found for the selected period', { id: toastId });
        return;
      }
      const processed = processInvoices(data);
      const summ = calculateReportSummary(processed);
      const period = invoiceMonth !== 'all'
        ? format(new Date(invoiceMonth + '-01'), 'MMMM yyyy')
        : 'All Time';
      await generateAllInvoicesCombinedPDF({
        invoices: processed,
        summary: summ,
        periodLabel: period
      });
      toast.success('Combined Sales Invoices PDF generated!', { id: toastId });
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Combined PDF generation failed', { id: toastId });
    } finally {
      setIsExporting(false);
    }
  };

  // ── Export as PDF (flat rows, no merged cells) ────────────────────────────
  const handleExportPDF = async () => {
    setIsExporting(true);
    setShowExportMenu(false);
    try {
      const data = await fetchExportData();
      if (data.length === 0) { toast.error('No invoices found for the selected period'); return; }

      const { jsPDF } = await import('jspdf');
      const autoTable = (await import('jspdf-autotable')).default;

      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

      const periodLabel = invoiceMonth !== 'all'
        ? format(new Date(invoiceMonth + '-01'), 'MMMM yyyy')
        : 'All Time';

      // ── Page header ──
      doc.setFontSize(16);
      doc.setTextColor(30, 30, 30);
      doc.text('TEN11 Salon — Invoice Report', 14, 14);
      doc.setFontSize(9);
      doc.setTextColor(100, 100, 100);
      doc.text(`Period: ${periodLabel}`, 14, 21);
      doc.text(`Generated: ${format(new Date(), 'dd MMM yyyy, hh:mm a')}`, 14, 26);

      // ── Table — one flat row per visit, zero merging ──
      let sumTotal = 0;
      let sumCgst  = 0;
      let sumSgst  = 0;

      const tableRows = data.map((visit: any) => {
        const grandTotal = Number(visit.grand_total || 0);
        const { cgst, sgst } = calculateGST(grandTotal);
        sumTotal += grandTotal;
        sumCgst  += cgst;
        sumSgst  += sgst;

        return [
          visit.customer?.name  || 'Unknown',
          visit.customer?.phone || '-',
          visit.visit_date ? format(new Date(visit.visit_date), 'dd MMM yyyy') : '-',
          visit.visit_services?.map((s: any) => s.service_name).join(', ') || '-',
          visit.visit_products?.map((p: any) => `${p.product_name}(x${p.quantity || 1})`).join(', ') || '-',
          `Rs.${Number(visit.service_total || 0).toFixed(2)}`,
          `Rs.${Number(visit.product_total || 0).toFixed(2)}`,
          `Rs.${grandTotal.toFixed(2)}`,
          `Rs.${cgst.toFixed(2)}`,
          `Rs.${sgst.toFixed(2)}`,
          visit.payment_method || '-',
        ];
      });

      autoTable(doc, {
        startY: 31,
        margin: { left: 8, right: 8 },
        head: [[
          'Customer', 'Phone', 'Date',
          'Services', 'Products',
          'Svc Total (Rs.)', 'Prd Total (Rs.)', 'Grand Total (Rs.)',
          'CGST (Rs.)', 'SGST (Rs.)', 'Payment'
        ]],
        body: tableRows,
        styles:          { fontSize: 7, cellPadding: 1.8, overflow: 'linebreak' },
        headStyles:      { fillColor: [20, 20, 20], textColor: 255, fontStyle: 'bold', fontSize: 6.5 },
        alternateRowStyles: { fillColor: [247, 247, 247] },
        columnStyles: {
          0: { cellWidth: 28 },   // Customer
          1: { cellWidth: 24 },   // Phone
          2: { cellWidth: 22 },   // Date
          3: { cellWidth: 50 },   // Services
          4: { cellWidth: 38 },   // Products
          5: { cellWidth: 22, halign: 'right' },  // Svc Total
          6: { cellWidth: 22, halign: 'right' },  // Prd Total
          7: { cellWidth: 25, halign: 'right' },  // Grand Total
          8: { cellWidth: 20, halign: 'right' },  // CGST
          9: { cellWidth: 20, halign: 'right' },  // SGST
          10: { cellWidth: 16 },  // Payment
        },
        // No rowSpan / colSpan — every cell is independent
        didDrawPage: (hookData: any) => {
          // Page number footer
          const pageCount = doc.getNumberOfPages();
          doc.setFontSize(7);
          doc.setTextColor(160);
          doc.text(
            `Page ${hookData.pageNumber} of ${pageCount}`,
            doc.internal.pageSize.getWidth() - 30,
            doc.internal.pageSize.getHeight() - 8
          );
        },
      });

      // ── Summary line below table ──
      const finalY = (doc as any).lastAutoTable.finalY + 6;
      doc.setFontSize(9);
      doc.setTextColor(30, 30, 30);
      doc.text(
        `Total Records: ${data.length}   |   Grand Total: Rs.${sumTotal.toFixed(2)}   |   CGST: Rs.${sumCgst.toFixed(2)}   |   SGST: Rs.${sumSgst.toFixed(2)}`,
        8,
        finalY
      );

      doc.save(`Invoices_${getExportFileSuffix()}.pdf`);
      toast.success('PDF exported successfully!');
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'PDF export failed');
    } finally {
      setIsExporting(false);
    }
  };

  // ── Close export dropdown on outside click ────────────────────────────────
  useEffect(() => {
    if (!showExportMenu) return;
    const handleOutsideClick = () => setShowExportMenu(false);
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, [showExportMenu]);

  return (
    <div className="space-y-8 relative max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-4xl font-light tracking-tight text-white">Customers</h2>
          <p className="text-white/50 mt-2 font-light tracking-wide">Manage your client relationships and view their history.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {/* Invoice month picker + export button */}
          <div className="flex items-center gap-2">
            <div className="glass-panel px-3 py-2 flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-white/60" />
              <select
                value={invoiceMonth}
                onChange={(e) => setInvoiceMonth(e.target.value)}
                className="bg-transparent text-sm text-white outline-none border-none appearance-none pr-4 cursor-pointer"
                title="Select month to export"
              >
                {getMonthOptions().map(opt => (
                  <option key={opt.value} value={opt.value} className="bg-[#1a1a1a]">{opt.label}</option>
                ))}
              </select>
            </div>
            {/* Export split-button dropdown */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center rounded-lg overflow-hidden border border-white/10">
                {/* Label side */}
                <span className="pl-3 pr-2 py-2 text-sm text-white/70 bg-white/5 border-r border-white/10 flex items-center gap-1.5 select-none">
                  {isExporting
                    ? <div className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-white" />
                    : <Download className="h-3.5 w-3.5" />
                  }
                  <span>Export</span>
                </span>
                {/* Chevron toggle */}
                <button
                  onClick={() => setShowExportMenu(prev => !prev)}
                  disabled={isExporting}
                  className="px-2 py-2 bg-white/5 hover:bg-white/10 text-white/70 hover:text-white transition-colors disabled:opacity-50"
                  title="Choose export format"
                >
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showExportMenu ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {/* Dropdown menu */}
              {showExportMenu && (
                <div className="absolute right-0 mt-1 w-64 glass-panel border border-white/10 rounded-xl shadow-2xl z-50 py-1 overflow-hidden">
                  <button
                    onClick={handleExportCombinedPDF}
                    disabled={isExporting}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#D4AF37] font-bold hover:bg-white/10 transition-colors disabled:opacity-50"
                  >
                    <Printer className="h-4 w-4 text-[#D4AF37] shrink-0" />
                    All Invoices (Combined PDF)
                  </button>
                  <button
                    onClick={handleExportExcel}
                    disabled={isExporting}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-white/80 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-50"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-400 shrink-0" />
                    Export as Excel (Register)
                  </button>
                  <button
                    onClick={handleExportPDF}
                    disabled={isExporting}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-white/80 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-50"
                  >
                    <FileText className="h-4 w-4 text-rose-400 shrink-0" />
                    Summary List (PDF)
                  </button>
                </div>
              )}
            </div>
          </div>
          <button 
            onClick={openAddModal}
            className="btn-primary"
          >
            <Plus className="mr-2 h-4 w-4" />
            Add Customer
          </button>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-card p-6">
          <div className="flex items-center">
            <div className="flex-shrink-0 bg-black/40/5 p-3 rounded-2xl border border-white/20">
              <Users className="h-6 w-6 text-white" />
            </div>
            <div className="ml-5 w-0 flex-1">
              <dl>
                <dt className="text-xs font-bold tracking-[0.1em] text-white/60 uppercase">Total Customers</dt>
                <dd className="font-light text-white mt-1 break-all tracking-tighter" style={{ fontSize: 'clamp(1.5rem, 4vw, 1.875rem)', lineHeight: '1.2' }}>{stats.totalCustomers}</dd>
              </dl>
            </div>
          </div>
        </div>
        <div className="glass-card p-6">
          <div className="flex items-center">
            <div className="flex-shrink-0 bg-black/40/5 p-3 rounded-2xl border border-white/20">
              <UserPlus className="h-6 w-6 text-white" />
            </div>
            <div className="ml-5 w-0 flex-1">
              <dl>
                <dt className="text-xs font-bold tracking-[0.1em] text-white/60 uppercase">New This Month</dt>
                <dd className="font-light text-white mt-1 break-all tracking-tighter" style={{ fontSize: 'clamp(1.5rem, 4vw, 1.875rem)', lineHeight: '1.2' }}>{stats.newThisMonth}</dd>
              </dl>
            </div>
          </div>
        </div>
        <div className="glass-card p-6 relative group">
          <button 
            onClick={() => setShowRevenue(!showRevenue)}
            className="absolute top-4 right-4 text-white/30 hover:text-white/60 transition-colors"
            title={showRevenue ? "Hide Revenue" : "Show Revenue"}
          >
            {showRevenue ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
          <div className="flex items-center">
            <div className="flex-shrink-0 bg-black/40/5 p-3 rounded-2xl border border-white/20">
              <IndianRupee className="h-6 w-6 text-white" />
            </div>
            <div className="ml-5 w-0 flex-1">
              <dl>
                <dt className="text-xs font-bold tracking-[0.1em] text-white/60 uppercase">Lifetime Revenue</dt>
                <dd className="font-light text-white mt-1 break-all tracking-tighter" style={{ fontSize: 'clamp(1.5rem, 4vw, 1.875rem)', lineHeight: '1.2' }}>
                  {showRevenue ? `₹${stats.totalRevenue.toLocaleString()}` : '₹**,**,***'}
                </dd>
              </dl>
            </div>
          </div>
        </div>
        <div className="glass-card p-6">
          <div className="flex items-center">
            <div className="flex-shrink-0 bg-black/40/5 p-3 rounded-2xl border border-white/20">
              <TrendingUp className="h-6 w-6 text-white" />
            </div>
            <div className="ml-5 w-0 flex-1">
              <dl>
                <dt className="text-xs font-bold tracking-[0.1em] text-white/60 uppercase">Average Spend</dt>
                <dd className="font-light text-white mt-1 break-all tracking-tighter" style={{ fontSize: 'clamp(1.5rem, 4vw, 1.875rem)', lineHeight: '1.2' }}>₹{Math.round(stats.avgSpend).toLocaleString()}</dd>
              </dl>
            </div>
          </div>
        </div>
      </div>

      {/* ── Customer Health Dashboard ── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-light tracking-tight text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            Customer Health
          </h3>
          <div className="flex items-center gap-4">
            {showCustomerHealth && (
              <span className="text-xs text-white/40 tracking-widest uppercase hidden sm:inline-block">Slide to explore each segment</span>
            )}
            <button 
              onClick={() => setShowCustomerHealth(!showCustomerHealth)}
              className="p-1.5 text-white/40 hover:text-white/80 hover:bg-white/10 rounded-lg transition-colors flex items-center gap-2"
              title={showCustomerHealth ? "Hide Customer Health" : "Show Customer Health"}
            >
              {showCustomerHealth ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {showCustomerHealth && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* ── Active ── */}
          <div className="glass-card overflow-hidden flex flex-col" style={{ maxHeight: '420px' }}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-emerald-500/5 shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-sm font-semibold text-emerald-400 uppercase tracking-wider">Active</span>
              </div>
              <span className="text-xs font-bold text-emerald-400/70 bg-emerald-400/10 border border-emerald-400/20 px-2.5 py-1 rounded-full">
                {healthGroups.active.length}
              </span>
            </div>
            {isLoading ? (
              <div className="flex-1 flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-emerald-400" />
              </div>
            ) : healthGroups.active.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-8 text-white/30 text-sm">No active customers</div>
            ) : (
              <div className="overflow-y-auto custom-scrollbar flex-1">
                {healthGroups.active.map((c) => (
                  <HealthCustomerCard
                    key={c.id}
                    customer={c}
                    status="Active"
                    allVisits={allVisitsForChurn}
                    onRecordVisit={openRecordVisit}
                    onViewHistory={(id) => setSelectedCustomerForHistory(id)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* ── At Risk ── */}
          <div className="glass-card overflow-hidden flex flex-col" style={{ maxHeight: '420px' }}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-amber-500/5 shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" style={{ boxShadow: '0 0 6px rgba(251,191,36,0.6)' }} />
                <span className="text-sm font-semibold text-amber-400 uppercase tracking-wider">At Risk</span>
              </div>
              <span className="text-xs font-bold text-amber-400/70 bg-amber-400/10 border border-amber-400/20 px-2.5 py-1 rounded-full">
                {healthGroups.atRisk.length}
              </span>
            </div>
            {isLoading ? (
              <div className="flex-1 flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-amber-400" />
              </div>
            ) : healthGroups.atRisk.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-8 text-white/30 text-sm">No at-risk customers</div>
            ) : (
              <div className="overflow-y-auto custom-scrollbar flex-1">
                {healthGroups.atRisk.map((c) => (
                  <HealthCustomerCard
                    key={c.id}
                    customer={c}
                    status="AtRisk"
                    allVisits={allVisitsForChurn}
                    onRecordVisit={openRecordVisit}
                    onViewHistory={(id) => setSelectedCustomerForHistory(id)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* ── Churned ── */}
          <div className="glass-card overflow-hidden flex flex-col" style={{ maxHeight: '420px' }}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-rose-500/5 shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                <span className="text-sm font-semibold text-rose-400 uppercase tracking-wider">Churned</span>
              </div>
              <span className="text-xs font-bold text-rose-400/70 bg-rose-400/10 border border-rose-400/20 px-2.5 py-1 rounded-full">
                {healthGroups.churned.length}
              </span>
            </div>
            {isLoading ? (
              <div className="flex-1 flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-rose-400" />
              </div>
            ) : healthGroups.churned.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-8 text-white/30 text-sm">No churned customers</div>
            ) : (
              <div className="overflow-y-auto custom-scrollbar flex-1">
                {healthGroups.churned.map((c) => (
                  <HealthCustomerCard
                    key={c.id}
                    customer={c}
                    status="Churned"
                    allVisits={allVisitsForChurn}
                    onRecordVisit={openRecordVisit}
                    onViewHistory={(id) => setSelectedCustomerForHistory(id)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
        )}
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row flex-wrap items-center gap-4">
        <div className="flex items-center w-full max-w-md glass-panel px-4 py-3 focus-within:ring-1 focus-within:ring-white/30 transition-all">
          <Search className="h-5 w-5 text-white/40 mr-3" />
          <input
            type="text"
            placeholder="Search by name or phone..."
            className="bg-transparent outline-none w-full text-sm text-white placeholder-white/40"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        
        <div className="flex items-center flex-wrap gap-2">
          {/* Payment Due toggle */}
          <button
            onClick={() => setShowPaymentDue(!showPaymentDue)}
            className={`glass-panel px-3 py-2 flex items-center gap-2 text-sm transition-colors ${showPaymentDue ? 'bg-danger/20 text-danger border-danger/30' : 'text-white/60 hover:text-white'}`}
            title="Filter by payment due"
          >
            <IndianRupee className="w-4 h-4" />
            Due
          </button>

          {/* Status filter pills */}
          <div className="flex items-center gap-1 glass-panel px-2 py-1.5">
            {([
              { value: 'all',     label: 'All',     dot: null },
              { value: 'Active',  label: 'Active',  dot: '#34d399' },
              { value: 'AtRisk',  label: 'At Risk', dot: '#fbbf24' },
              { value: 'Churned', label: 'Churned', dot: '#f87171' },
            ] as const).map(({ value, label, dot }) => (
              <button
                key={value}
                onClick={() => setChurnFilter(value)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  churnFilter === value
                    ? 'bg-white/15 text-white'
                    : 'text-white/40 hover:text-white/70'
                }`}
              >
                {dot && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ background: dot, boxShadow: churnFilter === value ? `0 0 4px ${dot}` : 'none' }}
                  />
                )}
                {label}
              </button>
            ))}
          </div>

          {/* Time filter */}
          <div className="glass-panel px-3 py-2 flex items-center gap-2">
            <Filter className="w-4 h-4 text-white/60" />
            <select
              value={filterTime}
              onChange={(e) => {
                setFilterTime(e.target.value as any);
                // Reset month-year sub-filter when switching away
                if (e.target.value !== 'monthYear') setFilterMonthYear('all');
              }}
              className="bg-transparent text-sm text-white outline-none border-none appearance-none pr-4 cursor-pointer"
            >
              <option value="all" className="bg-[#1a1a1a]">All Time</option>
              <option value="today" className="bg-[#1a1a1a]">Today</option>
              <option value="week" className="bg-[#1a1a1a]">This Week</option>
              <option value="month" className="bg-[#1a1a1a]">This Month</option>
              <option value="monthYear" className="bg-[#1a1a1a]">By Month…</option>
            </select>
          </div>

          {/* Secondary month-year picker — shown only when 'By Month' is selected */}
          {filterTime === 'monthYear' && (
            <div className="glass-panel px-3 py-2 flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-white/60" />
              <select
                value={filterMonthYear}
                onChange={(e) => setFilterMonthYear(e.target.value)}
                className="bg-transparent text-sm text-white outline-none border-none appearance-none pr-4 cursor-pointer"
              >
                {getMonthOptions().map(opt => (
                  <option key={opt.value} value={opt.value} className="bg-[#1a1a1a]">{opt.label}</option>
                ))}
              </select>
            </div>
          )}

          {/* Sort */}
          <div className="glass-panel px-3 py-2 flex items-center gap-2">
            <SortDesc className="w-4 h-4 text-white/60" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-transparent text-sm text-white outline-none border-none appearance-none pr-4 cursor-pointer"
            >
              <option value="recent" className="bg-[#1a1a1a]">Recently Added</option>
              <option value="spend" className="bg-[#1a1a1a]">Highest Spend</option>
              <option value="alphabet" className="bg-[#1a1a1a]">Alphabetical (A–Z)</option>
            </select>
          </div>
        </div>
      </div>



      {/* Table */}
      <div className="glass-card overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-white/50">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white mx-auto mb-4"></div>
            Loading customers...
          </div>
        ) : error ? (
          <div className="p-12 text-center text-danger">
            <p>{error}</p>
            <button onClick={loadData} className="mt-4 text-sm font-semibold underline text-white">Try Again</button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left text-white">
              <thead className="bg-black/40/5 text-white/60 text-xs uppercase font-bold tracking-wider border-b border-white/10">
                <tr>
          <th className="px-6 py-5">Customer</th>
                  <th className="px-6 py-5">Contact</th>
                  <th className="px-6 py-5">Lifetime Spend</th>
                  <th className="px-6 py-5">Status</th>
                  <th className="px-6 py-5">Details</th>
                  <th className="px-6 py-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {processedCustomers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center py-16 text-white/60">
                      <User className="h-10 w-10 mx-auto mb-4 opacity-50" />
                      <p className="text-base font-light tracking-wide text-white">No customers found</p>
                    </td>
                  </tr>
                )}
                
                {Object.entries(groupedCustomers).map(([groupName, groupCustomers]: [string, any[]]) => (
                  <React.Fragment key={groupName}>
                    {/* Group Header */}
                    <tr className="bg-black/60">
                      <td colSpan={5} className="px-6 py-3 text-xs font-bold tracking-widest text-primary uppercase border-y border-white/5">
                        {groupName} <span className="text-white/40 ml-2">({groupCustomers.length})</span>
                      </td>
                    </tr>
                    
                    {/* Customers in this group */}
                    {groupCustomers.map((customer: any) => {
                      const initials = customer.name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase();
                      
                      return (
                        <tr key={customer.eventId || `${customer.id}-${customer.createdAt}`} className="hover:bg-black/40 transition-colors group">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-4">
                              <div className="h-11 w-11 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-primary-foreground font-bold text-sm shrink-0">
                                {initials}
                              </div>
                              <div>
                                <div className="font-medium text-white text-base">{customer.name}</div>
                                {customer.dob && <div className="text-xs text-white/60 mt-1 uppercase tracking-wide">DOB: {format(new Date(customer.dob), 'dd MMM yyyy')}</div>}
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-white/60 font-light">
                            <div className="flex items-center gap-2">
                              {customer.phone}
                              {customer.phone && (
                                <a 
                                  href={`https://wa.me/${customer.phone.replace(/\D/g, '')}?text=${encodeURIComponent('Hello from TEN11!')}`}
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="text-[#25D366] hover:text-[#128C7E] transition-colors bg-[#25D366]/10 p-1.5 rounded-lg"
                                  title="Message on WhatsApp"
                                >
                                  <MessageCircle className="w-4 h-4" />
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className="font-light text-white text-lg">
                              ₹{getCustomerTotalSpend(customer).toLocaleString()}
                            </span>
                          </td>
                          {/* Churn Status Badge */}
                          <td className="px-6 py-4 whitespace-nowrap">
                            {(() => {
                              const { status, daysSince } = computeChurnStatus(customer.id, allVisitsForChurn);
                              const style = getChurnBadgeStyle(status);
                              return (
                                <div className="flex flex-col gap-1">
                                  <span
                                    className="ai-badge"
                                    style={{ background: style.bg, border: `1px solid ${style.border}`, color: style.text }}
                                  >
                                    <span className="ai-badge-dot" style={{ background: style.dot }} />
                                    {style.label}
                                  </span>
                                  {daysSince !== null && (
                                    <span className="text-[10px] text-white/30">
                                      {daysSince === 0 ? 'Today' : `${daysSince}d ago`}
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="px-6 py-4 whitespace-normal min-w-[200px]">
                            {customer.payment_due && customer.payment_due > 0 ? (
                              <div className="text-xs text-danger font-bold mb-1.5 uppercase tracking-wider bg-danger/10 border border-danger/30 inline-block px-2 py-0.5 rounded">
                                ⚠️ Payment Due: ₹{customer.payment_due.toLocaleString()}
                              </div>
                            ) : null}
                            {customer.notes && (
                              <div className="text-xs text-white/50 italic flex items-start gap-1 mt-1">
                                <NotebookPen className="w-3 h-3 mt-0.5 shrink-0 text-white/30" />
                                <span className="line-clamp-1">{customer.notes}</span>
                              </div>
                            )}
                          </td>
                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() => openRecordVisit(customer)}
                                title="Record Visit"
                                className="p-2 text-emerald-400 hover:bg-emerald-400/10 rounded-xl transition-colors"
                              >
                                <ClipboardList className="w-4 h-4" />
                              </button>
                              <button onClick={() => setSelectedCustomerForHistory(customer.id)} className="p-2 text-white hover:bg-black/5 rounded-xl transition-colors">
                                <CalendarIcon className="w-4 h-4" />
                              </button>
                              <button onClick={() => openEditModal(customer)} className="p-2 text-white/60 hover:bg-black/5 hover:text-white rounded-xl transition-colors">
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button 
                                onClick={() => handleDelete(customer.id)} 
                                className="p-2 text-danger hover:bg-danger/10 rounded-xl transition-colors"
                                title="Delete customer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
            
            {/* Pagination Controls */}
            {totalCount > limit && (
              <div className="flex items-center justify-between px-6 py-4 border-t border-white/10 bg-black/40">
                <div className="text-sm text-white/60">
                  Showing <span className="font-medium text-white">{((page - 1) * limit) + 1}</span> to <span className="font-medium text-white">{Math.min(page * limit, totalCount)}</span> of <span className="font-medium text-white">{totalCount}</span> customers
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="p-2 rounded-lg border border-white/10 bg-black/40 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="w-5 h-5 text-white" />
                  </button>
                  <button 
                    onClick={() => setPage(p => p + 1)}
                    disabled={page * limit >= totalCount}
                    className="p-2 rounded-lg border border-white/10 bg-black/40 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight className="w-5 h-5 text-white" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add/Edit Customer Modal (No Billing) */}
      {isCustomerModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel w-full max-w-2xl flex flex-col animate-in zoom-in-95 duration-200 max-h-[90vh]">
            <div className="flex items-center justify-between p-6 border-b border-white/10 bg-black/40 rounded-t-2xl shrink-0">
              <h3 className="text-xl font-light tracking-tight text-white">{customerToEdit ? 'Edit Customer' : 'Add New Customer'}</h3>
              <button onClick={() => setIsCustomerModalOpen(false)} className="p-2 hover:bg-black/5 rounded-full text-white/60 transition-colors">
                <X className="w-5 h-5"/>
              </button>
            </div>
            <form onSubmit={handleSubmit(onSubmitCustomer)} className="flex flex-col flex-1 overflow-hidden min-h-0">
              <div className="p-6 space-y-5 bg-black/60 overflow-y-auto custom-scrollbar flex-1 pb-16">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold tracking-widest text-white/60 uppercase mb-2">Full Name *</label>
                    <input type="text" {...register("name")} className="glass-input w-full px-4 py-3" placeholder="e.g. Jane Doe" />
                    {errors.name && <p className="text-danger text-xs mt-1.5">{errors.name.message}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-bold tracking-widest text-white/60 uppercase mb-2">Phone Number *</label>
                    <input type="tel" {...register("phone")} className="glass-input w-full px-4 py-3" placeholder="e.g. 9876543210" />
                    {errors.phone && <p className="text-danger text-xs mt-1.5">{errors.phone.message}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold tracking-widest text-white/60 uppercase mb-2">Payment Due (₹)</label>
                    <input type="number" {...register("payment_due")} className="glass-input w-full px-4 py-3" placeholder="e.g. 500" />
                    {errors.payment_due && <p className="text-danger text-xs mt-1.5">{errors.payment_due.message}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-bold tracking-widest text-white/60 uppercase mb-2">Date of Birth</label>
                    <div className="grid grid-cols-3 gap-2">
                      <select {...register("dobDay")} className="glass-input w-full px-2.5 py-3 appearance-none cursor-pointer bg-black/40 text-sm">
                        <option value="" className="text-white/60">Day</option>
                        {Array.from({length: 31}, (_, i) => i + 1).map(d => (
                          <option key={d} value={d.toString().padStart(2, '0')} className="text-white">{d}</option>
                        ))}
                      </select>
                      <select {...register("dobMonth")} className="glass-input w-full px-2.5 py-3 appearance-none cursor-pointer bg-black/40 text-sm">
                        <option value="" className="text-white/60">Month</option>
                        {Array.from({length: 12}, (_, i) => i + 1).map(m => (
                          <option key={m} value={m.toString().padStart(2, '0')} className="text-white">
                            {format(new Date(2000, m - 1, 1), 'MMM')}
                          </option>
                        ))}
                      </select>
                      <select {...register("dobYear")} className="glass-input w-full px-2.5 py-3 appearance-none cursor-pointer bg-black/40 text-sm">
                        <option value="" className="text-white/60">Year</option>
                        {Array.from({length: 100}, (_, i) => new Date().getFullYear() - i).map(y => (
                          <option key={y} value={y} className="text-white">{y}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold tracking-widest text-white/60 uppercase mb-2">Personal Note (Optional)</label>
                  <textarea {...register("notes")} rows={2} className="glass-input w-full px-4 py-2.5 text-sm" placeholder="e.g. Likes a specific type of coffee, allergic to some products..." />
                  {errors.notes && <p className="text-danger text-xs mt-1.5">{errors.notes.message}</p>}
                </div>

                {!customerToEdit && (
                  <div>
                    <label className="block text-xs font-bold tracking-widest text-white/60 uppercase mb-2">Staff Members</label>
                    <Select
                      isMulti
                      styles={selectStyles}
                      menuPortalTarget={typeof document !== 'undefined' ? document.body : undefined}
                      menuPosition="fixed"
                      menuPlacement="auto"
                      minMenuHeight={280}
                      maxMenuHeight={380}
                      menuShouldScrollIntoView={false}
                      components={{ Input: CustomSelectInput }}
                      options={staff.map(s => ({ value: s.id.toString(), label: `${s.name} (${s.role})` }))}
                      value={staff.filter(s => customerStaffIds.includes(s.id.toString())).map(s => ({ value: s.id.toString(), label: `${s.name} (${s.role})` }))}
                      onChange={(selected: any) => setCustomerStaffIds(selected.map((item: any) => item.value))}
                      placeholder="Select Staff..."
                      classNamePrefix="react-select"
                    />
                  </div>
                )}
                {!customerToEdit && (
                  <div>
                    <div className="flex justify-between items-center mb-3">
                      <label className="block text-xs font-bold tracking-widest text-white/60 uppercase">Services Taken</label>
                      <button type="button" onClick={() => setCustomerServices([...customerServices, {serviceId: ''}])} className="text-xs font-bold text-white bg-black/5 hover:bg-black/10 border border-white/10 px-3 py-1.5 rounded-lg transition-colors">
                        + Add Service
                      </button>
                    </div>
                    {customerServices.length === 0 ? (
                      <div className="text-sm text-white/60 font-light italic p-5 bg-black/5 rounded-2xl border border-dashed border-white/10 text-center">No services added. Click above to add.</div>
                    ) : (
                      <div className="space-y-3">
                        {customerServices.map((cs, idx) => (
                          <div key={idx} className="flex items-center gap-3">
                            <div className="flex-1 min-w-0">
                              <Select
                                instanceId={`customer-service-${idx}`}
                                styles={selectStyles}
                                menuPortalTarget={typeof document !== 'undefined' ? document.body : undefined}
                                menuPosition="fixed"
                                menuPlacement="auto"
                                minMenuHeight={280}
                                maxMenuHeight={380}
                                menuShouldScrollIntoView={false}
                                components={{ Input: CustomSelectInput }}
                                options={serviceOptions}
                                placeholder="Search & Select Service..."
                                value={serviceOptions.flatMap(g => g.options).find(o => o.value === cs.serviceId) || null}
                                onChange={(selected: any) => {
                                  const newSvcs = [...customerServices];
                                  newSvcs[idx].serviceId = selected ? selected.value : '';
                                  setCustomerServices(newSvcs);
                                }}
                                isClearable
                                classNamePrefix="react-select"
                              />
                            </div>
                            {cs.isEditingPrice && cs.serviceId && (
                              <input
                                type="number"
                                value={cs.customPrice !== undefined ? cs.customPrice : (services.find(s => s.id.toString() === cs.serviceId)?.price || '')}
                                onChange={(e) => {
                                  const updated = [...customerServices];
                                  updated[idx].customPrice = e.target.value === '' ? undefined : Number(e.target.value);
                                  setCustomerServices(updated);
                                }}
                                className="glass-input px-3 py-3 text-center bg-black/40 shrink-0"
                                style={{ width: '90px' }}
                                placeholder="Price"
                              />
                            )}
                            <button type="button" onClick={() => {
                               const updated = [...customerServices];
                               updated[idx].isEditingPrice = !updated[idx].isEditingPrice;
                               if (updated[idx].isEditingPrice && updated[idx].customPrice === undefined) {
                                  updated[idx].customPrice = Number(services.find(s => s.id.toString() === cs.serviceId)?.price || 0);
                               }
                               setCustomerServices(updated);
                            }} className="p-3 text-blue-400 hover:bg-blue-400/20 rounded-xl bg-blue-400/10 border border-blue-400/20 transition-colors shrink-0" title="Edit Price">
                              <Edit2 className="w-5 h-5" />
                            </button>
                            <button type="button" onClick={() => setCustomerServices(customerServices.filter((_, i) => i !== idx))} className="p-3 text-danger hover:bg-danger/20 rounded-xl bg-danger/10 border border-danger/20 transition-colors">
                              <Trash2 className="w-5 h-5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {!customerToEdit && (
                  /* Products Purchased Section */
                  <div className="mt-6 pt-5 border-t border-white/10">
                    <div className="flex justify-between items-center mb-3">
                      <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 text-[var(--gold)]" />
                        <label className="text-xs font-bold tracking-widest text-white/70 uppercase">Products Purchased</label>
                        {customerProducts.length > 0 && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--gold)]/15 text-[var(--gold)] border border-[var(--gold)]/25">
                            {customerProducts.length}
                          </span>
                        )}
                      </div>
                      <button 
                        type="button" 
                        onClick={() => setCustomerProducts([...customerProducts, {productId: '', quantity: 1}])} 
                        className="text-xs font-bold text-[var(--gold)] bg-[var(--gold)]/10 hover:bg-[var(--gold)]/20 border border-[var(--gold)]/20 px-3.5 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Product
                      </button>
                    </div>
                    {customerProducts.length === 0 ? (
                      <div className="text-sm text-white/40 font-light italic p-5 bg-black/20 rounded-xl border border-dashed border-white/10 text-center flex flex-col items-center justify-center gap-1">
                        <Package className="w-6 h-6 text-white/20 mb-1" />
                        <span>No products added for this customer.</span>
                        <span className="text-xs text-white/30">Click "+ Add Product" above if they purchased any items.</span>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {customerProducts.map((cp, idx) => {
                          const selectedProd = products.find(p => p.id.toString() === cp.productId.toString());
                          const currentStock = Number(selectedProd?.current_stock ?? selectedProd?.currentStock ?? 99);
                          const unitPrice = Number(selectedProd?.selling_price ?? selectedProd?.sellingPrice ?? 0);
                          const lineTotal = unitPrice * (cp.quantity || 1);

                          return (
                            <div 
                              key={idx} 
                              className="p-3.5 rounded-xl bg-black/25 border border-white/10 hover:border-white/20 transition-all flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
                            >
                              <div className="flex-1 min-w-0">
                                <Select
                                  instanceId={`customer-product-${idx}`}
                                  styles={selectStyles}
                                  menuPortalTarget={typeof document !== 'undefined' ? document.body : undefined}
                                  menuPosition="fixed"
                                  menuPlacement="auto"
                                  minMenuHeight={300}
                                  maxMenuHeight={420}
                                  menuShouldScrollIntoView={false}
                                  components={{ Input: CustomSelectInput }}
                                  options={productOptions.map(opt => ({
                                    ...opt,
                                    isDisabled: false
                                  }))}
                                  filterOption={customProductFilter}
                                  placeholder="Search and select product..."
                                  value={productOptions.find(o => o.value === cp.productId) || null}
                                  onChange={(selected: any) => {
                                    const newProds = [...customerProducts];
                                    newProds[idx].productId = selected ? selected.value : '';
                                    setCustomerProducts(newProds);
                                  }}
                                  formatOptionLabel={formatProductOptionLabel}
                                  noOptionsMessage={() => "No matching products found"}
                                  isClearable
                                  classNamePrefix="react-select"
                                />
                              </div>

                              <div className="flex items-center gap-3 shrink-0 justify-between sm:justify-start">
                                {selectedProd && currentStock <= 0 && (
                                  <span className="text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded shrink-0">
                                    Stock 0 (In Store)
                                  </span>
                                )}
                                <div className="flex items-center gap-1.5 bg-black/40 border border-white/10 rounded-xl px-2.5 py-1.5">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-white/40 select-none">Qty</span>
                                  <input 
                                    type="number" 
                                    min="1"
                                    max="999"
                                    value={cp.quantity || ''}
                                    onChange={(e) => {
                                      const newProds = [...customerProducts];
                                      newProds[idx].quantity = Math.max(1, parseInt(e.target.value) || 1);
                                      setCustomerProducts(newProds);
                                    }}
                                    className="w-12 bg-transparent text-center font-semibold text-white focus:outline-none text-sm"
                                    placeholder="1"
                                  />
                                </div>

                                {selectedProd && (
                                  <div className="text-right px-2 min-w-[76px]">
                                    <div className="text-[10px] text-white/40 uppercase font-bold tracking-wider">Subtotal</div>
                                    <div className="text-sm font-semibold text-emerald-400">
                                      ₹{lineTotal.toLocaleString()}
                                    </div>
                                  </div>
                                )}

                                <button 
                                  type="button" 
                                  onClick={() => setCustomerProducts(customerProducts.filter((_, i) => i !== idx))} 
                                  className="p-2.5 text-danger hover:bg-danger/20 rounded-xl bg-danger/10 border border-danger/20 transition-colors shrink-0"
                                  title="Remove Product"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                  {!customerToEdit && (customerServices.length > 0 || customerProducts.length > 0) && (() => {
                    const calcSvcTotal = customerServices.reduce((sum, cs) => sum + (cs.customPrice !== undefined ? Number(cs.customPrice) : Number(services.find(s => s.id.toString() === cs.serviceId.toString())?.price || 0)), 0);
                    const calcProdTotal = customerProducts.reduce((sum, cp) => sum + (Number(products.find(p => p.id.toString() === cp.productId.toString())?.selling_price || products.find(p => p.id.toString() === cp.productId.toString())?.sellingPrice || 0) * cp.quantity), 0);
                    const calcTotal = calcSvcTotal + calcProdTotal;
                    const finalAmt = addFinalAmount !== '' ? Number(addFinalAmount) : calcTotal;
                    const discountAmt = Math.max(0, calcTotal - finalAmt);
                    return (
                      <div className="mt-6 space-y-4 pt-4 border-t border-white/10">
                        <div className="bg-black/30 p-4 rounded-xl border border-[var(--gold)]/30 flex justify-between items-center shadow-lg">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold tracking-widest text-[var(--gold)] uppercase">Calculated Total</span>
                            <span className="text-[11px] text-white/40">Includes services & products</span>
                          </div>
                          <span className="text-2xl font-light text-white">₹{calcTotal.toLocaleString()}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold tracking-widest text-white/60 uppercase mb-2">Final Amount (Edit for Discount)</label>
                            <input
                              type="number"
                              value={addFinalAmount}
                              onChange={e => setAddFinalAmount(e.target.value)}
                              placeholder={calcTotal.toString()}
                              className="glass-input w-full px-4 py-3"
                            />
                            {discountAmt > 0 && (
                              <p className="text-xs text-emerald-400 mt-2 flex items-center gap-1">
                                <Tag className="w-3 h-3" /> ₹{discountAmt.toLocaleString()} discount applied — Final: ₹{finalAmt.toLocaleString()}
                              </p>
                            )}
                          </div>
                          <div>
                            <label className="block text-xs font-bold tracking-widest text-white/60 uppercase mb-2">Payment Method</label>
                            <select
                              value={addPaymentMethod}
                              onChange={(e) => setAddPaymentMethod(e.target.value)}
                              className="glass-input w-full px-4 py-3 appearance-none bg-black/40"
                            >
                              <option value="Cash" className="text-white">Cash</option>
                              <option value="UPI" className="text-white">UPI</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
              </div>
              <div className="p-6 border-t border-white/10 bg-black/40 rounded-b-2xl shrink-0 flex justify-end gap-3">
                <button type="button" onClick={() => setIsCustomerModalOpen(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={isSubmitting} className="btn-primary disabled:opacity-50">
                  {customerToEdit ? 'Save Changes' : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Visit Modal */}
      {isRecordVisitOpen && visitCustomer && (
        <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel w-full max-w-2xl flex flex-col animate-in zoom-in-95 duration-200 max-h-[90vh]">
            <div className="flex items-center justify-between p-6 border-b border-white/10 bg-black/40 rounded-t-2xl shrink-0">
              <div>
                <h3 className="text-xl font-light tracking-tight text-white flex items-center gap-2">
                  <ClipboardList className="w-5 h-5 text-emerald-400" />
                  Record Visit
                </h3>
                <p className="text-sm text-white/50 mt-1 font-light">{visitCustomer.name} &middot; {visitCustomer.phone}</p>
              </div>
              <button onClick={() => setIsRecordVisitOpen(false)} className="p-2 hover:bg-black/5 rounded-full text-white/60 transition-colors">
                <X className="w-5 h-5"/>
              </button>
            </div>

            <div className="p-6 space-y-6 bg-black/60 overflow-y-auto custom-scrollbar flex-1 pb-16">
              {/* Staff Selector */}
              <div>
                <label className="block text-xs font-bold tracking-widest text-white/60 uppercase mb-2">Staff Members</label>
                <Select
                  isMulti
                  styles={selectStyles}
                  menuPortalTarget={typeof document !== 'undefined' ? document.body : undefined}
                  menuPosition="fixed"
                  menuPlacement="auto"
                  minMenuHeight={280}
                  maxMenuHeight={380}
                  menuShouldScrollIntoView={false}
                  components={{ Input: CustomSelectInput }}
                  options={staff.map(s => ({ value: s.id.toString(), label: `${s.name} (${s.role})` }))}
                  value={staff.filter(s => visitStaffIds.includes(s.id.toString())).map(s => ({ value: s.id.toString(), label: `${s.name} (${s.role})` }))}
                  onChange={(selected: any) => setVisitStaffIds(selected.map((item: any) => item.value))}
                  placeholder="Select Staff..."
                  classNamePrefix="react-select"
                />
              </div>

              {/* Services */}
              <div>
                <div className="flex justify-between items-center mb-3">
                  <label className="block text-xs font-bold tracking-widest text-white/60 uppercase flex items-center gap-1">
                    <Scissors className="w-3 h-3 text-white/60" /> Services *
                  </label>
                  <button
                    type="button"
                    onClick={() => setVisitServices([...visitServices, { serviceId: '' }])}
                    className="text-xs font-bold text-white bg-black/5 hover:bg-black/10 border border-white/10 px-3.5 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Service
                  </button>
                </div>
                {visitServices.length === 0 ? (
                  <div className="text-sm text-white/40 font-light italic p-5 bg-black/20 rounded-xl border border-dashed border-white/10 text-center flex flex-col items-center justify-center gap-1">
                    <Scissors className="w-6 h-6 text-white/20 mb-1" />
                    <span>No services added.</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visitServices.map((vs, idx) => (
                      <div key={idx} className="flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <Select
                            instanceId={`visit-service-${idx}`}
                            styles={selectStyles}
                            menuPortalTarget={typeof document !== 'undefined' ? document.body : undefined}
                            menuPosition="fixed"
                            menuPlacement="auto"
                            minMenuHeight={280}
                            maxMenuHeight={380}
                            menuShouldScrollIntoView={false}
                            components={{ Input: CustomSelectInput }}
                            options={serviceOptions}
                            placeholder="Search & Select Service..."
                            value={serviceOptions.flatMap(g => g.options).find(o => o.value === vs.serviceId) || null}
                            onChange={(selected: any) => {
                              const updated = [...visitServices];
                              updated[idx].serviceId = selected ? selected.value : '';
                              setVisitServices(updated);
                            }}
                            isClearable
                            classNamePrefix="react-select"
                          />
                        </div>
                        {vs.isEditingPrice && vs.serviceId && (
                          <input
                            type="number"
                            value={vs.customPrice !== undefined ? vs.customPrice : (services.find(s => s.id.toString() === vs.serviceId)?.price || '')}
                            onChange={(e) => {
                              const updated = [...visitServices];
                              updated[idx].customPrice = e.target.value === '' ? undefined : Number(e.target.value);
                              setVisitServices(updated);
                            }}
                            className="glass-input px-3 py-3 text-center bg-black/40 shrink-0"
                            style={{ width: '90px' }}
                            placeholder="Price"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                             const updated = [...visitServices];
                             updated[idx].isEditingPrice = !updated[idx].isEditingPrice;
                             if (updated[idx].isEditingPrice && updated[idx].customPrice === undefined) {
                                updated[idx].customPrice = Number(services.find(s => s.id.toString() === vs.serviceId)?.price || 0);
                             }
                             setVisitServices(updated);
                          }}
                          className="p-3 text-blue-400 hover:bg-blue-400/20 rounded-xl bg-blue-400/10 border border-blue-400/20 transition-colors shrink-0"
                          title="Edit Price"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setVisitServices(visitServices.filter((_, i) => i !== idx))}
                          className="p-3 text-danger hover:bg-danger/20 rounded-xl bg-danger/10 border border-danger/20 transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Products */}
              <div className="mt-6 pt-5 border-t border-white/10">
                <div className="flex justify-between items-center mb-3">
                  <div className="flex items-center gap-2">
                    <Package className="w-4 h-4 text-emerald-400" />
                    <label className="text-xs font-bold tracking-widest text-white/70 uppercase">Products Purchased</label>
                    {visitProducts.length > 0 && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-400/15 text-emerald-400 border border-emerald-400/25">
                        {visitProducts.length}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setVisitProducts([...visitProducts, { productId: '', quantity: 1 }])}
                    className="text-xs font-bold text-emerald-400 bg-emerald-400/10 hover:bg-emerald-400/20 border border-emerald-400/20 px-3.5 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Product
                  </button>
                </div>
                {visitProducts.length === 0 ? (
                  <div className="text-sm text-white/40 font-light italic p-5 bg-black/20 rounded-xl border border-dashed border-white/10 text-center flex flex-col items-center justify-center gap-1">
                    <Package className="w-6 h-6 text-white/20 mb-1" />
                    <span>No products added for this visit.</span>
                    <span className="text-xs text-white/30">Click "+ Add Product" above if the customer bought products.</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visitProducts.map((vp, idx) => {
                      const selectedProd = products.find(p => p.id.toString() === vp.productId.toString());
                      const currentStock = Number(selectedProd?.current_stock ?? selectedProd?.currentStock ?? 99);
                      const unitPrice = Number(selectedProd?.selling_price ?? selectedProd?.sellingPrice ?? 0);
                      const lineTotal = unitPrice * (vp.quantity || 1);

                      return (
                        <div 
                          key={idx} 
                          className="p-3.5 rounded-xl bg-black/25 border border-white/10 hover:border-white/20 transition-all flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
                        >
                          <div className="flex-1 min-w-0">
                            <Select
                              instanceId={`visit-product-${idx}`}
                              styles={selectStyles}
                              menuPortalTarget={typeof document !== 'undefined' ? document.body : undefined}
                              menuPosition="fixed"
                              menuPlacement="auto"
                              minMenuHeight={300}
                              maxMenuHeight={420}
                              menuShouldScrollIntoView={false}
                              components={{ Input: CustomSelectInput }}
                              options={productOptions.map(opt => ({
                                ...opt,
                                isDisabled: false
                              }))}
                              filterOption={customProductFilter}
                              placeholder="Search and select product..."
                              value={productOptions.find(o => o.value === vp.productId) || null}
                              onChange={(selected: any) => {
                                const updated = [...visitProducts];
                                updated[idx].productId = selected ? selected.value : '';
                                setVisitProducts(updated);
                              }}
                              formatOptionLabel={formatProductOptionLabel}
                              noOptionsMessage={() => "No matching products found"}
                              isClearable
                              classNamePrefix="react-select"
                            />
                          </div>

                          <div className="flex items-center gap-3 shrink-0 justify-between sm:justify-start">
                            {selectedProd && currentStock <= 0 && (
                              <span className="text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded shrink-0">
                                Stock 0 (In Store)
                              </span>
                            )}
                            <div className="flex items-center gap-1.5 bg-black/40 border border-white/10 rounded-xl px-2.5 py-1.5">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-white/40 select-none">Qty</span>
                              <input
                                type="number"
                                min="1"
                                max="999"
                                value={vp.quantity || ''}
                                onChange={(e) => {
                                  const updated = [...visitProducts];
                                  updated[idx].quantity = Math.max(1, parseInt(e.target.value) || 1);
                                  setVisitProducts(updated);
                                }}
                                className="w-12 bg-transparent text-center font-semibold text-white focus:outline-none text-sm"
                                placeholder="1"
                              />
                            </div>

                            {selectedProd && (
                              <div className="text-right px-2 min-w-[76px]">
                                <div className="text-[10px] text-white/40 uppercase font-bold tracking-wider">Subtotal</div>
                                <div className="text-sm font-semibold text-emerald-400">
                                  ₹{lineTotal.toLocaleString()}
                                </div>
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => setVisitProducts(visitProducts.filter((_, i) => i !== idx))}
                              className="p-2.5 text-danger hover:bg-danger/20 rounded-xl bg-danger/10 border border-danger/20 transition-colors shrink-0"
                              title="Remove Product"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Live Total + Discount */}
              {(visitServices.some(vs => vs.serviceId) || visitProducts.some(vp => vp.productId)) && (() => {
                const calcSvc = visitServices.reduce((sum, vs) => sum + (vs.customPrice !== undefined ? Number(vs.customPrice) : Number(services.find(s => s.id.toString() === vs.serviceId)?.price || 0)), 0);
                const calcProd = visitProducts.reduce((sum, vp) => sum + (Number(products.find(p => p.id.toString() === vp.productId)?.selling_price || 0) * vp.quantity), 0);
                const calcTotal = calcSvc + calcProd;
                const finalAmt = visitFinalAmount !== '' ? Number(visitFinalAmount) : calcTotal;
                const discountAmt = Math.max(0, calcTotal - finalAmt);
                return (
                  <div className="space-y-4 pt-4 border-t border-white/10">
                    <div className="bg-black/30 p-4 rounded-xl border border-emerald-400/30 flex justify-between items-center shadow-lg">
                      <div className="flex flex-col">
                        <span className="text-xs font-bold tracking-widest text-emerald-400 uppercase">Calculated Total</span>
                        <span className="text-[11px] text-white/40">Includes services & products</span>
                      </div>
                      <span className="text-2xl font-light text-white">₹{calcTotal.toLocaleString()}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold tracking-widest text-white/60 uppercase mb-2">Final Amount (Edit for Discount)</label>
                        <input
                          type="number"
                          value={visitFinalAmount}
                          onChange={e => setVisitFinalAmount(e.target.value)}
                          placeholder={calcTotal.toString()}
                          className="glass-input w-full px-4 py-3"
                        />
                        {discountAmt > 0 && (
                          <p className="text-xs text-emerald-400 mt-2 flex items-center gap-1">
                            <Tag className="w-3 h-3" /> ₹{discountAmt.toLocaleString()} discount applied — Final: ₹{finalAmt.toLocaleString()}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-bold tracking-widest text-white/60 uppercase mb-2">Payment Method</label>
                        <select
                          value={visitPaymentMethod}
                          onChange={(e) => setVisitPaymentMethod(e.target.value)}
                          className="glass-input w-full px-4 py-3 appearance-none bg-black/40"
                        >
                          <option value="Cash" className="text-white">Cash</option>
                          <option value="UPI" className="text-white">UPI</option>
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="p-6 border-t border-white/10 bg-black/40 rounded-b-2xl shrink-0 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsRecordVisitOpen(false)}
                className="btn-secondary"
                disabled={isSubmittingVisit}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRecordVisit}
                disabled={isSubmittingVisit}
                className="btn-primary disabled:opacity-50 flex items-center gap-2"
              >
                {isSubmittingVisit ? (
                  <><div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Saving...</>
                ) : (
                  <><ClipboardList className="w-4 h-4" /> Record Visit</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Profile History Modal */}
      {selectedCustomerForHistory && selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between p-8 border-b border-white/10 bg-black/40 shrink-0">
              <div className="flex items-center gap-6">
                <div className="h-16 w-16 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-primary-foreground font-bold text-xl shrink-0 shadow-sm">
                  {selectedCustomer.name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-3xl font-light tracking-tight text-white">{selectedCustomer.name}</h3>
                  {selectedCustomerRewards && (
                    <div className="flex items-center gap-2 mt-2 mb-1">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${selectedCustomerRewards.membership_tier === 'Gold' ? 'bg-[#FFDF00]/10 text-[#B8860B] border-[#FFDF00]/30' : selectedCustomerRewards.membership_tier === 'Silver' ? 'bg-slate-100 text-slate-600 border-slate-200' : 'bg-primary/5 text-primary border-primary/20'}`}>
                        <Star className="w-3 h-3 mr-1" /> {selectedCustomerRewards.membership_tier} Member
                      </span>
                      <span className="text-sm font-bold text-white/60">{selectedCustomerRewards.points} pts</span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-x-6 gap-y-1 mt-1 text-sm text-white/60 tracking-wide uppercase">
                    <span className="flex items-center"><User className="w-4 h-4 mr-2"/> {selectedCustomer.phone}</span>
                    {selectedCustomer.dob && <span>DOB: {format(new Date(selectedCustomer.dob), 'dd MMM yyyy')}</span>}
                    <span>Joined {format(new Date(selectedCustomer.createdAt), 'MMM yyyy')}</span>
                  </div>
                </div>
              </div>
              <button onClick={() => setSelectedCustomerForHistory(null)} className="p-2 hover:bg-black/5 rounded-full text-white/60 transition-colors">
                <X className="w-6 h-6"/>
              </button>
            </div>
            <div className="p-8 overflow-y-auto bg-black/60 flex-1 custom-scrollbar space-y-10">

              {/* ── AI Service Recommender ─────────────────────────────── */}
              {(() => {
                const recs = getServiceRecommendations(selectedCustomer.id, allVisitsForChurn);
                if (recs.length === 0) return null;
                return (
                  <div className="ai-card p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="ai-icon-wrap" style={{ padding: '6px' }}>
                        <Sparkles className="w-3.5 h-3.5" style={{ color: '#E6C27A' }} />
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'rgba(200, 157, 60, 0.7)' }}>AI Suggestions</p>
                        <p className="text-[10px] text-white/30">Based on visit history</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {recs.map(r => (
                        <span key={r.serviceName} className="ai-rec-chip">
                          <Scissors className="w-3 h-3" />
                          {r.serviceName}
                          <span style={{ opacity: 0.6, fontSize: '0.7rem' }}>{r.pct}%</span>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* ── Visit History Section ──────────────────────────────── */}
              <div>
                <h4 className="text-xs font-bold tracking-[0.2em] text-white/60 uppercase mb-6 flex items-center">
                  <Receipt className="w-4 h-4 mr-2" /> Visit History
                </h4>
                {selectedHistory.length === 0 ? (
                  <div className="text-center py-12 text-white/60/60 bg-black/5 rounded-2xl border border-dashed border-white/10">
                    <CalendarIcon className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p className="text-base font-light tracking-wide">No past visits recorded.</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {[...selectedHistory].sort((a: any, b: any) => new Date(b.visit_date).getTime() - new Date(a.visit_date).getTime()).map((visit: any) => {
                      const servicesList = visit.visit_services || [];
                      const productsList = visit.visit_products || [];
                      const visitDateStr = visit.visit_date ? visit.visit_date.substring(0, 10) : '';
                      const visitNotes = customerNotes.filter(n => n.note_date === visitDateStr);
                      
                      return (
                        <div key={visit.id} className="bg-black/40 rounded-2xl border border-white/10 shadow-sm relative overflow-hidden group flex flex-col">
                          <div className="absolute top-0 left-0 w-1 h-full bg-primary/40 group-hover:bg-primary transition-colors"></div>
                          <div className="p-6 flex flex-col md:flex-row gap-6">
                            <div className="shrink-0 flex flex-col justify-center w-32 border-r border-white/10 pr-6">
                              <span className="text-xs font-bold tracking-widest text-white/60 uppercase mb-1">Date</span>
                              <span className="text-lg font-light text-white">{format(new Date(visit.visit_date), 'dd MMM')}</span>
                              <span className="text-sm text-white/60">{format(new Date(visit.visit_date), 'yyyy')}</span>
                            </div>
                            <div className="flex-1 min-w-0">
                              {servicesList.length > 0 && (
                                <div className="mb-4">
                                  <span className="text-xs font-bold tracking-widest text-white/60 uppercase mb-2 flex items-center">
                                    <Scissors className="w-3 h-3 mr-1" /> Services
                                  </span>
                                  <div className="flex flex-wrap gap-2">
                                    {servicesList.map((vs: any, idx: number) => (
                                      <span key={idx} className="inline-flex items-center px-3 py-1 rounded-lg text-xs font-medium bg-black/5 text-white border border-white/10">
                                        {vs.service_name}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {productsList.length > 0 && (
                                <div>
                                  <span className="text-xs font-bold tracking-widest text-white/60 uppercase mb-2 flex items-center">
                                    <Package className="w-3 h-3 mr-1" /> Products
                                  </span>
                                  <div className="flex flex-wrap gap-2">
                                    {productsList.map((vp: any, idx: number) => (
                                      <span key={idx} className="inline-flex items-center px-3 py-1 rounded-lg text-xs font-medium bg-black/5 text-white border border-white/10">
                                        {vp.quantity}x {vp.product_name}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                            <div className="shrink-0 flex flex-col justify-center items-end pl-6 border-l border-white/10 min-w-[120px] gap-3">
                              <div>
                                <span className="text-xs font-bold tracking-widest text-white/60 uppercase mb-1 block text-right">Total</span>
                                <span className="text-2xl font-light text-white">₹{visit.grand_total}</span>
                                {visit.payment_method && (
                                  <span className={`text-[10px] mt-1 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider block w-max ml-auto ${visit.payment_method === 'UPI' ? 'bg-indigo-500/20 text-indigo-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                                    {visit.payment_method}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={async () => {
                                    try {
                                      await generateInvoicePDF({
                                        invoiceNumber: visit.id.substring(0, 8).toUpperCase(),
                                        date: visit.visit_date,
                                        customerName: selectedCustomer.name,
                                        customerPhone: selectedCustomer.phone,
                                        services: servicesList.map((s: any) => ({ name: s.service_name, quantity: 1, price: s.price || 0, amount: s.price || 0 })),
                                        products: productsList.map((p: any) => ({ name: p.product_name, quantity: p.quantity, price: p.price || 0, amount: (p.price || 0) * p.quantity })),
                                        subtotal: visit.grand_total,
                                        tax: 0,
                                        discount: 0,
                                        grandTotal: visit.grand_total,
                                        paymentMethod: visit.payment_method
                                      });
                                    } catch (err) {
                                      toast.error('Failed to generate invoice');
                                    }
                                  }}
                                  className="text-xs font-bold px-3 py-1.5 bg-black/5 hover:bg-black/10 text-white rounded-lg border border-white/10 transition-colors flex items-center"
                                >
                                  <Download className="w-3 h-3 mr-1" /> Invoice
                                </button>
                                {productsList.length > 0 && (
                                  <button
                                    onClick={async () => {
                                      try {
                                        await generateProductInvoicePDF({
                                          invoiceNumber: visit.id.substring(0, 8).toUpperCase(),
                                          date: visit.visit_date,
                                          customerName: selectedCustomer.name,
                                          customerPhone: selectedCustomer.phone,
                                          products: productsList.map((p: any) => ({
                                            name: p.product_name,
                                            quantity: p.quantity,
                                            price: p.price || 0,
                                            hsnCode: '33049910',
                                          })),
                                          grandTotal: visit.product_total || productsList.reduce((sum: number, p: any) => sum + ((p.price || 0) * p.quantity), 0),
                                          paymentMethod: visit.payment_method,
                                        });
                                      } catch (err) {
                                        toast.error('Failed to generate product invoice');
                                      }
                                    }}
                                    className="text-xs font-bold px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 rounded-lg border border-amber-400/20 transition-colors flex items-center"
                                  >
                                    <Download className="w-3 h-3 mr-1" /> Product Invoice
                                  </button>
                                )}
                                <button
                                  onClick={() => openEditFullVisit(visit)}
                                  className="p-1.5 hover:bg-white/10 text-white/60 rounded-lg transition-colors border border-transparent hover:border-white/20"
                                  title="Edit Visit"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteVisit(visit.id)}
                                  className="p-1.5 hover:bg-danger/20 text-danger rounded-lg transition-colors border border-transparent hover:border-danger/30"
                                  title="Delete Visit"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Personal notes matching this visit date */}
                          {visitNotes.length > 0 && (
                            <div className="border-t border-amber-400/15 bg-amber-400/5 px-6 py-3 flex flex-col gap-2">
                              {visitNotes.map(note => (
                                <div key={note.id} className="flex items-start gap-2">
                                  <NotebookPen className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                                  <p className="text-xs text-amber-200/80 leading-relaxed whitespace-pre-wrap">{note.note}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ── Personal Notes Section ─────────────────────────────── */}
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-xs font-bold tracking-[0.2em] text-white/60 uppercase flex items-center">
                    <NotebookPen className="w-4 h-4 mr-2 text-amber-400" /> Personal Notes
                  </h4>
                  <button
                    onClick={() => { setShowAddNote(v => !v); setNewNoteDate(new Date().toISOString().split('T')[0]); setNewNoteText(''); }}
                    className="flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:text-amber-300 bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/20 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    <PlusCircle className="w-3.5 h-3.5" /> Add Note
                  </button>
                </div>

                {/* Add Note Form */}
                {showAddNote && (
                  <div className="mb-4 bg-amber-400/5 border border-amber-400/20 rounded-2xl p-4 space-y-3 animate-in slide-in-from-top-2 duration-200">
                    <div className="flex gap-3">
                      <div className="flex-1">
                        <label className="block text-xs font-bold tracking-widest text-white/50 uppercase mb-1.5">Note Date</label>
                        <input
                          type="date"
                          value={newNoteDate}
                          onChange={e => setNewNoteDate(e.target.value)}
                          className="glass-input w-full px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold tracking-widest text-white/50 uppercase mb-1.5">Note</label>
                      <textarea
                        value={newNoteText}
                        onChange={e => setNewNoteText(e.target.value)}
                        placeholder="e.g. Prefers lighter shampoo, allergic to certain dyes..."
                        className="glass-input w-full px-3 py-2 text-sm min-h-[80px] resize-none"
                        autoFocus
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button onClick={() => setShowAddNote(false)} className="btn-secondary text-xs px-3 py-1.5">Cancel</button>
                      <button
                        onClick={handleAddNote}
                        disabled={isSavingNote || !newNoteText.trim()}
                        className="flex items-center gap-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />{isSavingNote ? 'Saving...' : 'Save Note'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Legacy note migration notice */}
                {selectedCustomer?.notes && customerNotes.length === 0 && !isLoadingNotes && (
                  <div className="mb-3 bg-white/5 border border-white/10 rounded-xl px-4 py-3 flex items-start gap-2">
                    <NotebookPen className="w-3.5 h-3.5 text-white/30 mt-0.5 shrink-0" />
                    <p className="text-xs text-white/50 italic">
                      Legacy note: &ldquo;{selectedCustomer.notes}&rdquo;
                      <span className="block mt-1 text-white/30 not-italic">Add a new dated note above to begin the timeline.</span>
                    </p>
                  </div>
                )}

                {/* Notes Timeline */}
                {isLoadingNotes ? (
                  <div className="text-center py-6 text-white/40 text-sm">Loading notes...</div>
                ) : customerNotes.length === 0 && !selectedCustomer?.notes ? (
                  <div className="text-center py-8 bg-black/5 rounded-2xl border border-dashed border-white/10">
                    <NotebookPen className="w-8 h-8 mx-auto mb-2 text-white/20" />
                    <p className="text-sm text-white/40 font-light">No personal notes yet.</p>
                    <p className="text-xs text-white/25 mt-1">Click "Add Note" to record observations about this customer.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {customerNotes.map(note => (
                      <div key={note.id} className="bg-black/30 border border-white/10 rounded-xl overflow-hidden group">
                        {editingNoteId === note.id ? (
                          /* Edit mode */
                          <div className="p-4 space-y-3">
                            <div>
                              <label className="block text-xs font-bold tracking-widest text-white/50 uppercase mb-1.5">Date</label>
                              <input
                                type="date"
                                value={editNoteDate}
                                onChange={e => setEditNoteDate(e.target.value)}
                                className="glass-input w-full px-3 py-2 text-sm max-w-[180px]"
                              />
                            </div>
                            <textarea
                              value={editNoteText}
                              onChange={e => setEditNoteText(e.target.value)}
                              className="glass-input w-full px-3 py-2 text-sm min-h-[80px] resize-none"
                              autoFocus
                            />
                            <div className="flex justify-end gap-2">
                              <button onClick={() => setEditingNoteId(null)} className="btn-secondary text-xs px-3 py-1.5">Cancel</button>
                              <button
                                onClick={() => handleUpdateNote(note.id)}
                                disabled={isSavingNote || !editNoteText.trim()}
                                className="flex items-center gap-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                              >
                                <Save className="w-3.5 h-3.5" />{isSavingNote ? 'Saving...' : 'Save'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          /* View mode */
                          <div className="flex items-start gap-4 p-4">
                            <div className="shrink-0 text-center">
                              <div className="bg-amber-400/10 border border-amber-400/20 rounded-lg px-2.5 py-1.5 min-w-[60px]">
                                <div className="text-[10px] font-bold text-amber-400 uppercase tracking-widest">
                                  {format(new Date(note.note_date + 'T00:00:00'), 'MMM')}
                                </div>
                                <div className="text-lg font-light text-white leading-tight">
                                  {format(new Date(note.note_date + 'T00:00:00'), 'dd')}
                                </div>
                                <div className="text-[10px] text-white/40">
                                  {format(new Date(note.note_date + 'T00:00:00'), 'yyyy')}
                                </div>
                              </div>
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm text-white/80 leading-relaxed whitespace-pre-wrap">{note.note}</p>
                            </div>
                            <div className="shrink-0 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() => { setEditingNoteId(note.id); setEditNoteText(note.note); setEditNoteDate(note.note_date); }}
                                className="p-1.5 hover:bg-white/10 text-white/50 hover:text-white rounded-lg transition-colors"
                                title="Edit note"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteNote(note.id)}
                                className="p-1.5 hover:bg-danger/20 text-danger/60 hover:text-danger rounded-lg transition-colors"
                                title="Delete note"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
