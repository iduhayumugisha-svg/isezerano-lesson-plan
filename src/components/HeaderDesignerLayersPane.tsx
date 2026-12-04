import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Columns,
  Edit2,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Plus,
  Trash2,
  Unlock
} from 'lucide-react';
import {
  HeaderDesignerElement,
  HeaderDeviceViewport,
  VisualHeaderDesignConfig
} from '../types/websiteDesign';

interface HeaderDesignerLayersPaneProps {
  config: VisualHeaderDesignConfig;
  viewport: HeaderDeviceViewport;
  selectedElementIds: string[];
  selectedRowId: string | null;
  selectedColumnId: string | null;
  onSelectElement: (id: string, multi?: boolean) => void;
  onSelectRow: (rowId: string, colId?: string) => void;
  onRenameElement: (id: string, name: string) => void;
  onToggleElementVisible: (id: string) => void;
  onToggleElementLock: (id: string) => void;
  onMoveElementZ: (id: string, dir: 'forward' | 'backward') => void;
  onDeleteElement: (id: string) => void;
  onAddRow: () => void;
  onAddColumn: (rowId: string) => void;
  onToggleRowVisible: (rowId: string) => void;
  onDeleteRow: (rowId: string) => void;
}

export const HeaderDesignerLayersPane: React.FC<HeaderDesignerLayersPaneProps> = ({
  config,
  viewport,
  selectedElementIds,
  selectedRowId,
  selectedColumnId,
  onSelectElement,
  onSelectRow,
  onRenameElement,
  onToggleElementVisible,
  onToggleElementLock,
  onMoveElementZ,
  onDeleteElement,
  onAddRow,
  onAddColumn,
  onToggleRowVisible,
  onDeleteRow
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const startRename = (el: HeaderDesignerElement) => {
    setEditingId(el.id);
    setEditingName(el.name);
  };

  const commitRename = () => {
    if (editingId && editingName.trim()) {
      onRenameElement(editingId, editingName.trim());
    }
    setEditingId(null);
  };

  const renderElementRow = (el: HeaderDesignerElement, depth = 0) => {
    const isSelected = selectedElementIds.includes(el.id);
    const isVisible = el.layout[viewport]?.visible !== false;
    const children = config.elements
      .filter((c) => c.parentId === el.id)
      .sort((a, b) => b.zIndex - a.zIndex);

    return (
      <div key={el.id} className="space-y-0.5">
        <div
          onClick={(e) => onSelectElement(el.id, e.shiftKey)}
          style={{ paddingLeft: `${8 + depth * 12}px` }}
          className={`group flex items-center justify-between gap-1 pr-1.5 py-1.5 rounded-lg text-[11px] cursor-pointer transition-colors ${
            isSelected
              ? 'bg-teal-50 text-teal-900 border border-teal-300 font-semibold'
              : 'hover:bg-slate-100 text-slate-700 border border-transparent'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
            {editingId === el.id ? (
              <input
                type="text"
                autoFocus
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  if (e.key === 'Escape') setEditingId(null);
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full px-1 py-0.5 text-[11px] bg-white border border-teal-400 rounded outline-none"
              />
            ) : (
              <span
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  startRename(el);
                }}
                className={`truncate ${!isVisible ? 'opacity-45 line-through' : ''}`}
                title={`${el.name} (z-index: ${el.zIndex})`}
              >
                {el.name}
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                startRename(el);
              }}
              title="Rename layer"
              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
            >
              <Edit2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoveElementZ(el.id, 'forward');
              }}
              title="Bring forward"
              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoveElementZ(el.id, 'backward');
              }}
              title="Send backward"
              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleElementVisible(el.id);
              }}
              title={isVisible ? `Hide on ${viewport}` : `Show on ${viewport}`}
              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
            >
              {isVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-amber-600" />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleElementLock(el.id);
              }}
              title={el.locked ? 'Unlock element' : 'Lock element'}
              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
            >
              {el.locked ? <Lock className="w-3 h-3 text-amber-600" /> : <Unlock className="w-3 h-3" />}
            </button>
            {!el.locked && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteElement(el.id);
                }}
                title="Delete element"
                className="p-0.5 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
        {children.map((child) => renderElementRow(child, depth + 1))}
      </div>
    );
  };

  return (
    <aside
      data-testid="header-designer-layers-pane"
      className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden"
    >
      <div className="px-3 py-2.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <Layers className="w-3.5 h-3.5 text-teal-700" />
          <span>Layers &amp; Sections</span>
        </div>
        <button
          type="button"
          onClick={onAddRow}
          data-testid="layers-add-row-btn"
          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-teal-700 text-white hover:bg-teal-600 cursor-pointer"
          title="Add new Header Section / Row"
        >
          <Plus className="w-3 h-3" />
          <span>Row</span>
        </button>
      </div>

      <div className="p-2 space-y-2.5 overflow-y-auto max-h-[600px]">
        {config.rows.map((row) => {
          const isRowSelected = selectedRowId === row.id && selectedElementIds.length === 0;
          const isRowVisible = row.visible[viewport] !== false;
          return (
            <div
              key={row.id}
              className={`border rounded-lg overflow-hidden ${
                isRowSelected ? 'border-teal-400 bg-teal-50/20' : 'border-slate-200 bg-slate-50/40'
              }`}
            >
              <div
                onClick={() => onSelectRow(row.id, row.columns[0]?.id)}
                className="px-2 py-1.5 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between gap-1 cursor-pointer"
              >
                <span className={`text-[11px] font-bold text-slate-800 truncate ${!isRowVisible ? 'opacity-50' : ''}`}>
                  {row.name}
                </span>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddColumn(row.id);
                    }}
                    title="Add column to this row"
                    className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                  >
                    <Columns className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleRowVisible(row.id);
                    }}
                    title={isRowVisible ? `Hide row on ${viewport}` : `Show row on ${viewport}`}
                    className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                  >
                    {isRowVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-amber-600" />}
                  </button>
                  {config.rows.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteRow(row.id);
                      }}
                      title="Delete header row"
                      className="p-1 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="p-1.5 space-y-1.5">
                {row.columns.map((col, colIdx) => {
                  const colElements = config.elements
                    .filter((el) => el.rowId === row.id && el.columnId === col.id && !el.parentId)
                    .sort((a, b) => b.zIndex - a.zIndex);
                  const isColSelected =
                    selectedRowId === row.id && selectedColumnId === col.id && selectedElementIds.length === 0;
                  return (
                    <div key={col.id} className="space-y-0.5">
                      {row.columns.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onSelectRow(row.id, col.id)}
                          className={`w-full px-2 py-1 rounded text-left text-[10px] font-bold uppercase tracking-wider flex items-center justify-between cursor-pointer ${
                            isColSelected
                              ? 'bg-teal-100 text-teal-900'
                              : 'text-slate-500 hover:bg-slate-100'
                          }`}
                        >
                          <span className="truncate">{col.name || `Column ${colIdx + 1}`}</span>
                          <span className="tabular-nums">{col.widthPercent}%</span>
                        </button>
                      )}
                      {colElements.length === 0 ? (
                        <div className="px-2 py-1 text-[10px] text-slate-400 italic">
                          Empty slot
                        </div>
                      ) : (
                        colElements.map((el) => renderElementRow(el, 0))
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
