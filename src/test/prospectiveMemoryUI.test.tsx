import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { db } from '../db/database';
import { ProspectiveMemoryPage } from '../pages/ProspectiveMemoryPage';
import { prospectiveMemoryService } from '../services/prospectiveMemoryService';
import { getTodayDateString } from '../utils/dateUtils';

describe('ProspectiveMemoryPage UI', () => {
  beforeEach(async () => {
    await db.prospectiveTargets.clear();
    localStorage.clear();
  });

  it('renders empty state and loads the 4 example targets on click', async () => {
    render(
      <BrowserRouter>
        <ProspectiveMemoryPage />
      </BrowserRouter>
    );

    expect(await screen.findByText(/no targets set for today/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /load example set/i }));

    expect(await screen.findByText(/when i take my first bite of lunch/i)).toBeInTheDocument();
    expect(screen.getByText(/when someone says my name/i)).toBeInTheDocument();
    expect(screen.getByText(/when i enter my house/i)).toBeInTheDocument();
    expect(screen.getByText(/when i brush my teeth/i)).toBeInTheDocument();
    expect(screen.getByTestId('daily-progress-text')).toHaveTextContent('0/4 completed');
  });

  it('updates completion status and daily/historical progress', async () => {
    render(
      <BrowserRouter>
        <ProspectiveMemoryPage />
      </BrowserRouter>
    );

    await screen.findByText(/no targets set for today/i);
    fireEvent.click(screen.getByRole('button', { name: /load example set/i }));
    await screen.findByText(/when i take my first bite of lunch/i);

    const completedButtons = screen.getAllByRole('button', { name: /^completed$/i });
    fireEvent.click(completedButtons[0]);

    await waitFor(() => {
      expect(screen.getByTestId('daily-progress-text')).toHaveTextContent('1/4 completed');
    });

    const missedButtons = screen.getAllByRole('button', { name: /^missed$/i });
    fireEvent.click(missedButtons[1]);

    const didntOccurButtons = screen.getAllByRole('button', { name: /didn't occur/i });
    fireEvent.click(didntOccurButtons[2]);

    await waitFor(() => {
      expect(screen.getAllByText('50%').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/2 resolved targets/i)).toBeInTheDocument();
      expect(screen.getByText(/1 didn't occur/i)).toBeInTheDocument();
    });

    // Reset statuses back to pending
    fireEvent.click(screen.getByRole('button', { name: /^reset$/i }));
    await waitFor(() => {
      expect(screen.getByTestId('daily-progress-text')).toHaveTextContent('0/4 completed');
    });
  });

  it('supports creating, editing, and deleting a custom target', async () => {
    render(
      <BrowserRouter>
        <ProspectiveMemoryPage />
      </BrowserRouter>
    );

    await screen.findByText(/no targets set for today/i);

    // Create
    fireEvent.click(screen.getByRole('button', { name: /new target/i }));
    fireEvent.change(screen.getByLabelText(/^trigger$/i), {
      target: { value: 'When I open a doorway' },
    });
    fireEvent.change(screen.getByLabelText(/intended action/i), {
      target: { value: 'Look at my hands.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add target/i }));

    expect(await screen.findByText('When I open a doorway')).toBeInTheDocument();
    expect(screen.getByText('Look at my hands.')).toBeInTheDocument();
    expect(screen.getByTestId('daily-progress-text')).toHaveTextContent('0/1 completed');

    // Edit
    fireEvent.click(screen.getByRole('button', { name: /edit target: when i open a doorway/i }));
    fireEvent.change(screen.getByLabelText(/intended action/i), {
      target: { value: 'Perform a nose-pinch reality check.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByText('Perform a nose-pinch reality check.')).toBeInTheDocument();

    // Delete
    fireEvent.click(screen.getByRole('button', { name: /delete target: when i open a doorway/i }));
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));

    await waitFor(() => {
      expect(screen.queryByText('When I open a doorway')).not.toBeInTheDocument();
    });
  });

  it('refreshes displayed targets when a sync/import event arrives', async () => {
    render(
      <BrowserRouter>
        <ProspectiveMemoryPage />
      </BrowserRouter>
    );

    await screen.findByText(/no targets set for today/i);

    await prospectiveMemoryService.createTarget({
      date: getTodayDateString(),
      trigger: 'Synced from mobile device',
      action: 'Count fingers on left hand.',
    });
    window.dispatchEvent(new CustomEvent('oneiric:dream-saved'));

    expect(await screen.findByText('Synced from mobile device')).toBeInTheDocument();
    expect(screen.getByText('Count fingers on left hand.')).toBeInTheDocument();
  });
});
