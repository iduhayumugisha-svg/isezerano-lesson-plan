/**
 * SchoolDirectoryAutoFill.tsx
 * Consolidated School Directory service, Rwanda location selector, admin modal, and auto-fill dropdown.
 */
import { doc, getDocs, setDoc, deleteDoc, collection } from 'firebase/firestore';
import { SchoolDirectoryEntry, VERIFIED_RWANDA_SCHOOLS, getProvinces, getDistrictsByProvince, getSectorsByDistrict, getCellsBySector, getVillagesByCell, findProvinceByDistrict, RWANDA_ADMINISTRATIVE_DATA } from '../data/rwandaEducationData';
import { initFirestoreIfConfigured } from '../config/firebase';
import React, { useState, useEffect } from 'react';
import { MapPin, ChevronDown, Edit3, CheckCircle, HelpCircle, X, Plus, School, Trash2, Edit2, Save, Search, ShieldCheck, CheckCircle2, AlertCircle, Sparkles, Settings, Check, Building2 } from 'lucide-react';

// --- Section: schoolDirectoryService.ts ---
const STORAGE_CUSTOM_SCHOOLS = 'rw_school_directory_custom_v1';

/**
 * Get all schools (verified presets + admin added custom schools)
 */
export const getAllSchools = (): SchoolDirectoryEntry[] => {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_SCHOOLS);
    const custom: SchoolDirectoryEntry[] = raw ? JSON.parse(raw) : [];
    
    // Merge: custom schools can override presets if same id
    const map = new Map<string, SchoolDirectoryEntry>();
    VERIFIED_RWANDA_SCHOOLS.forEach(s => map.set(s.id, s));
    custom.forEach(s => map.set(s.id, s));

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return VERIFIED_RWANDA_SCHOOLS;
  }
};

/**
 * Search schools by keyword (matching name, district, or sector)
 */
export const searchSchools = (query: string): SchoolDirectoryEntry[] => {
  const all = getAllSchools();
  if (!query || query.trim() === '') return all;
  const q = query.toLowerCase().trim();
  return all.filter(s => 
    s.name.toLowerCase().includes(q) ||
    s.district.toLowerCase().includes(q) ||
    s.sector.toLowerCase().includes(q) ||
    (s.province && s.province.toLowerCase().includes(q))
  );
};

/**
 * Find school by ID
 */
export const getSchoolById = (id: string): SchoolDirectoryEntry | null => {
  const all = getAllSchools();
  return all.find(s => s.id === id) || null;
};

/**
 * Save / Add / Update a school (Admin privilege)
 */
export const saveSchoolEntry = async (
  entry: Omit<SchoolDirectoryEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  adminUid?: string
): Promise<{ success: boolean; entry?: SchoolDirectoryEntry; error?: string }> => {
  try {
    const existingId = entry.id || `sch-custom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const fullEntry: SchoolDirectoryEntry = {
      ...entry,
      id: existingId,
      isOfficialPreset: entry.isOfficialPreset ?? false,
      ownerUid: adminUid || 'admin',
      updatedAt: new Date().toISOString(),
      createdAt: entry.id ? undefined : new Date().toISOString()
    };

    // Save in local storage custom store
    const raw = localStorage.getItem(STORAGE_CUSTOM_SCHOOLS);
    const current: SchoolDirectoryEntry[] = raw ? JSON.parse(raw) : [];
    const idx = current.findIndex(s => s.id === existingId);
    if (idx >= 0) {
      current[idx] = fullEntry;
    } else {
      current.push(fullEntry);
    }
    localStorage.setItem(STORAGE_CUSTOM_SCHOOLS, JSON.stringify(current));

    // Sync to Cloud Firestore if configured
    const db = initFirestoreIfConfigured();
    if (db) {
      try {
        const docRef = doc(db, 'school_directory', existingId);
        await setDoc(docRef, fullEntry, { merge: true });
      } catch (cloudErr) {
        console.warn('[School Directory] Cloud sync skipped:', cloudErr);
      }
    }

    return { success: true, entry: fullEntry };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to save school directory entry';
    return { success: false, error: msg };
  }
};

/**
 * Delete a school entry (Admin privilege)
 */
export const deleteSchoolEntry = async (id: string): Promise<boolean> => {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_SCHOOLS);
    const current: SchoolDirectoryEntry[] = raw ? JSON.parse(raw) : [];
    const filtered = current.filter(s => s.id !== id);
    localStorage.setItem(STORAGE_CUSTOM_SCHOOLS, JSON.stringify(filtered));

    const db = initFirestoreIfConfigured();
    if (db) {
      try {
        await deleteDoc(doc(db, 'school_directory', id));
      } catch (cloudErr) {
        console.warn('[School Directory] Cloud delete skipped:', cloudErr);
      }
    }
    return true;
  } catch {
    return false;
  }
};

/**
 * Sync directory with Cloud Firestore
 */
export const syncSchoolDirectoryFromCloud = async (): Promise<SchoolDirectoryEntry[]> => {
  const db = initFirestoreIfConfigured();
  if (!db) return getAllSchools();

  try {
    const snap = await getDocs(collection(db, 'school_directory'));
    if (!snap.empty) {
      const cloudSchools: SchoolDirectoryEntry[] = [];
      snap.forEach(docSnap => {
        cloudSchools.push(docSnap.data() as SchoolDirectoryEntry);
      });

      const raw = localStorage.getItem(STORAGE_CUSTOM_SCHOOLS);
      const current: SchoolDirectoryEntry[] = raw ? JSON.parse(raw) : [];
      const map = new Map<string, SchoolDirectoryEntry>();
      current.forEach(s => map.set(s.id, s));
      cloudSchools.forEach(s => map.set(s.id, s));
      const merged = Array.from(map.values());
      localStorage.setItem(STORAGE_CUSTOM_SCHOOLS, JSON.stringify(merged));
    }
  } catch (err) {
    console.warn('[School Directory] Cloud fetch error:', err);
  }

  return getAllSchools();
};

// --- Section: SchoolLocationSelector.tsx ---
interface SchoolLocationSelectorProps {
  province?: string;
  district: string;
  sector: string;
  cell: string;
  village: string;
  onChange: (location: {
    province: string;
    district: string;
    sector: string;
    cell: string;
    village: string;
  }) => void;
  disabled?: boolean;
}

export const SchoolLocationSelector: React.FC<SchoolLocationSelectorProps> = ({
  province = '',
  district = '',
  sector = '',
  cell = '',
  village = '',
  onChange,
  disabled = false
}) => {
  // If province is empty but district is provided, auto-detect province
  const detectedProvince = province || (district ? findProvinceByDistrict(district) || '' : '');

  // Manual entry toggle states
  const [manualMode, setManualMode] = useState<boolean>(() => {
    // If user already has custom values that don't match dataset, default to manual
    if (district && !findProvinceByDistrict(district)) return true;
    return false;
  });

  const provinces = getProvinces();
  const districts = detectedProvince ? getDistrictsByProvince(detectedProvince) : [];
  const sectors = (detectedProvince && district) ? getSectorsByDistrict(detectedProvince, district) : [];
  const cells = (detectedProvince && district && sector) ? getCellsBySector(detectedProvince, district, sector) : [];
  const villages = (detectedProvince && district && sector && cell) ? getVillagesByCell(detectedProvince, district, sector, cell) : [];

  const handleProvinceChange = (newProv: string) => {
    onChange({
      province: newProv,
      district: '',
      sector: '',
      cell: '',
      village: ''
    });
  };

  const handleDistrictChange = (newDist: string) => {
    const parentProv = detectedProvince || findProvinceByDistrict(newDist) || province;
    onChange({
      province: parentProv,
      district: newDist,
      sector: '',
      cell: '',
      village: ''
    });
  };

  const handleSectorChange = (newSec: string) => {
    onChange({
      province: detectedProvince,
      district,
      sector: newSec,
      cell: '',
      village: ''
    });
  };

  const handleCellChange = (newCell: string) => {
    onChange({
      province: detectedProvince,
      district,
      sector,
      cell: newCell,
      village: ''
    });
  };

  const handleVillageChange = (newVill: string) => {
    onChange({
      province: detectedProvince,
      district,
      sector,
      cell,
      village: newVill
    });
  };

  return (
    <div className="space-y-3 p-4 rounded-2xl border border-slate-200 bg-slate-50/70">
      
      {/* Header & Toggle */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
        <div className="flex items-center space-x-2">
          <MapPin className="w-4 h-4 text-teal-700" />
          <span className="font-bold text-xs text-slate-800 uppercase tracking-wider">
            Aho Ikigo Giherereye mu Rwanda (School Location)
          </span>
        </div>

        <button
          type="button"
          onClick={() => setManualMode(!manualMode)}
          className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 flex items-center space-x-1 cursor-pointer"
          title="Toggle between official dependent dropdowns and free-text manual entry"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>{manualMode ? 'Koresha Urutonde (Use Dropdowns)' : 'Kwandika N intoki (Manual Entry)'}</span>
        </button>
      </div>

      {manualMode ? (
        /* Manual entry mode */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Intara (Province):</label>
            <input
              type="text"
              value={province}
              onChange={(e) => onChange({ province: e.target.value, district, sector, cell, village })}
              placeholder="Urugero: Northern Province"
              disabled={disabled}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Akarere (District):</label>
            <input
              type="text"
              value={district}
              onChange={(e) => onChange({ province, district: e.target.value, sector, cell, village })}
              placeholder="Urugero: Rulindo"
              disabled={disabled}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Umurenge (Sector):</label>
            <input
              type="text"
              value={sector}
              onChange={(e) => onChange({ province, district, sector: e.target.value, cell, village })}
              placeholder="Urugero: Buyoga"
              disabled={disabled}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Akagari (Cell):</label>
            <input
              type="text"
              value={cell}
              onChange={(e) => onChange({ province, district, sector, cell: e.target.value, village })}
              placeholder="Urugero: Gitumba"
              disabled={disabled}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Umudugudu (Village):</label>
            <input
              type="text"
              value={village}
              onChange={(e) => onChange({ province, district, sector, cell, village: e.target.value })}
              placeholder="Urugero: Nyarubande"
              disabled={disabled}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white"
            />
          </div>
        </div>
      ) : (
        /* Dependent dropdowns */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          
          {/* Level 1: Province */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              1. Intara (Province):
            </label>
            <div className="relative">
              <select
                value={detectedProvince}
                onChange={(e) => handleProvinceChange(e.target.value)}
                disabled={disabled}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white appearance-none pr-8 font-medium"
              >
                <option value="">— Hitamo Intara —</option>
                {provinces.map(prov => (
                  <option key={prov} value={prov}>
                    {prov} ({RWANDA_ADMINISTRATIVE_DATA[prov]?.kinyarwandaName || prov})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>

          {/* Level 2: District */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              2. Akarere (District):
            </label>
            <div className="relative">
              <select
                value={district}
                onChange={(e) => handleDistrictChange(e.target.value)}
                disabled={disabled || !detectedProvince}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white appearance-none pr-8 font-medium disabled:bg-slate-100 disabled:text-slate-400"
              >
                <option value="">
                  {!detectedProvince ? '— Hitamo Intara mbere —' : '— Hitamo Akarere —'}
                </option>
                {districts.map(dist => (
                  <option key={dist} value={dist}>{dist}</option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>

          {/* Level 3: Sector */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              3. Umurenge (Sector):
            </label>
            <div className="relative">
              <select
                value={sector}
                onChange={(e) => handleSectorChange(e.target.value)}
                disabled={disabled || !district}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white appearance-none pr-8 font-medium disabled:bg-slate-100 disabled:text-slate-400"
              >
                <option value="">
                  {!district ? '— Hitamo Akarere mbere —' : '— Hitamo Umurenge —'}
                </option>
                {sectors.map(sec => (
                  <option key={sec} value={sec}>{sec}</option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>

          {/* Level 4: Cell */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              4. Akagari (Cell):
            </label>
            {cells.length > 0 ? (
              <div className="relative">
                <select
                  value={cell}
                  onChange={(e) => handleCellChange(e.target.value)}
                  disabled={disabled || !sector}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white appearance-none pr-8 font-medium disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">
                    {!sector ? '— Hitamo Umurenge mbere —' : '— Hitamo Akagari —'}
                  </option>
                  {cells.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
              </div>
            ) : (
              <input
                type="text"
                value={cell}
                onChange={(e) => handleCellChange(e.target.value)}
                disabled={disabled || !sector}
                placeholder={!sector ? 'Hitamo umurenge' : 'Andika akagari'}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white disabled:bg-slate-100 disabled:text-slate-400"
              />
            )}
          </div>

          {/* Level 5: Village */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              5. Umudugudu (Village):
            </label>
            {villages.length > 0 ? (
              <div className="relative">
                <select
                  value={village}
                  onChange={(e) => handleVillageChange(e.target.value)}
                  disabled={disabled || !cell}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white appearance-none pr-8 font-medium disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">
                    {!cell ? '— Hitamo Akagari mbere —' : '— Hitamo Umudugudu —'}
                  </option>
                  {villages.map(v => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
              </div>
            ) : (
              <input
                type="text"
                value={village}
                onChange={(e) => handleVillageChange(e.target.value)}
                disabled={disabled || !cell}
                placeholder={!cell ? 'Hitamo akagari' : 'Andika umudugudu'}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white disabled:bg-slate-100 disabled:text-slate-400"
              />
            )}
          </div>

        </div>
      )}

      {/* Selected location confirmation badge */}
      {district && sector && (
        <div className="flex items-center space-x-1.5 text-[11px] text-teal-800 bg-teal-50/80 px-2.5 py-1 rounded-lg border border-teal-200/60 font-medium">
          <CheckCircle className="w-3.5 h-3.5 text-teal-600 shrink-0" />
          <span>
            {detectedProvince ? `${detectedProvince} > ` : ''}
            <strong>{district}</strong> &gt; <strong>{sector}</strong>
            {cell ? <> &gt; {cell}</> : ''}
            {village ? <> &gt; {village}</> : ''}
          </span>
        </div>
      )}

    </div>
  );
};

// --- Section: SchoolDirectoryAdminModal.tsx ---
interface SchoolDirectoryAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  schools: SchoolDirectoryEntry[];
  onSchoolsUpdated: () => void;
  adminUid?: string;
}

export const SchoolDirectoryAdminModal: React.FC<SchoolDirectoryAdminModalProps> = ({
  isOpen,
  onClose,
  schools,
  onSchoolsUpdated,
  adminUid
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<Partial<SchoolDirectoryEntry>>({
    name: '',
    province: 'Northern Province',
    district: 'Rulindo',
    sector: 'Buyoga',
    cell: 'Gitumba',
    village: 'Nyarubande',
    phone: '',
    headTeacherName: '',
    category: 'Public'
  });
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const filteredSchools = schools.filter(s => 
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.district.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.sector.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleStartNew = () => {
    setFormData({
      name: '',
      province: 'Northern Province',
      district: 'Rulindo',
      sector: 'Buyoga',
      cell: 'Gitumba',
      village: 'Nyarubande',
      phone: '',
      headTeacherName: '',
      category: 'Public'
    });
    setIsEditing(true);
    setFeedback(null);
  };

  const handleStartEdit = (school: SchoolDirectoryEntry) => {
    setFormData({ ...school });
    setIsEditing(true);
    setFeedback(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name?.trim()) {
      setFeedback({ type: 'error', message: 'Shyiramo izina ry ikigo (School Name is required)' });
      return;
    }
    if (!formData.district?.trim() || !formData.sector?.trim()) {
      setFeedback({ type: 'error', message: 'Hitamo akarere n umurenge (District and Sector are required)' });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await saveSchoolEntry({
        id: formData.id,
        name: formData.name.trim(),
        province: formData.province || 'Northern Province',
        district: formData.district.trim(),
        sector: formData.sector.trim(),
        cell: formData.cell?.trim() || '',
        village: formData.village?.trim() || '',
        phone: formData.phone?.trim() || '',
        headTeacherName: formData.headTeacherName?.trim() || '',
        category: formData.category || 'Public',
        isOfficialPreset: formData.isOfficialPreset ?? false
      }, adminUid);

      if (res.success) {
        setFeedback({ type: 'success', message: 'Ikigo cyabitswe neza muri directory!' });
        onSchoolsUpdated();
        setTimeout(() => {
          setIsEditing(false);
          setFeedback(null);
        }, 1000);
      } else {
        setFeedback({ type: 'error', message: res.error || 'Habaye ikibazo mu kubika.' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Habaye ikibazo.';
      setFeedback({ type: 'error', message: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (school: SchoolDirectoryEntry) => {
    if (confirm(`Uremeye gusiba ikigo "${school.name}" muri Directory?`)) {
      await deleteSchoolEntry(school.id);
      onSchoolsUpdated();
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-3xl w-full overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="bg-slate-900 text-white p-5 sm:p-6 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400">
              <School className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center space-x-2">
                <span>School Directory Management</span>
                <span className="px-2 py-0.5 rounded text-[10px] bg-purple-500/20 text-purple-300 font-extrabold border border-purple-500/30">
                  Admin Only
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Ongeramo cyangwa uvugurure amakuru y'amashuri aboneka mu buryo bwa auto-fill.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          
          {feedback && (
            <div className={`p-3 rounded-xl border flex items-center space-x-2 ${
              feedback.type === 'success' ? 'bg-teal-50 text-teal-800 border-teal-200' : 'bg-red-50 text-red-800 border-red-200'
            }`}>
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {!isEditing ? (
            /* Directory List View */
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Shakisha ikigo, akarere, cyangwa umurenge..."
                    className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleStartNew}
                  className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold transition-all inline-flex items-center space-x-1.5 shrink-0 cursor-pointer shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Ongeramo Ikigo Gishya</span>
                </button>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100 max-h-[50vh] overflow-y-auto">
                {filteredSchools.length === 0 ? (
                  <div className="p-8 text-center text-slate-400">
                    Nta kigo kigaragaye gihwanye n'ibyo ushakishije.
                  </div>
                ) : (
                  filteredSchools.map((school) => (
                    <div key={school.id} className="p-3.5 hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-slate-900 truncate">{school.name}</span>
                          <span className={`px-2 py-0.2 rounded text-[10px] font-bold ${
                            school.category === 'Private' 
                              ? 'bg-amber-50 text-amber-700 border border-amber-200' 
                              : 'bg-teal-50 text-teal-700 border border-teal-200'
                          }`}>
                            {school.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {school.province} &gt; {school.district} &gt; {school.sector} 
                          {school.cell ? ` > ${school.cell}` : ''}
                          {school.village ? ` > ${school.village}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center space-x-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(school)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition-colors"
                          title="Hindura"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {!school.isOfficialPreset && (
                          <button
                            type="button"
                            onClick={() => handleDelete(school)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Siba"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            /* Add / Edit Form */
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    Izina ry'Ikigo (School Name): *
                  </label>
                  <input
                    type="text"
                    value={formData.name || ''}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Urugero: GS GITUMBA"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Icyiciro (Category):</label>
                  <select
                    value={formData.category || 'Public'}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white"
                  >
                    <option value="Public">Public (Leta)</option>
                    <option value="Government-Aided">Government-Aided (Ifatanyije na Leta)</option>
                    <option value="Private">Private (Icyigenga)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Telefoni (Tel):</label>
                  <input
                    type="text"
                    value={formData.phone || ''}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="Urugero: +250 788 000 000"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Umuyobozi (Head Teacher Name):</label>
                  <input
                    type="text"
                    value={formData.headTeacherName || ''}
                    onChange={(e) => setFormData({ ...formData, headTeacherName: e.target.value })}
                    placeholder="Amazina y'umuyobozi w'ikigo"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs"
                  />
                </div>
              </div>

              {/* Location Dependent Selector */}
              <div className="space-y-1">
                <label className="block font-bold text-slate-700 mb-1">Aho Ikigo Giherereye (Location):</label>
                <SchoolLocationSelector
                  province={formData.province || 'Northern Province'}
                  district={formData.district || ''}
                  sector={formData.sector || ''}
                  cell={formData.cell || ''}
                  village={formData.village || ''}
                  onChange={(loc) => {
                    setFormData({
                      ...formData,
                      province: loc.province,
                      district: loc.district,
                      sector: loc.sector,
                      cell: loc.cell,
                      village: loc.village
                    });
                  }}
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold transition-colors cursor-pointer"
                >
                  Reka (Cancel)
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold transition-all shadow-md inline-flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSubmitting ? 'Birimo kubikwa...' : 'Bika Ikigo (Save)'}</span>
                </button>
              </div>
            </form>
          )}

        </div>

      </div>
    </div>
  );
};

// --- Section: SchoolDirectoryAutoFill.tsx ---
interface SchoolDirectoryAutoFillProps {
  onSelectSchool: (school: SchoolDirectoryEntry) => void;
  isAdmin?: boolean;
  adminUid?: string;
  disabled?: boolean;
}

export const SchoolDirectoryAutoFill: React.FC<SchoolDirectoryAutoFillProps> = ({
  onSelectSchool,
  isAdmin = false,
  adminUid,
  disabled = false
}) => {
  const [schools, setSchools] = useState<SchoolDirectoryEntry[]>(() => getAllSchools());
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('');
  const [isAdminModalOpen, setIsAdminModalOpen] = useState<boolean>(false);
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [isOpenDropdown, setIsOpenDropdown] = useState<boolean>(false);

  const reloadSchools = () => {
    setSchools(getAllSchools());
  };

  useEffect(() => {
    syncSchoolDirectoryFromCloud().then((updated) => {
      setSchools(updated);
    });
  }, []);

  const filtered = schools.filter(s => 
    s.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
    s.district.toLowerCase().includes(searchFilter.toLowerCase()) ||
    s.sector.toLowerCase().includes(searchFilter.toLowerCase())
  );

  const handleChoose = (school: SchoolDirectoryEntry) => {
    setSelectedSchoolId(school.id);
    setIsOpenDropdown(false);
    onSelectSchool(school);
  };

  return (
    <div className="p-3.5 rounded-2xl bg-gradient-to-r from-teal-50/70 via-slate-50 to-teal-50/70 border border-teal-200/80 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="font-bold text-xs text-slate-900 block leading-tight">
              Hitamo Ikigo Cyawe (School Auto-Fill):
            </span>
            <span className="text-[11px] text-slate-500">
              Guhitamo ikigo byuzuza ako kanya akarere, umurenge, akagari n'umudugudu.
            </span>
          </div>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setIsAdminModalOpen(true)}
            className="text-[11px] font-bold text-teal-800 hover:text-teal-950 bg-white hover:bg-teal-50 px-2.5 py-1 rounded-lg border border-teal-200 transition-colors inline-flex items-center space-x-1 shrink-0 cursor-pointer shadow-2xs self-start sm:self-auto"
            title="Manage School Directory (Admin)"
          >
            <Settings className="w-3.5 h-3.5 text-teal-700" />
            <span>Genzura Urutonde rw'Amashuri (Admin)</span>
          </button>
        )}
      </div>

      {/* Select Box / Searchable Dropdown */}
      <div className="relative">
        <div 
          onClick={() => !disabled && setIsOpenDropdown(!isOpenDropdown)}
          className={`w-full px-3.5 py-2.5 rounded-xl border bg-white flex items-center justify-between cursor-pointer text-xs font-semibold shadow-2xs transition-all ${
            isOpenDropdown ? 'border-teal-500 ring-2 ring-teal-500/20' : 'border-slate-300 hover:border-slate-400'
          } ${disabled ? 'opacity-60 cursor-not-allowed bg-slate-100' : ''}`}
        >
          <div className="flex items-center space-x-2 truncate">
            <Building2 className="w-4 h-4 text-teal-700 shrink-0" />
            <span className={selectedSchoolId ? 'text-slate-900' : 'text-slate-500'}>
              {selectedSchoolId 
                ? schools.find(s => s.id === selectedSchoolId)?.name + ' (' + schools.find(s => s.id === selectedSchoolId)?.district + ')'
                : '— Kanda hano uhitemo ikigo cyawe muri Directory —'}
            </span>
          </div>
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        </div>

        {isOpenDropdown && (
          <div className="absolute top-full left-0 right-0 mt-1.5 z-40 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden p-2 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Andika izina ry'ikigo cyangwa akarere..."
                autoFocus
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500 bg-slate-50"
              />
            </div>

            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  Nta kigo kibonetse. Ushobora kucyandika hasi mu buryo busanzwe.
                </div>
              ) : (
                filtered.map(school => (
                  <button
                    key={school.id}
                    type="button"
                    onClick={() => handleChoose(school)}
                    className="w-full p-2.5 text-left hover:bg-teal-50/80 rounded-xl transition-colors flex items-center justify-between group cursor-pointer"
                  >
                    <div>
                      <div className="font-bold text-slate-900 text-xs group-hover:text-teal-900">
                        {school.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {school.province} &gt; {school.district} &gt; {school.sector}
                        {school.cell ? ` > ${school.cell}` : ''}
                      </div>
                    </div>
                    {selectedSchoolId === school.id && (
                      <Check className="w-4 h-4 text-teal-600 shrink-0" />
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {isAdminModalOpen && (
        <SchoolDirectoryAdminModal
          isOpen={isAdminModalOpen}
          onClose={() => setIsAdminModalOpen(false)}
          schools={schools}
          onSchoolsUpdated={reloadSchools}
          adminUid={adminUid}
        />
      )}
    </div>
  );
};
