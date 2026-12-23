import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Navbar } from '@/app/components/Navbar';
import { useAdmin } from '@/app/components/AdminProvider';
import { useAppActions } from '@/app/components/AppActionsProvider';
import { usePathname } from 'next/navigation';

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
}));

jest.mock('@/app/components/AdminProvider', () => ({
  useAdmin: jest.fn(),
}));

jest.mock('@/app/components/AppActionsProvider', () => ({
  useAppActions: jest.fn(),
}));

describe('Navbar Component', () => {
  const mockLogin = jest.fn();
  const mockLogout = jest.fn();
  const mockOpenRecordMatch = jest.fn();
  const mockOpenAddPlayer = jest.fn();
  const mockOpenTeamSuggestions = jest.fn();
  const mockOpenCoachAI = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (usePathname as jest.Mock).mockReturnValue('/');
    (useAdmin as jest.Mock).mockReturnValue({
      isAdmin: false,
      login: mockLogin,
      logout: mockLogout,
    });
    (useAppActions as jest.Mock).mockReturnValue({
      openRecordMatch: mockOpenRecordMatch,
      openAddPlayer: mockOpenAddPlayer,
      openTeamSuggestions: mockOpenTeamSuggestions,
      openCoachAI: mockOpenCoachAI,
    });
  });

  it('renders CFA Wallyball brand crest and link to home', () => {
    render(<Navbar />);
    const brandLink = screen.getByRole('link', { name: /CFA Wallyball/i });
    expect(brandLink).toBeInTheDocument();
    expect(brandLink).toHaveAttribute('href', '/');
  });

  describe('Global Navbar Actions', () => {
    it('triggers Log Match, Coach AI, Team Suggestions, and Add Player from navbar', () => {
      render(<Navbar />);

      fireEvent.click(screen.getByRole('button', { name: /Log Match/i }));
      expect(mockOpenRecordMatch).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole('button', { name: /Coach AI/i }));
      expect(mockOpenCoachAI).toHaveBeenCalledTimes(1);

      // Open Tools dropdown
      fireEvent.click(screen.getByRole('button', { name: /League tools/i }));
      fireEvent.click(screen.getByRole('menuitem', { name: /Team Suggestions/i }));
      expect(mockOpenTeamSuggestions).toHaveBeenCalledTimes(1);

      // Open Tools dropdown again for Add Player
      fireEvent.click(screen.getByRole('button', { name: /League tools/i }));
      fireEvent.click(screen.getByRole('menuitem', { name: /Add Player/i }));
      expect(mockOpenAddPlayer).toHaveBeenCalledTimes(1);

      // Open Tools dropdown for Upload Whiteboard shortcut
      fireEvent.click(screen.getByRole('button', { name: /League tools/i }));
      fireEvent.click(screen.getByRole('menuitem', { name: /Upload Whiteboard/i }));
      expect(mockOpenRecordMatch).toHaveBeenCalledWith({ initialMode: 'whiteboard' });
    });
  });

  describe('Non-Admin (Guest) State', () => {
    it('renders Matches in both desktop and mobile nav and hides Settings', () => {
      render(<Navbar />);

      const desktopNav = screen.getByRole('navigation', { name: 'Main Navigation' });
      const mobileNav = screen.getByRole('navigation', { name: 'Mobile Navigation' });

      expect(within(desktopNav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/');
      expect(within(desktopNav).getByRole('link', { name: 'Matches' })).toHaveAttribute('href', '/games');
      expect(within(desktopNav).getByRole('link', { name: 'Results' })).toHaveAttribute('href', '/results');
      expect(within(desktopNav).getByRole('link', { name: 'Signups' })).toHaveAttribute('href', '/signups');
      expect(within(desktopNav).queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();

      expect(within(mobileNav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/');
      expect(within(mobileNav).getByRole('link', { name: 'Matches' })).toHaveAttribute('href', '/games');
      expect(within(mobileNav).getByRole('link', { name: 'Results' })).toHaveAttribute('href', '/results');
      expect(within(mobileNav).getByRole('link', { name: 'Signups' })).toHaveAttribute('href', '/signups');
      expect(within(mobileNav).queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();

      expect(screen.getByRole('button', { name: /Admin Login/i })).toBeInTheDocument();
    });

    it('triggers login when Admin Login button is clicked', () => {
      render(<Navbar />);
      fireEvent.click(screen.getByRole('button', { name: /Admin Login/i }));
      expect(mockLogin).toHaveBeenCalledTimes(1);
    });
  });

  describe('Admin Mode Active', () => {
    beforeEach(() => {
      (useAdmin as jest.Mock).mockReturnValue({
        isAdmin: true,
        login: mockLogin,
        logout: mockLogout,
      });
    });

    it('renders Settings in both desktop and mobile navigation and toggles logout', () => {
      render(<Navbar />);

      const desktopNav = screen.getByRole('navigation', { name: 'Main Navigation' });
      const mobileNav = screen.getByRole('navigation', { name: 'Mobile Navigation' });

      expect(within(desktopNav).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
      expect(within(mobileNav).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');

      const adminButton = screen.getByRole('button', { name: /Admin Mode On/i });
      expect(adminButton).toBeInTheDocument();

      fireEvent.click(adminButton);
      expect(mockLogout).toHaveBeenCalledTimes(1);
    });
  });

  describe('Active Page Indicator', () => {
    it('applies aria-current="page" to active route links', () => {
      (usePathname as jest.Mock).mockReturnValue('/results');
      render(<Navbar />);

      const desktopNav = screen.getByRole('navigation', { name: 'Main Navigation' });
      const mobileNav = screen.getByRole('navigation', { name: 'Mobile Navigation' });

      expect(within(desktopNav).getByRole('link', { name: 'Results' })).toHaveAttribute('aria-current', 'page');
      expect(within(mobileNav).getByRole('link', { name: 'Results' })).toHaveAttribute('aria-current', 'page');
      expect(within(desktopNav).getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
    });
  });
});
