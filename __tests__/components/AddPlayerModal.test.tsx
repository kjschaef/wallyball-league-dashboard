import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AddPlayerModal } from '@/app/components/AddPlayerModal';

describe('AddPlayerModal', () => {
  it('renders player form fields including phoneNumber and smsOptIn and submits them', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    const onClose = jest.fn();

    render(<AddPlayerModal isOpen={true} onClose={onClose} onSubmit={onSubmit} />);

    expect(screen.getByRole('heading', { name: 'Add New Player' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Jordan' } });
    fireEvent.change(screen.getByLabelText('Start Year (Optional)'), { target: { value: '2025' } });
    fireEvent.change(screen.getByLabelText('Phone Number (Optional)'), {
      target: { value: '(555) 123-4567' },
    });
    fireEvent.click(screen.getByLabelText('Opt in to weekly SMS RSVP reminders'));

    fireEvent.click(screen.getByRole('button', { name: 'Add Player' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        name: 'Jordan',
        startYear: 2025,
        phoneNumber: '(555) 123-4567',
        smsOptIn: true,
      });
    });
  });

  it('submits null phoneNumber and false smsOptIn when optional fields are left blank', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    const onClose = jest.fn();

    render(<AddPlayerModal isOpen={true} onClose={onClose} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Taylor' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Player' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        name: 'Taylor',
        startYear: null,
        phoneNumber: null,
        smsOptIn: false,
      });
    });
  });
});
