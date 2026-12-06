import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { db } from '../db/database';
import { DreamEditor } from '../components/journal/DreamEditor';
import { DreamEditorPage } from '../pages/DreamEditorPage';
import { DreamEntry } from '../types/dream';
import { dreamDumpService } from '../services/dreamDumpService';

describe('Dream Dump to Dream Editor regression tests', () => {
  beforeEach(async () => {
    localStorage.clear();
    await db.dreams.clear();
    await db.dreamDumps.clear();
    vi.clearAllMocks();
  });

  it('treats prefilled initialDream without an id as a new dream and creates it on save', async () => {
    const prefilledDream = {
      date: '2026-12-05',
      title: '',
      narrative: 'Fragmented memory from dream dump about a floating train station.',
      vividness: 3,
      recallQuality: 'detailed',
      lucidity: 'non-lucid',
      emotions: [],
      tags: [],
    } as unknown as DreamEntry;

    const onSaved = vi.fn();
    const onCancel = vi.fn();

    render(<DreamEditor initialDream={prefilledDream} onSaved={onSaved} onCancel={onCancel} />);

    // Button must say "Record Dream", not "Save Changes"
    const submitBtn = screen.getByRole('button', { name: /Record Dream/i });
    expect(submitBtn).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save Changes/i })).not.toBeInTheDocument();

    const titleInput = screen.getByLabelText(/Dream Title/i) as HTMLInputElement;
    fireEvent.change(titleInput, { target: { value: 'Floating Train Station' } });

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledTimes(1);
    });

    const savedEntry = onSaved.mock.calls[0][0] as DreamEntry;
    expect(savedEntry.id).toBeTruthy();
    expect(savedEntry.title).toBe('Floating Train Station');
    expect(savedEntry.narrative).toBe(
      'Fragmented memory from dream dump about a floating train station.'
    );

    const stored = await db.dreams.get(savedEntry.id);
    expect(stored).toBeDefined();
    expect(stored?.title).toBe('Floating Train Station');
  });

  it('removes the source Dream Dump note by default when saved from DreamEditorPage', async () => {
    const dumpNote = await dreamDumpService.createNote('Glowing blue ocean under two moons.');

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/journal/new',
            state: {
              prefillNarrative: dumpNote.content,
              fromDumpId: dumpNote.id,
            },
          },
        ]}
      >
        <Routes>
          <Route path="/journal/new" element={<DreamEditorPage />} />
          <Route path="/journal" element={<div>Journal List</div>} />
        </Routes>
      </MemoryRouter>
    );

    const removeCheckbox = screen.getByLabelText(
      /Remove original fragment from Dream Dump after saving/i
    ) as HTMLInputElement;
    expect(removeCheckbox).toBeChecked();

    const narrativeInput = screen.getByLabelText(/Dream Narrative/i) as HTMLTextAreaElement;
    expect(narrativeInput.value).toBe('Glowing blue ocean under two moons.');

    const titleInput = screen.getByLabelText(/Dream Title/i) as HTMLInputElement;
    fireEvent.change(titleInput, { target: { value: 'Twin Moons Ocean' } });

    const submitBtn = screen.getByRole('button', { name: /Record Dream/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText('Journal List')).toBeInTheDocument();
    });

    const dreams = await db.dreams.toArray();
    expect(dreams).toHaveLength(1);
    expect(dreams[0].title).toBe('Twin Moons Ocean');

    const deletedDump = await db.dreamDumps.get(dumpNote.id);
    expect(deletedDump).toBeUndefined();
  });

  it('preserves and links convertedToDreamId when remove-from-dump option is unchecked', async () => {
    const dumpNote = await dreamDumpService.createNote('Spiral staircase in an old lighthouse.');

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/journal/new',
            state: {
              prefillNarrative: dumpNote.content,
              fromDumpId: dumpNote.id,
            },
          },
        ]}
      >
        <Routes>
          <Route path="/journal/new" element={<DreamEditorPage />} />
          <Route path="/journal" element={<div>Journal List</div>} />
        </Routes>
      </MemoryRouter>
    );

    const removeCheckbox = screen.getByLabelText(
      /Remove original fragment from Dream Dump after saving/i
    ) as HTMLInputElement;
    expect(removeCheckbox).toBeChecked();
    fireEvent.click(removeCheckbox);
    expect(removeCheckbox).not.toBeChecked();

    const titleInput = screen.getByLabelText(/Dream Title/i) as HTMLInputElement;
    fireEvent.change(titleInput, { target: { value: 'Lighthouse Staircase' } });

    const submitBtn = screen.getByRole('button', { name: /Record Dream/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText('Journal List')).toBeInTheDocument();
    });

    const dreams = await db.dreams.toArray();
    expect(dreams).toHaveLength(1);
    expect(dreams[0].title).toBe('Lighthouse Staircase');

    const updatedDump = await db.dreamDumps.get(dumpNote.id);
    expect(updatedDump?.isConverted).toBe(true);
    expect(updatedDump?.convertedToDreamId).toBe(dreams[0].id);
  });
});
