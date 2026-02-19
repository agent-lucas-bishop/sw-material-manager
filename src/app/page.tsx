'use client';

import { useState, useMemo, useCallback, useRef } from 'react';
import { Material, SortConfig, PROPERTY_KEYS, PROPERTY_LABELS } from '@/lib/types';
import { parseSldmat, generateSldmat, parseCsv } from '@/lib/sldmat';

export default function Home() {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [sortConfig, setSortConfig] = useState<SortConfig>(null);
  const [filter, setFilter] = useState('');
  const [editingCell, setEditingCell] = useState<{ id: string; field: string } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showAddModal, setShowAddModal] = useState(false);
  const [notification, setNotification] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const mergeRef = useRef<HTMLInputElement>(null);
  const csvRef = useRef<HTMLInputElement>(null);

  const notify = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(''), 3000);
  };

  // File upload
  const handleUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const xml = ev.target?.result as string;
      const { materials: parsed } = parseSldmat(xml);
      setMaterials(parsed);
      notify(`Loaded ${parsed.length} materials from ${file.name}`);
    };
    reader.readAsText(file);
    e.target.value = '';
  }, []);

  // Merge
  const handleMerge = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const xml = ev.target?.result as string;
      const { materials: parsed } = parseSldmat(xml);
      setMaterials(prev => {
        const existingNames = new Set(prev.map(m => m.name));
        const newMats = parsed.filter(m => !existingNames.has(m.name));
        notify(`Merged ${newMats.length} new materials (${parsed.length - newMats.length} duplicates skipped)`);
        return [...prev, ...newMats];
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  }, []);

  // CSV import
  const handleCsvImport = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const csv = ev.target?.result as string;
      const parsed = parseCsv(csv);
      setMaterials(prev => [...prev, ...parsed]);
      notify(`Imported ${parsed.length} materials from CSV`);
    };
    reader.readAsText(file);
    e.target.value = '';
  }, []);

  // Download
  const handleDownload = useCallback(() => {
    const xml = generateSldmat(materials);
    const blob = new Blob([xml], { type: 'text/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'materials.sldmat';
    a.click();
    URL.revokeObjectURL(url);
    notify('Downloaded materials.sldmat');
  }, [materials]);

  // Delete selected
  const handleDeleteSelected = useCallback(() => {
    setMaterials(prev => prev.filter(m => !selectedIds.has(m.id)));
    notify(`Deleted ${selectedIds.size} materials`);
    setSelectedIds(new Set());
  }, [selectedIds]);

  // Inline edit
  const startEdit = (id: string, field: string, value: string) => {
    setEditingCell({ id, field });
    setEditValue(value);
  };

  const commitEdit = () => {
    if (!editingCell) return;
    const { id, field } = editingCell;
    setMaterials(prev => prev.map(m => {
      if (m.id !== id) return m;
      if (field === 'name' || field === 'description' || field === 'category') {
        return { ...m, [field]: editValue };
      }
      // It's a property
      return {
        ...m,
        properties: {
          ...m.properties,
          [field]: { name: field, value: editValue, unit: m.properties[field]?.unit },
        },
      };
    }));
    setEditingCell(null);
  };

  // Sort
  const handleSort = (key: string) => {
    setSortConfig(prev => {
      if (prev?.key === key) return prev.dir === 'asc' ? { key, dir: 'desc' } : null;
      return { key, dir: 'asc' };
    });
  };

  // Filtered + sorted
  const displayMaterials = useMemo(() => {
    let list = materials;
    if (filter) {
      const f = filter.toLowerCase();
      list = list.filter(m =>
        m.name.toLowerCase().includes(f) ||
        m.category.toLowerCase().includes(f) ||
        m.description.toLowerCase().includes(f)
      );
    }
    if (sortConfig) {
      const { key, dir } = sortConfig;
      list = [...list].sort((a, b) => {
        let va: string, vb: string;
        if (key === 'name' || key === 'description' || key === 'category') {
          va = a[key]; vb = b[key];
        } else {
          va = a.properties[key]?.value || '';
          vb = b.properties[key]?.value || '';
        }
        const na = parseFloat(va), nb = parseFloat(vb);
        if (!isNaN(na) && !isNaN(nb)) return dir === 'asc' ? na - nb : nb - na;
        return dir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      });
    }
    return list;
  }, [materials, filter, sortConfig]);

  // Add material
  const addBlankMaterial = () => {
    const m: Material = {
      id: `mat_${Date.now()}_new`,
      name: 'New Material',
      description: '',
      category: 'Custom',
      properties: {},
    };
    setMaterials(prev => [m, ...prev]);
    notify('Added new material');
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === displayMaterials.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(displayMaterials.map(m => m.id)));
    }
  };

  const sortIcon = (key: string) => {
    if (sortConfig?.key !== key) return '↕';
    return sortConfig.dir === 'asc' ? '↑' : '↓';
  };

  const columns = ['name', 'category', 'description', ...PROPERTY_KEYS];

  return (
    <div className="min-h-screen bg-gray-950">
      {/* Notification */}
      {notification && (
        <div className="fixed top-4 right-4 z-50 bg-emerald-600 text-white px-6 py-3 rounded-lg shadow-lg animate-pulse">
          {notification}
        </div>
      )}

      {/* Header */}
      <header className="border-b border-gray-800 bg-gray-900/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-[1800px] mx-auto px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-white">SolidWorks Material Database Manager</h1>
              <p className="text-gray-400 text-sm mt-1">{materials.length} material{materials.length !== 1 ? 's' : ''} loaded</p>
            </div>
            <div className="flex items-center gap-3">
              <input ref={fileRef} type="file" accept=".sldmat,.xml" onChange={handleUpload} className="hidden" />
              <button onClick={() => fileRef.current?.click()}
                className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 rounded-lg font-medium transition-colors">
                Upload .sldmat
              </button>
              <input ref={mergeRef} type="file" accept=".sldmat,.xml" onChange={handleMerge} className="hidden" />
              <button onClick={() => mergeRef.current?.click()}
                className="bg-purple-600 hover:bg-purple-500 text-white px-6 py-3 rounded-lg font-medium transition-colors">
                Merge Database
              </button>
              <input ref={csvRef} type="file" accept=".csv" onChange={handleCsvImport} className="hidden" />
              <button onClick={() => csvRef.current?.click()}
                className="bg-amber-600 hover:bg-amber-500 text-white px-6 py-3 rounded-lg font-medium transition-colors">
                Import CSV
              </button>
              <button onClick={addBlankMaterial}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-3 rounded-lg font-medium transition-colors">
                + Add Material
              </button>
              <button onClick={handleDownload} disabled={materials.length === 0}
                className="bg-gray-700 hover:bg-gray-600 disabled:opacity-40 text-white px-6 py-3 rounded-lg font-medium transition-colors">
                ↓ Download .sldmat
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Toolbar */}
      <div className="max-w-[1800px] mx-auto px-8 py-4">
        <div className="flex items-center gap-4">
          <input
            type="text"
            placeholder="Filter by name, category, or description..."
            value={filter}
            onChange={e => setFilter(e.target.value)}
            className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-6 py-3 text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {selectedIds.size > 0 && (
            <button onClick={handleDeleteSelected}
              className="bg-red-600 hover:bg-red-500 text-white px-6 py-3 rounded-lg font-medium transition-colors">
              Delete {selectedIds.size} Selected
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      {materials.length === 0 ? (
        <div className="max-w-[1800px] mx-auto px-8 py-20 text-center">
          <div className="text-gray-600 text-6xl mb-6">📁</div>
          <h2 className="text-xl font-semibold text-gray-400 mb-2">No materials loaded</h2>
          <p className="text-gray-500">Upload a .sldmat file, import a CSV, or add materials manually</p>
        </div>
      ) : (
        <div className="max-w-[1800px] mx-auto px-8 pb-8">
          <div className="overflow-x-auto rounded-lg border border-gray-800">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-900 border-b border-gray-800">
                  <th className="px-4 py-3 text-left">
                    <input type="checkbox" checked={selectedIds.size === displayMaterials.length && displayMaterials.length > 0}
                      onChange={toggleSelectAll} className="rounded" />
                  </th>
                  {columns.map(col => (
                    <th key={col}
                      onClick={() => handleSort(col)}
                      className="px-4 py-3 text-left text-gray-400 font-medium cursor-pointer hover:text-white whitespace-nowrap select-none">
                      {col === 'name' ? 'Name' : col === 'category' ? 'Category' : col === 'description' ? 'Description' : PROPERTY_LABELS[col] || col}
                      <span className="ml-1 text-xs">{sortIcon(col)}</span>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-left text-gray-400 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {displayMaterials.map(mat => (
                  <tr key={mat.id} className={`border-b border-gray-800/50 hover:bg-gray-900/50 transition-colors ${selectedIds.has(mat.id) ? 'bg-blue-950/30' : ''}`}>
                    <td className="px-4 py-2">
                      <input type="checkbox" checked={selectedIds.has(mat.id)} onChange={() => toggleSelect(mat.id)} className="rounded" />
                    </td>
                    {columns.map(col => {
                      const isEditing = editingCell?.id === mat.id && editingCell?.field === col;
                      let val: string;
                      if (col === 'name' || col === 'description' || col === 'category') {
                        val = mat[col];
                      } else {
                        val = mat.properties[col]?.value || '';
                      }

                      return (
                        <td key={col} className="px-4 py-2"
                          onDoubleClick={() => startEdit(mat.id, col, val)}>
                          {isEditing ? (
                            <input
                              autoFocus
                              value={editValue}
                              onChange={e => setEditValue(e.target.value)}
                              onBlur={commitEdit}
                              onKeyDown={e => { if (e.key === 'Enter') commitEdit(); if (e.key === 'Escape') setEditingCell(null); }}
                              className="w-full bg-gray-800 border border-blue-500 rounded px-2 py-1 text-gray-100 focus:outline-none"
                            />
                          ) : (
                            <span className={`cursor-text ${!val ? 'text-gray-600 italic' : 'text-gray-200'}`}>
                              {val || '—'}
                            </span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-4 py-2">
                      <button
                        onClick={() => {
                          setMaterials(prev => prev.filter(m => m.id !== mat.id));
                          selectedIds.delete(mat.id);
                        }}
                        className="text-red-400 hover:text-red-300 text-xs font-medium">
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-gray-600 text-xs mt-3">💡 Double-click any cell to edit inline. Changes are saved automatically.</p>
        </div>
      )}
    </div>
  );
}
