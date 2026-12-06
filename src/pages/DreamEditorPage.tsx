import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { dreamService } from '../services/dreamService';
import { dreamDumpService } from '../services/dreamDumpService';
import { DreamEntry } from '../types/dream';
import { DreamEditor } from '../components/journal/DreamEditor';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../components/common/Button';
import { getTodayDateString } from '../utils/dateUtils';

export const DreamEditorPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const [initialDream, setInitialDream] = useState<DreamEntry | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(!!id);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [removeSourceDump, setRemoveSourceDump] = useState(true);

  const prefillDate = searchParams.get('date');
  const locationState = location.state as { prefillNarrative?: string; fromDumpId?: string } | undefined;
  const prefillNarrative = locationState?.prefillNarrative || searchParams.get('narrative');

  useEffect(() => {
    if (id) {
      dreamService.getDreamById(id).then((dream) => {
        if (dream) {
          setInitialDream(dream);
        } else {
          navigate('/journal');
        }
        setIsLoading(false);
      });
    }
  }, [id, navigate]);

  const handleSaved = async (saved: DreamEntry) => {
    if (locationState?.fromDumpId) {
      if (removeSourceDump) {
        await dreamDumpService.deleteNote(locationState.fromDumpId).catch(() => {});
      } else {
        await dreamDumpService.markConverted(locationState.fromDumpId, saved.id).catch(() => {});
      }
    }
    navigate('/journal');
  };

  const handleDelete = async () => {
    if (!id) return;
    try {
      setIsDeleting(true);
      await dreamService.deleteDream(id);
      navigate('/journal');
    } finally {
      setIsDeleting(false);
      setIsConfirmingDelete(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-8 h-8 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  // If prefilling date or narrative from Dream Dump for a new dream
  const dreamWithPrefill = initialDream
    ? initialDream
    : (prefillDate || prefillNarrative)
    ? ({
        date: prefillDate || getTodayDateString(),
        title: '',
        narrative: prefillNarrative || '',
        vividness: 3,
        recallQuality: 'detailed',
        lucidity: 'non-lucid',
        emotions: [],
        tags: [],
      } as unknown as DreamEntry)
    : undefined;

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fadeIn">
      {/* Top breadcrumb navigation */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
        <Button
          variant="ghost"
          size="sm"
          icon={<ArrowLeft className="w-4 h-4" />}
          onClick={() => navigate(-1)}
        >
          Back
        </Button>

        <span className="text-xs text-slate-400">
          {id ? 'Editing Dream' : 'New Dream Entry'}
        </span>
      </div>

      <div className="p-6 sm:p-8 rounded-xl bg-slate-900/60 border border-slate-800">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-100 tracking-tight mb-1">
          {id ? 'Edit Dream' : 'New Dream Entry'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mb-6">
          Record narrative details, vividness, lucidity cues, and tags.
        </p>

        <DreamEditor
          initialDream={dreamWithPrefill}
          onSaved={handleSaved}
          onCancel={() => navigate(-1)}
          onDelete={id ? () => setIsConfirmingDelete(true) : undefined}
          isModal={false}
          fromDumpId={locationState?.fromDumpId}
          removeSourceDump={removeSourceDump}
          onRemoveSourceDumpChange={setRemoveSourceDump}
        />
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        isOpen={isConfirmingDelete}
        title="Delete Dream Entry"
        message={
          initialDream
            ? `Are you sure you want to permanently delete "${initialDream.title}"? This action cannot be undone.`
            : 'Are you sure you want to permanently delete this dream entry?'
        }
        confirmText="Delete Entry"
        isDestructive={true}
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onClose={() => setIsConfirmingDelete(false)}
      />
    </div>
  );
};
